import { privateJson, readBoundedJson, rejectCrossOrigin } from "../../../../lib/api-http.ts";
import {
  EnrollmentImportError,
  MAX_ENROLLMENT_CSV_BYTES,
} from "../../../../lib/bulk-enrollment.ts";

const MAX_JSON_OVERHEAD_BYTES = 128 * 1024;
const MAX_ENROLLMENT_PAYLOAD_BYTES = MAX_ENROLLMENT_CSV_BYTES + MAX_JSON_OVERHEAD_BYTES;

export async function enrollmentImportPayload(
  request: Request,
  requireFingerprint: boolean
): Promise<{
  sectionId: string;
  csv: string;
  page?: number;
  fingerprint?: string;
}> {
  if (rejectCrossOrigin(request)) {
    throw new EnrollmentImportError("unauthorized_origin", "Origen no autorizado.", 403);
  }

  const parsed = await readBoundedJson(request, MAX_ENROLLMENT_PAYLOAD_BYTES);
  if (!parsed.ok) {
    if (parsed.status === 413) {
      throw new EnrollmentImportError(
        "file_too_large",
        "El archivo supera el máximo de 5 MiB.",
        413
      );
    }
    throw new EnrollmentImportError(
      "invalid_request",
      "La solicitud no contiene JSON válido.",
      400
    );
  }

  const value = parsed.value;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new EnrollmentImportError("invalid_request", "La solicitud no es válida.", 400);
  }
  const sectionId =
    "sectionId" in value && typeof value.sectionId === "string" ? value.sectionId.trim() : "";
  const csv = "csv" in value && typeof value.csv === "string" ? value.csv : "";
  const page =
    "page" in value && typeof value.page === "number" && Number.isInteger(value.page)
      ? value.page
      : 1;
  const fingerprint =
    "fingerprint" in value && typeof value.fingerprint === "string" ? value.fingerprint : undefined;

  if (!sectionId || !csv || page < 1) {
    throw new EnrollmentImportError("invalid_request", "La solicitud no es válida.", 400);
  }
  if (requireFingerprint && !/^[a-f0-9]{64}$/.test(fingerprint ?? "")) {
    throw new EnrollmentImportError(
      "invalid_request",
      "Primero debes previsualizar el archivo.",
      400
    );
  }
  return { sectionId, csv, page, fingerprint };
}

export function enrollmentImportError(cause: unknown) {
  if (cause instanceof EnrollmentImportError) {
    return privateJson({ error: cause.message, code: cause.code }, { status: cause.status });
  }
  return privateJson(
    { error: "No fue posible procesar la carga de matrículas.", code: "internal_error" },
    { status: 500 }
  );
}
