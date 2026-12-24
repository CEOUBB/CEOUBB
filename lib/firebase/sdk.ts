import { getAuth, onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { firebaseApp, firebaseEmulatorsReady } from "../firebase-client.ts";
import { qaClientRuntime } from "../qa-runtime.ts";
import { type AccountRole, roleForEmail } from "../access-policy.ts";

const auth = getAuth(firebaseApp);

let firestoreHandle: Promise<{
  sdk: typeof import("firebase/firestore");
  db: ReturnType<typeof import("firebase/firestore").getFirestore>;
}> | null = null;
let storageHandle: Promise<{
  sdk: typeof import("firebase/storage");
  storage: ReturnType<typeof import("firebase/storage").getStorage>;
}> | null = null;
let functionsHandle: Promise<{
  sdk: typeof import("firebase/functions");
  functions: ReturnType<typeof import("firebase/functions").getFunctions>;
}> | null = null;

export function firestore() {
  firestoreHandle ??= firebaseEmulatorsReady
    .then(() => import("firebase/firestore"))
    .then((sdk) => ({
      sdk,
      db: sdk.getFirestore(firebaseApp),
    }));
  return firestoreHandle;
}

export function cloudStorage() {
  storageHandle ??= firebaseEmulatorsReady
    .then(() => import("firebase/storage"))
    .then((sdk) => ({
      sdk,
      storage: sdk.getStorage(firebaseApp),
    }));
  return storageHandle;
}

// Implements: REQ-AUDIT-01, REQ-AUDIT-07
export function cloudFunctions() {
  functionsHandle ??= firebaseEmulatorsReady
    .then(() => import("firebase/functions"))
    .then((sdk) => ({
      sdk,
      functions: sdk.getFunctions(
        firebaseApp,
        qaClientRuntime() ? "southamerica-west1" : `${window.location.origin}/api/functions`
      ),
    }));
  return functionsHandle;
}

export function isDevOrLocalEnvironment(): boolean {
  if (qaClientRuntime()) return false;
  if (typeof window === "undefined") {
    return process.env.NODE_ENV === "development";
  }
  const host = window.location.hostname;
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".local") ||
    process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT === "preview"
  );
}

export type SessionIdentity = Pick<FirebaseUser, "uid" | "displayName" | "email" | "photoURL">;

export function currentUser(): Promise<SessionIdentity> {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise<SessionIdentity>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => {
        unsubscribe();
        if (typeof window !== "undefined" && isDevOrLocalEnvironment()) {
          resolve({
            uid: "dev:teacher-demo",
            displayName: "Docente Demo",
            email: "docente.demo@ubiobio.cl",
            photoURL: null,
          });
          return;
        }
        reject(new Error("Tu sesión de Google expiró. Cierra sesión y vuelve a ingresar."));
      },
      isDevOrLocalEnvironment() ? 1000 : 10000
    );
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      window.clearTimeout(timeout);
      unsubscribe();
      resolve(user);
    });
  });
}

// Implements: REQ-CF-02
export async function idToken(): Promise<string> {
  await currentUser();

  if (!auth.currentUser) throw new Error("Tu sesión de Google expiró. Vuelve a ingresar.");
  return auth.currentUser.getIdToken();
}

export function emailOf(user: Pick<SessionIdentity, "email">): string {
  return (user.email ?? "").toLowerCase();
}

export function roleOf(user: Pick<SessionIdentity, "email">): AccountRole {
  return roleForEmail(user.email ?? "") ?? "student";
}

export function authorFields(user: Pick<SessionIdentity, "uid" | "displayName" | "email">) {
  return { authorId: user.uid, authorName: user.displayName ?? "", authorEmail: emailOf(user) };
}
