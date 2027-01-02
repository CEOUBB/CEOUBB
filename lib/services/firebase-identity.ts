import { z } from "zod";
import { firebaseRestOrigins } from "../firebase-endpoints.ts";
import { resolveQaRuntime } from "../qa-runtime.ts";
import {
  FIREBASE_PROJECT_ID,
  googleAccessToken,
  signServiceAccountJwt,
} from "./enrollment-projection.ts";

const IDENTITY_SCOPE = "https://www.googleapis.com/auth/identitytoolkit";
const CUSTOM_TOKEN_AUDIENCE =
  "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";
const CUSTOM_TOKEN_SECONDS = 300;

const accountSchema = z.object({
  localId: z.string().min(1).max(128),
  emailVerified: z.boolean().default(false),
  disabled: z.boolean().default(false),
});
const lookupSchema = z.object({ users: z.array(accountSchema).max(1).default([]) });
const failureSchema = z.object({ error: z.object({ message: z.string() }) });

export type FirebaseIdentity = z.infer<typeof accountSchema>;

async function identityRequest(operation: string, body: Record<string, unknown>) {
  const token = await googleAccessToken(IDENTITY_SCOPE);
  return fetch(
    `${firebaseRestOrigins().auth}/v1/projects/${FIREBASE_PROJECT_ID}/accounts${operation}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }
  );
}

export async function findFirebaseIdentity(email: string): Promise<FirebaseIdentity | null> {
  const response = await identityRequest(":lookup", { email: [email] });

  if (!response.ok) throw new Error(`Firebase no pudo buscar la identidad (${response.status}).`);
  return lookupSchema.parse(await response.json()).users[0] ?? null;
}

// Implements: REQ-ADECCA-22
export async function createFirebaseIdentity(
  email: string,
  name: string,
  uid?: string
): Promise<FirebaseIdentity> {
  const response = await identityRequest("", {
    email,
    emailVerified: true,
    displayName: name,
    ...(uid ? { localId: uid } : {}),
  });

  if (response.ok) {
    const { localId } = z.object({ localId: z.string().min(1) }).parse(await response.json());
    return { localId, emailVerified: true, disabled: false };
  }

  const failure = failureSchema.safeParse(await response.json().catch(() => null));
  const existing =
    failure.success && /^(?:EMAIL_EXISTS|DUPLICATE_LOCAL_ID)/.test(failure.data.error.message)
      ? await findFirebaseIdentity(email)
      : null;

  if (!existing) throw new Error(`Firebase no pudo crear la identidad (${response.status}).`);
  return existing;
}

// Implements: REQ-ADECCA-22
export function firebaseCustomToken(uid: string): string {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    aud: CUSTOM_TOKEN_AUDIENCE,
    iat: now,
    exp: now + CUSTOM_TOKEN_SECONDS,
    uid,
  };

  if (resolveQaRuntime()) {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const issuer = "firebase-auth-emulator@example.com";
    return `${encode({ alg: "none", typ: "JWT" })}.${encode({ iss: issuer, sub: issuer, ...claims })}.`;
  }
  return signServiceAccountJwt({ sub: process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL, ...claims });
}
