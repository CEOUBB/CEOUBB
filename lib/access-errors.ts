import { ACCESS_REJECTION_MESSAGE } from "./access-policy.ts";

export class AccessError extends Error {
  override name = "AccessError";
}

const FALLBACK = "No fue posible continuar. Intenta nuevamente.";
const CANCELLED = "Cancelaste el acceso con Google.";
const OFFLINE = "No hay conexión con el servidor. Revisa tu internet e intenta nuevamente.";
const UNVERIFIED_APP =
  "Google no pudo validar esta instalación. Instala la versión más reciente de la app o escríbenos desde Contacto.";
const NO_ACCOUNT =
  "No hay una cuenta de Google disponible. Agrega tu correo institucional en los ajustes del teléfono.";

const MESSAGE_BY_CODE = new Map<string, string>([
  ["auth/popup-closed-by-user", CANCELLED],
  ["auth/cancelled-popup-request", CANCELLED],
  ["auth/user-cancelled", CANCELLED],
  [
    "auth/popup-blocked",
    "El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e intenta nuevamente.",
  ],
  ["auth/network-request-failed", OFFLINE],
  ["auth/user-disabled", "Esta cuenta está deshabilitada. Escríbenos desde Contacto."],
  ["auth/too-many-requests", "Hubo demasiados intentos. Espera unos minutos y vuelve a intentar."],
]);

const MESSAGE_BY_PATTERN: ReadonlyArray<readonly [RegExp, string]> = [
  [/\[16\].*reauth|\[28444\]|developer console is not set up/i, UNVERIFIED_APP],
  [/cancell?ed/i, CANCELLED],
  [/no credentials? available/i, NO_ACCOUNT],
  [/network error|failed to fetch|load failed|networkerror/i, OFFLINE],
];

function errorCode(cause: unknown): string {
  if (typeof cause !== "object" || cause === null || !("code" in cause)) return "";
  return typeof cause.code === "string" ? cause.code : "";
}

export function accessErrorMessage(cause: unknown): string {
  const message = cause instanceof Error ? cause.message.trim() : "";

  if (cause instanceof AccessError && message) return message;
  if (message === ACCESS_REJECTION_MESSAGE) return message;

  const byCode = MESSAGE_BY_CODE.get(errorCode(cause));
  if (byCode) return byCode;

  return MESSAGE_BY_PATTERN.find(([pattern]) => pattern.test(message))?.[1] ?? FALLBACK;
}
