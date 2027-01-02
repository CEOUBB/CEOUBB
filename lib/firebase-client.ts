import { getApp, getApps, initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { ACCESS_REJECTION_MESSAGE, roleForEmail } from "./access-policy.ts";
import { firebaseConfigFromEnvironment } from "./firebase-config.ts";
import { qaClientRuntime } from "./qa-runtime.ts";

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

const firebaseConfig = firebaseConfigFromEnvironment();

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

let appCheckInitialized = false;

export function ensureAppCheck() {
  if (typeof window === "undefined" || appCheckInitialized) return;
  if (qaClientRuntime()) return;

  // En previews transitorias (*.workers.dev), reCAPTCHA Enterprise no admite orígenes comodín en public suffixes
  if (
    process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT === "preview" ||
    window.location.hostname.endsWith(".workers.dev")
  ) {
    return;
  }

  appCheckInitialized = true;

  if (
    process.env.NODE_ENV === "development" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }

  initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider("6Lc_K5UtAAAAAAke6LXqyn3gVV4L3DxDGXfUoZMb"),
    isTokenAutoRefreshEnabled: true,
  });
}

// Implements: REQ-QA-02, REQ-QA-03
const qa = qaClientRuntime();
if (qa) {
  const auth = getAuth(firebaseApp);
  if (!auth.emulatorConfig) connectAuthEmulator(auth, qa.auth.origin, { disableWarnings: true });
}

// Keep production's initial bundle small; callers wait before using any lazy SDK.
export const firebaseEmulatorsReady = qa
  ? Promise.all([
      import("firebase/firestore").then((sdk) => {
        sdk.connectFirestoreEmulator(
          sdk.getFirestore(firebaseApp),
          qa.firestore.host,
          qa.firestore.port
        );
      }),
      import("firebase/storage").then((sdk) => {
        sdk.connectStorageEmulator(sdk.getStorage(firebaseApp), qa.storage.host, qa.storage.port);
      }),
      import("firebase/functions").then((sdk) => {
        sdk.connectFunctionsEmulator(
          sdk.getFunctions(firebaseApp, "southamerica-west1"),
          qa.functions.host,
          qa.functions.port
        );
      }),
    ])
  : Promise.resolve();

function institutionalProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

/*
  Dentro de la WebView `signInWithPopup` no funciona — el almacenamiento está
  particionado y la ventana emergente nunca vuelve. La app abre la hoja nativa de
  Google y canjea la credencial resultante; el navegador conserva el popup.
  Las dos ramas terminan en el mismo `User` de Firebase.
*/
// Implements: REQ-CAP-12
async function nativeCredentialSignIn() {
  const result = await FirebaseAuthentication.signInWithGoogle();
  const idToken = result.credential?.idToken;
  if (!idToken) throw new Error("Google no devolvió una credencial utilizable.");
  const credential = GoogleAuthProvider.credential(idToken, result.credential?.accessToken);
  return signInWithCredential(getAuth(firebaseApp), credential);
}

/** Cierra la sesión en las dos capas: sin esto la hoja nativa recuerda la cuenta rechazada. */
// Implements: REQ-CAP-12b
export async function signOutOfFirebase() {
  if (Capacitor.isNativePlatform()) {
    await import("./push-notifications.ts")
      .then(({ unregisterPushNotifications }) => unregisterPushNotifications())
      .catch(() => undefined);
  }

  const results = await Promise.allSettled([
    signOut(getAuth(firebaseApp)),
    import("./firebase/profile.ts").then(({ resetSyncedProfile }) => resetSyncedProfile()),
    ...(Capacitor.isNativePlatform() ? [FirebaseAuthentication.signOut()] : []),
  ]);
  const failure = results.find((result) => result.status === "rejected");

  if (failure?.status === "rejected") throw failure.reason;
}

async function isRegisteredOwner(uid: string): Promise<boolean> {
  try {
    await firebaseEmulatorsReady;
    const { doc, getDoc, getFirestore } = await import("firebase/firestore");
    const db = getFirestore(firebaseApp);
    const snap = await getDoc(doc(db, "users", uid));
    return snap.exists() && snap.data()?.role === "owner";
  } catch {
    return false;
  }
}

// Implements: REQ-CAP-12, REQ-CAP-12b
export async function signInWithInstitutionalGoogle() {
  ensureAppCheck();
  const result = Capacitor.isNativePlatform()
    ? await nativeCredentialSignIn()
    : await signInWithPopup(getAuth(firebaseApp), institutionalProvider());

  // El rol siempre lo decide `roleForEmail`: ni la capa nativa ni esta función
  // vuelven a interpretar el dominio del correo.
  if (!roleForEmail(result.user.email ?? "")) {
    const owner = await isRegisteredOwner(result.user.uid);
    if (!owner) {
      await signOutOfFirebase();
      throw new Error(ACCESS_REJECTION_MESSAGE);
    }
  }

  return result.user.getIdToken(true);
}

// Implements: REQ-ADECCA-22
export async function signInWithAdeccaToken(customToken: string) {
  ensureAppCheck();
  const { user } = await signInWithCustomToken(getAuth(firebaseApp), customToken);
  return user.getIdToken(true);
}

export function watchGooglePhoto(onPhoto: (url: string | null) => void) {
  return onAuthStateChanged(getAuth(firebaseApp), (user) => onPhoto(user?.photoURL ?? null));
}
