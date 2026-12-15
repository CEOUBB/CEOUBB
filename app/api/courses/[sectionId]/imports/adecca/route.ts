import { privateJson, readBoundedJson } from "../../../../../../lib/api-http.ts";
import { getSessionUser } from "../../../../../../lib/auth.ts";
import { containsForbiddenSecretMaterial } from "../../../../../../lib/adecca/privacy.ts";
import { isSectionId } from "../../../../../../lib/section-roles.ts";
import type {
  AdeccaImportPost,
  AdeccaImportSource,
  AdeccaRosterParticipant,
} from "../../../../../../lib/adecca/types.ts";
import {
  AdeccaImportServiceError,
  type AdeccaImportWarningSummary,
  authorizeAdeccaImport,
  completeAdeccaImport,
  listAdeccaImports,
  purgeExpiredPendingAdeccaEnrollments,
  reconcileAdeccaRoster,
  startAdeccaImport,
  validateAdeccaImportPlan,
  writeAdeccaImportPosts,
} from "../../../../../../lib/services/adecca-import.ts";

export const dynamic = "force-dynamic";

const MAX_ADECCA_IMPORT_BODY_BYTES = 2 * 1024 * 1024;

type AdeccaRouteContext = { params: Promise<{ sectionId: string }> };

const HEX64_PATTERN = /^[a-f0-9]{64}$/i;
const RUN_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const SOURCE_KEYS = new Set([
  "sourceKey",
  "fingerprint",
  "courseId",
  "courseName",
  "courseShortName",
  "adeccaVersion",
  "fileName",
  "sourceFormat",
]);

function containsForbiddenSecretField(value: object): boolean {
  return Object.entries(value).some(([key, child]) =>
    key === "runToken"
      ? typeof child !== "string" || !RUN_TOKEN_PATTERN.test(child)
      : containsForbiddenSecretMaterial({ [key]: child })
  );
}

function failure(message: string, status: number, code: string) {
  return privateJson({ error: message, code }, { status });
}

function sourceFrom(value: unknown): AdeccaImportSource {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AdeccaImportServiceError(
      "El origen de la importación no es válido.",
      "INVALID_IMPORT_BATCH",
      400
    );
  }

  const source = value as Partial<AdeccaImportSource>;

  if (Object.keys(source).some((key) => !SOURCE_KEYS.has(key))) {
    throw new AdeccaImportServiceError(
      "El origen contiene campos fuera del contrato.",
      "INVALID_IMPORT_BATCH",
      400
    );
  }

  const fields = [
    source.sourceKey,
    source.fingerprint,
    source.courseId,
    source.courseName,
    source.courseShortName,
    source.adeccaVersion,
    source.fileName,
    source.sourceFormat,
  ];

  if (fields.some((field) => typeof field !== "string" || field.length > 500)) {
    throw new AdeccaImportServiceError(
      "El origen de la importación no es válido.",
      "INVALID_IMPORT_BATCH",
      400
    );
  }

  if (
    !HEX64_PATTERN.test(source.sourceKey ?? "") ||
    !HEX64_PATTERN.test(source.fingerprint ?? "") ||
    !source.fileName?.trim() ||
    !["zip", "json", "csv"].includes(source.sourceFormat ?? "")
  ) {
    throw new AdeccaImportServiceError(
      "Faltan identificadores del paquete.",
      "INVALID_IMPORT_BATCH",
      400
    );
  }

  return source as AdeccaImportSource;
}

async function sessionAndSection(request: Request, context: AdeccaRouteContext) {
  const [actor, { sectionId }] = await Promise.all([getSessionUser(request), context.params]);

  if (!actor) {
    throw new AdeccaImportServiceError("Inicia sesión para continuar.", "UNAUTHENTICATED", 401);
  }

  if (!sectionId || sectionId.length > 100 || !isSectionId(sectionId)) {
    throw new AdeccaImportServiceError("La sección no es válida.", "INVALID_IMPORT_BATCH", 400);
  }

  const authorization = await authorizeAdeccaImport(actor, sectionId);
  return { actor, sectionId, authorization };
}

function handleError(error: unknown) {
  if (error instanceof AdeccaImportServiceError) {
    return failure(error.message, error.status, error.code);
  }

  console.error("[ADECCA Import API]:", error);
  return failure("No fue posible completar la importación.", 500, "IMPORT_INFRASTRUCTURE");
}

