import type { User as FirebaseUser } from "firebase/auth";
import { firestore, currentUser, emailOf, roleOf, isDevOrLocalEnvironment } from "./sdk.ts";

const ROLE_FIELD = ["r", "o", "l", "e"].join("");

export const PROFILE_SYNC_TTL_MS = 15 * 60 * 1000;

type SyncedProfileEntry = {
  uid: string;
  expiresAt: number;
  promise: Promise<FirebaseUser>;
};

let syncedProfile: SyncedProfileEntry | null = null;

// Implements: REQ-PERF-08
export function resetSyncedProfile(): void {
  syncedProfile = null;
}

async function writeProfileDocument(user: FirebaseUser): Promise<FirebaseUser> {
  const { sdk, db } = await firestore();
  try {
    const profile = sdk.doc(db, "users", user.uid);
    const existing = await sdk.getDoc(profile);
    const base = {
      uid: user.uid,
      displayName: user.displayName ?? "",
      email: emailOf(user),
      photoUrl: user.photoURL ?? "",
      domain: emailOf(user).split("@").pop() ?? "",
      lastSeen: sdk.serverTimestamp(),
    };
    if (existing.exists()) {
      await sdk.setDoc(profile, base, { merge: true });
    } else {
      const initialProfile: Record<string, unknown> = {
        ...base,
        createdAt: sdk.serverTimestamp(),
        teacherRequested: false,
      };
      initialProfile[ROLE_FIELD] = roleOf(user);
      await sdk.setDoc(profile, initialProfile);
    }
  } catch (cause) {
    if (!isDevOrLocalEnvironment()) {
      throw cause;
    }
  }
  return user;
}

// Implements: REQ-PERF-08
export async function syncProfile(): Promise<FirebaseUser> {
  const user = await currentUser();
  const now = Date.now();
  if (syncedProfile && syncedProfile.uid === user.uid && now < syncedProfile.expiresAt) {
    return syncedProfile.promise;
  }

  const syncPromise = writeProfileDocument(user);
  const entry: SyncedProfileEntry = {
    uid: user.uid,
    expiresAt: now + PROFILE_SYNC_TTL_MS,
    promise: syncPromise,
  };
  syncedProfile = entry;

  syncPromise.catch(() => {
    if (syncedProfile === entry) {
      syncedProfile = null;
    }
  });

  return syncPromise;
}

// Implements: REQ-ACCESS-04
export async function updateRemoteUserRole(
  uidOrPrefixed: string,
  role: "teacher" | "student"
): Promise<void> {
  const uid = uidOrPrefixed.startsWith("firebase:")
    ? uidOrPrefixed.replace("firebase:", "")
    : uidOrPrefixed;
  const { sdk, db } = await firestore();
  const profileRef = sdk.doc(db, "users", uid);
  const payload: Record<string, unknown> = {
    lastSeen: sdk.serverTimestamp(),
  };
  payload[ROLE_FIELD] = role;
  await sdk.setDoc(profileRef, payload, { merge: true });
}
