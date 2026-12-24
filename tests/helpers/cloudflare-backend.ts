import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { generateKeyPairSync, sign } from "node:crypto";

const ROOT = new URL("../../", import.meta.url);
const aliases = new Map(
  [
    ...readFileSync(new URL("wrangler.jsonc", ROOT), "utf8").matchAll(
      /"(firebase-[^"]+)": "(\.\/cloudflare\/[^"]+)"/g
    ),
  ].map(([, name, target]) => [name, new URL(target, ROOT).href])
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = aliases.get(specifier);
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context);
  },
});

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "jwk" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
export const serviceAccountKey = privateKey;

export function googleKeySet() {
  return Response.json({ keys: [{ ...publicKey, kid: "test-key", alg: "RS256", use: "sig" }] });
}

export function signedIdToken(projectId: string, claims: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", kid: "test-key", typ: "JWT" })}.${encode({
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    iat: now - 10,
    auth_time: now - 10,
    exp: now + 3600,
    email_verified: true,
    ...claims,
  })}`;
  return `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url")}`;
}

export function memoryNamespace() {
  const entries = new Map<string, { bytes: ArrayBuffer; metadata: unknown }>();
  return {
    entries,
    async put(
      key: string,
      value: ReadableStream | ArrayBuffer,
      { metadata }: { metadata: unknown }
    ) {
      entries.set(key, { bytes: await new Response(value).arrayBuffer(), metadata });
    },
    async getWithMetadata(key: string) {
      const entry = entries.get(key);
      return { value: entry ? new Response(entry.bytes).body : null, metadata: entry?.metadata };
    },
    async delete(key: string) {
      entries.delete(key);
    },
  };
}
