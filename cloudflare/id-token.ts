import { z } from "zod";
import { FIREBASE_PROJECT_ID } from "../lib/services/enrollment-projection.ts";

// Implements: REQ-CF-02
const KEYS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const KEYS_TTL_MS = 60 * 60 * 1000;
const KEYS_RETRY_MS = 60 * 1000;
const CLOCK_SKEW_SECONDS = 60;
const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

const headerSchema = z.object({ alg: z.literal("RS256"), kid: z.string().min(1) });
const keySetSchema = z.object({
  keys: z.array(z.object({ kid: z.string(), kty: z.literal("RSA"), n: z.string(), e: z.string() })),
});
const claimsSchema = z.object({
  aud: z.literal(FIREBASE_PROJECT_ID),
  iss: z.literal(`https://securetoken.google.com/${FIREBASE_PROJECT_ID}`),
  sub: z.string().min(1).max(128),
  exp: z.number(),
  iat: z.number(),
  auth_time: z.number(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
});

export type RequestAuth = { uid: string; token: z.infer<typeof claimsSchema> };

let cachedKeys: { fetchedAt: number; keys: Map<string, CryptoKey> } | null = null;

async function loadKeys() {
  const response = await fetch(KEYS_URL, { signal: AbortSignal.timeout(10_000) });

  if (!response.ok) throw new Error(`Google no entregó sus claves: HTTP ${response.status}.`);
  const { keys } = keySetSchema.parse(await response.json());
  const imported = await Promise.all(
    keys.map(
      async ({ kid, kty, n, e }) =>
        [
          kid,
          await crypto.subtle.importKey("jwk", { kty, n, e }, ALGORITHM, false, ["verify"]),
        ] as const
    )
  );
  cachedKeys = { fetchedAt: Date.now(), keys: new Map(imported) };
  return cachedKeys.keys;
}

async function signingKey(kid: string) {
  const age = cachedKeys ? Date.now() - cachedKeys.fetchedAt : Infinity;
  const cached = age < KEYS_TTL_MS ? cachedKeys?.keys.get(kid) : undefined;

  if (cached || age < KEYS_RETRY_MS) return cached;
  return (await loadKeys()).get(kid);
}

function parseSegment(segment: string): unknown {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function verifyRequest(request: Request): Promise<RequestAuth | null> {
  const token = /^Bearer (\S{1,8192})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const segments = token?.split(".") ?? [];

  if (segments.length !== 3) return null;
  const [encodedHeader, encodedClaims, signature] = segments;
  const header = headerSchema.safeParse(parseSegment(encodedHeader));
  const claims = claimsSchema.safeParse(parseSegment(encodedClaims));

  if (!header.success || !claims.success) return null;
  const now = Math.floor(Date.now() / 1000);
  const { exp, iat, auth_time: authTime } = claims.data;

  if (exp <= now || iat > now + CLOCK_SKEW_SECONDS || authTime > now + CLOCK_SKEW_SECONDS) {
    return null;
  }
  const key = await signingKey(header.data.kid);

  if (!key) return null;
  const verified = await crypto.subtle.verify(
    ALGORITHM,
    key,
    Buffer.from(signature, "base64url"),
    new TextEncoder().encode(`${encodedHeader}.${encodedClaims}`)
  );
  return verified ? { uid: claims.data.sub, token: claims.data } : null;
}
