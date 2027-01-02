import { privateJson } from "../api-http.ts";
import { AdeccaError } from "./live-client.ts";
import type { AdeccaFailure } from "./live-contract.ts";

const FAILURES: Record<AdeccaFailure, { status: number; error: string }> = {
  credentials: {
    status: 422,
    error: "ADECCA no aceptó esos datos. Revisa tu RUT o alias y tu contraseña.",
  },
  expired: {
    status: 409,
    error: "Tu sesión de ADECCA venció. Vuelve a conectarla para actualizar.",
  },
  unavailable: {
    status: 503,
    error: "ADECCA no responde en este momento. Inténtalo de nuevo en unos minutos.",
  },
  unexpected: {
    status: 502,
    error: "ADECCA respondió de una forma que no reconocemos. No se cambió ningún dato.",
  },
  "email-missing": {
    status: 409,
    error:
      "Tu perfil de ADECCA no muestra un correo institucional, así que no podemos confirmar que la cuenta es tuya.",
  },
  "email-mismatch": {
    status: 409,
    error:
      "El correo institucional de esa cuenta de ADECCA no coincide con el de tu cuenta en Centro de Estudio UBB.",
  },
  "email-not-student": {
    status: 403,
    error:
      "El ingreso con ADECCA es solo para estudiantes. Entra con Google y conecta ADECCA desde tu cuenta.",
  },
  "email-not-eligible": {
    status: 403,
    error:
      "Tu cuenta no usa un correo de la universidad, por lo que no puede conectarse con ADECCA.",
  },
  "account-not-allowed": {
    status: 403,
    error: "Esta cuenta no puede abrirse con ADECCA. Entra con Google.",
  },
  "account-unverified": {
    status: 409,
    error: "Entra primero con Google para verificar tu correo y luego conecta ADECCA.",
  },
  "already-linked": {
    status: 409,
    error: "Esa cuenta de ADECCA ya está conectada a otra cuenta de Centro de Estudio UBB.",
  },
  "different-account": {
    status: 409,
    error: "Tu cuenta ya está conectada a otra cuenta de ADECCA. Desconéctala antes de cambiarla.",
  },
  "rate-limited": {
    status: 429,
    error: "Hubo demasiados intentos. Espera 15 minutos antes de volver a probar.",
  },
  "not-connected": { status: 409, error: "Conecta tu cuenta de ADECCA para continuar." },
  "not-found": { status: 404, error: "No encontramos ese contenido en tu cuenta." },
  "not-available": {
    status: 403,
    error: "Esta actividad solo puede abrirse en ADECCA.",
  },
  "too-large": { status: 413, error: "El archivo supera los 50 MB. Descárgalo desde ADECCA." },
  verification: {
    status: 403,
    error: "No pudimos completar la verificación de seguridad. Inténtalo de nuevo.",
  },
  disabled: { status: 404, error: "La conexión con ADECCA no está disponible." },
};

export function adeccaFailure(code: AdeccaFailure): Response {
  const { status, error } = FAILURES[code];
  return privateJson(
    { error, code },
    { status, headers: status === 429 ? { "Retry-After": "900" } : undefined }
  );
}

// Implements: REQ-ADECCA-24
export function adeccaErrorResponse(error: unknown): Response {
  if (!(error instanceof AdeccaError)) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    console.error(
      "[ADECCA]:",
      cause instanceof Error
        ? `${cause.name}: ${cause.message.split("\n")[0]}`
        : "Error desconocido"
    );
    return privateJson(
      { error: "No fue posible completar la operación.", code: "unexpected" },
      { status: 500 }
    );
  }

  if (error.reason === "unexpected" || error.reason === "unavailable")
    console.error("[ADECCA]:", error.message);
  return adeccaFailure(error.reason);
}
