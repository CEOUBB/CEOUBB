import { adeccaEnabled } from "./live-switch.ts";

const IV_BYTES = 12;
const derivedKeys = new Map<string, CryptoKey>();

// Implements: REQ-ADECCA-20, REQ-ADECCA-25
function masterKey(): Buffer<ArrayBuffer> | null {
  const encoded = process.env.ADECCA_SESSION_KEY?.trim() ?? "";

  if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) return null;
  return Buffer.from(encoded, "base64");
}

export function adeccaConfigured(): boolean {
  return adeccaEnabled() && masterKey() !== null;
}

async function derivedKey(
  purpose: "encryption" | "index",
  algorithm: AesKeyGenParams | HmacKeyGenParams,
  usages: KeyUsage[]
) {
  const key = masterKey();

  if (!key) throw new Error("ADECCA_SESSION_KEY falta o no contiene 32 bytes en base64.");
  const cacheKey = `${purpose}:${key.toString("base64")}`;
  const cached = derivedKeys.get(cacheKey);

  if (cached) return cached;
  const material = await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveKey"]);
  const derived = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(),
      info: new TextEncoder().encode(`ceoubb:adecca:${purpose}:v1`),
    },
    material,
    algorithm,
    false,
    usages
  );
  derivedKeys.set(cacheKey, derived);
  return derived;
}

const encryptionKey = () =>
  derivedKey("encryption", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]);

// Implements: REQ-ADECCA-25
export async function seal(context: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(context) },
    await encryptionKey(),
    new TextEncoder().encode(plain)
  );
  return Buffer.concat([iv, new Uint8Array(cipher)]).toString("base64url");
}

export async function unseal(context: string, sealed: string): Promise<string> {
  const bytes = Buffer.from(sealed, "base64url");
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.subarray(0, IV_BYTES),
      additionalData: new TextEncoder().encode(context),
    },
    await encryptionKey(),
    bytes.subarray(IV_BYTES)
  );
  return new TextDecoder().decode(plain);
}

// Implements: REQ-ADECCA-26
export async function keyedHash(value: string): Promise<string> {
  const key = await derivedKey("index", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Buffer.from(signature).toString("base64url");
}