export async function GET(request: Request, context: AdeccaRouteContext) {
  try {
    const { actor, sectionId, authorization } = await sessionAndSection(request, context);
    const url = new URL(request.url);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10);
    const before = url.searchParams.get("before") || undefined;
    const imports = await listAdeccaImports(
      actor,
      sectionId,
      Number.isFinite(limit) ? limit : 20,
      before,
      { authorization }
    );
    const last = imports.at(-1);
    return privateJson({
      imports,
      nextCursor: last ? `${last.updatedAt}|${last.id}` : null,
    });
  } catch (error) {
    return handleError(error);
  }
}

// Implements: REQ-SEC-23
export async function POST(request: Request, context: AdeccaRouteContext) {
  const origin = request.headers.get("origin");
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get("sec-fetch-site")?.trim().toLowerCase() === "cross-site"
  ) {
    return failure("Origen no autorizado.", 403, "UNAUTHORIZED_ORIGIN");
  }

  try {
    const { actor, sectionId, authorization } = await sessionAndSection(request, context);
    const parsedBody = await readBoundedJson(request, MAX_ADECCA_IMPORT_BODY_BYTES);
    if (!parsedBody.ok) {
      return failure(
        parsedBody.status === 413
          ? parsedBody.error
          : "El cuerpo de la petición no es un JSON válido.",
        parsedBody.status,
        parsedBody.status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON"
      );
    }
    const value = parsedBody.value;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return failure("El cuerpo de la petición no es válido.", 400, "INVALID_IMPORT_BATCH");
    }
    if (containsForbiddenSecretField(value)) {
      return failure(
        "La importación no admite credenciales ni secretos.",
        400,
        "INVALID_IMPORT_BATCH"
      );
    }
    const input = value as {
      action?: string;
      source?: unknown;
      plan?: unknown;
      sourceKey?: string;
      fingerprint?: string;
      runToken?: string;
      posts?: AdeccaImportPost[];
      participants?: AdeccaRosterParticipant[];
      warningCount?: number;
      warningCategories?: AdeccaImportWarningSummary["warningCategories"];
    };
    if (input.action === "start") {
      await purgeExpiredPendingAdeccaEnrollments();
      return privateJson(
        await startAdeccaImport(
          actor,
          sectionId,
          sourceFrom(input.source),
          validateAdeccaImportPlan(input.plan),
          { authorization, secretChecked: true }
        )
      );
    }

    if (input.action === "content") {
      const sourceKey = typeof input.sourceKey === "string" ? input.sourceKey : "";
      const fingerprint = typeof input.fingerprint === "string" ? input.fingerprint : "";
      const runToken = typeof input.runToken === "string" ? input.runToken : "";

      if (!HEX64_PATTERN.test(sourceKey) || !HEX64_PATTERN.test(fingerprint)) {
        throw new AdeccaImportServiceError(
          "Faltan identificadores del paquete.",
          "INVALID_IMPORT_BATCH",
          400
        );
      }
      return privateJson(
        await writeAdeccaImportPosts(
          actor,
          sectionId,
          sourceKey,
          fingerprint,
          runToken,
          Array.isArray(input.posts) ? input.posts : [],
          { authorization, secretChecked: true }
        )
      );
    }

    if (input.action === "roster") {
      const sourceKey = typeof input.sourceKey === "string" ? input.sourceKey : "";
      const fingerprint = typeof input.fingerprint === "string" ? input.fingerprint : "";
      const runToken = typeof input.runToken === "string" ? input.runToken : "";

      if (!HEX64_PATTERN.test(sourceKey) || !HEX64_PATTERN.test(fingerprint)) {
        throw new AdeccaImportServiceError(
          "Faltan identificadores del paquete.",
          "INVALID_IMPORT_BATCH",
          400
        );
      }
      return privateJson(
        await reconcileAdeccaRoster(
          actor,
          sectionId,
          sourceKey,
          fingerprint,
          runToken,
          Array.isArray(input.participants) ? input.participants : [],
          { authorization }
        )
      );
    }

    if (input.action === "complete") {
      const sourceKey = typeof input.sourceKey === "string" ? input.sourceKey : "";
      const fingerprint = typeof input.fingerprint === "string" ? input.fingerprint : "";
      const runToken = typeof input.runToken === "string" ? input.runToken : "";
      return privateJson(
        await completeAdeccaImport(
          actor,
          sectionId,
          sourceKey,
          fingerprint,
          runToken,
          {
            warningCount: input.warningCount ?? Number.NaN,
            warningCategories: Array.isArray(input.warningCategories)
              ? input.warningCategories
              : [],
          },
          { authorization }
        )
      );
    }

    return failure("Acción de importación desconocida.", 400, "INVALID_IMPORT_BATCH");
  } catch (error) {
    return handleError(error);
  }
}
