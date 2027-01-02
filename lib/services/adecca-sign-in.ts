import { eq } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { users } from "../../db/schema.ts";
import { normalizeAccessEmail, roleForEmail } from "../access-policy.ts";
import { AdeccaError } from "../adecca/live-client.ts";
import {
  closeAdeccaSession,
  linkAdeccaAccount,
  openAdeccaAccount,
  requireLinkableAccount,
} from "./adecca-connection.ts";
import {
  createFirebaseIdentity,
  findFirebaseIdentity,
  firebaseCustomToken,
} from "./firebase-identity.ts";

type Credentials = {
  identifier: string;
  password: string;
  consentVersion: string;
  address: string;
};
type OpenAccount = Awaited<ReturnType<typeof openAdeccaAccount>>;

async function findUser(email: string) {
  const rows = await getDb()
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return rows[0];
}

// Implements: REQ-ADECCA-22
async function openStudentAccount(account: OpenAccount, consentVersion: string) {
  const { email, adeccaUserId } = account;

  if (!email) throw new AdeccaError("email-missing");
  const role = roleForEmail(email);

  if (!role) throw new AdeccaError("email-missing");

  if (role !== "student") throw new AdeccaError("email-not-student");
  const existing = await findUser(email);

  if (existing && existing.role !== "student") throw new AdeccaError("account-not-allowed");
  await requireLinkableAccount(adeccaUserId, existing?.id);

  const name = account.name || email.split("@")[0]!;
  const uid = existing?.id.startsWith("firebase:") ? existing.id.slice(9) : undefined;
  const identity =
    (await findFirebaseIdentity(email)) ?? (await createFirebaseIdentity(email, name, uid));

  if (identity.disabled) throw new AdeccaError("account-not-allowed");

  if (!identity.emailVerified) throw new AdeccaError("account-unverified");

  if (!existing) {
    await getDb()
      .insert(users)
      .values({
        id: `firebase:${identity.localId}`,
        email,
        name,
        role,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  }
  const user = existing ?? (await findUser(email));

  if (user?.role !== "student") throw new AdeccaError("account-not-allowed");
  await linkAdeccaAccount({
    userId: user.id,
    adeccaUserId,
    consentVersion,
    session: account.client.session,
    courses: account.courses,
  });
  return firebaseCustomToken(identity.localId);
}

// Implements: REQ-ADECCA-22
export async function signInWithAdecca({ consentVersion, ...credentials }: Credentials) {
  const account = await openAdeccaAccount(credentials);

  try {
    return await openStudentAccount(account, consentVersion);
  } catch (error) {
    await closeAdeccaSession(account.client);
    throw error;
  }
}

// Implements: REQ-ADECCA-21, REQ-ADECCA-22
export async function connectAdecca(
  user: { id: string; email: string },
  { consentVersion, ...credentials }: Credentials
): Promise<void> {
  const expected = normalizeAccessEmail(user.email);

  if (!roleForEmail(expected)) throw new AdeccaError("email-not-eligible");
  const account = await openAdeccaAccount({ ...credentials, userId: user.id });

  try {
    if (!roleForEmail(account.email)) throw new AdeccaError("email-missing");

    if (account.email !== expected) throw new AdeccaError("email-mismatch");
    await linkAdeccaAccount({
      userId: user.id,
      adeccaUserId: account.adeccaUserId,
      consentVersion,
      session: account.client.session,
      courses: account.courses,
    });
  } catch (error) {
    await closeAdeccaSession(account.client);
    throw error;
  }
}
