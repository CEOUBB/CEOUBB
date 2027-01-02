import { createSign } from "node:crypto";
import { z } from "zod";
import { firebaseRestOrigins } from "../firebase-endpoints.ts";
import { resolveQaRuntime } from "../qa-runtime.ts";
import { fileNamespace } from "./file-store.ts";
import { SECTION_ROLES, firebaseUidOf, type SectionRole } from "../section-roles.ts";
export type { SectionRole };

/*
  Proyección unidireccional Turso -> Firestore. Turso manda; Firestore sólo
  recibe un marcador mínimo por matrícula activa para que `exists()` en las
  reglas pueda aislar cada sección sin leer la base relacional.

  Es idempotente por construcción: escribir dos veces la misma matrícula deja el
  mismo documento, y una matrícula que deja de estar activa borra su marcador
  para que la regla vuelva a denegar de inmediato.
*/
// Implements: REQ-ACAD-02

export const FIREBASE_PROJECT_ID =
  resolveQaRuntime()?.projectId ?? (process.env.FIREBASE_PROJECT_ID || "centro-de-estudio-ubb");

// Implements: REQ-SEC-10, REQ-STG-01
export function isInstitutionalProduction(): boolean {
  return (
    (process.env.CEOUBB_ENVIRONMENT || process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT || "")
      .trim()
      .toLowerCase() === "production"
  );
}

/** Firestore acepta 500 escrituras por commit; 400 deja margen ante reintentos. */
export const MAX_WRITES_PER_COMMIT = 400;
const FIRESTORE_COMMIT_CONCURRENCY = 5;

const storagePageSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        name: z.string(),
        metageneration: z.string(),
        metadata: z.record(z.string(), z.string()).optional(),
      })
    )
    .optional(),
});
const firestoreTransactionSchema = z.object({ transaction: z.string().min(1) });
const openAcademicPeriodBatchGetSchema = z.tuple([
  z.object({
    found: z.object({
      fields: z.object({ status: z.object({ stringValue: z.literal("abierto") }) }),
    }),
  }),
]);

const ENROLLMENT_STATES = ["activa", "retirada", "congelada"] as const;

export type EnrollmentStatus = (typeof ENROLLMENT_STATES)[number];

export type EnrollmentProjection = {
  seccionId: string;
  userId: string;
  role: SectionRole;
  status: EnrollmentStatus;
  updatedAt?: string;
};

export type PeriodStatus = "abierto" | "cerrado" | "archivado";

export type AcademicSectionProjection = {
  seccionId: string;
  periodoId: string;
};

export type AcademicPeriodProjection = {
  periodoId: string;
  status: PeriodStatus;
  updatedAt?: string;
};

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

export type FirestoreWrite =
  | {
      update: { name: string; fields: Record<string, FirestoreValue> };
      updateMask: { fieldPaths: string[] };
      updateTransforms?: { fieldPath: string; maximum: { integerValue: string } }[];
    }
  | { delete: string };

/** Un segmento de ruta de Firestore no puede ir vacío ni contener separadores. */
export function isValidPathSegment(value: unknown): value is string {
  return (
    typeof value === "string" && value.length > 0 && value.length <= 1500 && !/[/\s]/.test(value)
  );
}

const academicSectionBatchGetSchema = z.tuple([
  z.object({
    found: z.object({
      fields: z.object({
        periodoId: z.object({ stringValue: z.string().refine(isValidPathSegment) }),
      }),
    }),
  }),
]);

export function parseEnrollmentProjection(value: unknown): EnrollmentProjection {
  const input = (value ?? {}) as Partial<EnrollmentProjection>;
  const rawUserId =
    typeof input.userId === "string" ? input.userId.replace(/^firebase:/, "") : input.userId;
  if (!isValidPathSegment(input.seccionId))
    throw new Error("La matrícula no trae un identificador de sección válido.");
  if (!isValidPathSegment(rawUserId))
    throw new Error("La matrícula no trae un identificador de usuario válido.");
  if (!SECTION_ROLES.includes(input.role as SectionRole))
    throw new Error("La matrícula no trae un rol de sección válido.");
  if (!ENROLLMENT_STATES.includes(input.status as EnrollmentStatus))
    throw new Error("La matrícula no trae un estado válido.");
  return {
    seccionId: input.seccionId,
    userId: rawUserId,
    role: input.role as SectionRole,
    status: input.status as EnrollmentStatus,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : undefined,
  };
}

/** Ruta REST del marcador de matrícula: `/enrollments/{uid}/sections/{seccionId}`. */
// Implements: REQ-SEC-07
export function enrollmentDocumentPath(
  userId: string,
  seccionId: string,
  projectId = FIREBASE_PROJECT_ID
) {
  const cleanUid = firebaseUidOf(userId);
  return `projects/${projectId}/databases/(default)/documents/enrollments/${cleanUid}/sections/${seccionId}`;
}

export function academicSectionDocumentPath(seccionId: string, projectId = FIREBASE_PROJECT_ID) {
  return `projects/${projectId}/databases/(default)/documents/academicSections/${seccionId}`;
}

export function academicPeriodDocumentPath(periodoId: string, projectId = FIREBASE_PROJECT_ID) {
  return `projects/${projectId}/databases/(default)/documents/academicPeriods/${periodoId}`;
}

/** Parte una lista de operaciones en lotes que Firestore acepta de una vez. */
export function chunkWrites<T>(items: T[], size = MAX_WRITES_PER_COMMIT): T[][] {
  const limit = Math.max(1, Math.trunc(size));
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += limit) {
    batches.push(items.slice(index, index + limit));
  }
  return batches;
}

/** Traduce una matrícula a la escritura REST que le corresponde. */
export function toFirestoreWrite(
  entry: EnrollmentProjection,
  projectId = FIREBASE_PROJECT_ID
): FirestoreWrite {
  const name = enrollmentDocumentPath(entry.userId, entry.seccionId, projectId);
  if (entry.status !== "activa") return { delete: name };
  const updatedAt = entry.updatedAt ?? new Date().toISOString();
  return {
    update: {
      name,
      fields: {
        seccionId: { stringValue: entry.seccionId },
        role: { stringValue: entry.role },
        status: { stringValue: entry.status },
        updatedAt: { stringValue: updatedAt },
      },
    },
    updateMask: { fieldPaths: ["seccionId", "role", "status", "updatedAt"] },
  };
}

export function toAcademicSectionWrite(
  entry: AcademicSectionProjection,
  projectId = FIREBASE_PROJECT_ID
): FirestoreWrite {
  if (!isValidPathSegment(entry.seccionId) || !isValidPathSegment(entry.periodoId)) {
    throw new Error("La sección académica no trae identificadores válidos.");
  }
  return {
    update: {
      name: academicSectionDocumentPath(entry.seccionId, projectId),
      fields: {
        seccionId: { stringValue: entry.seccionId },
        periodoId: { stringValue: entry.periodoId },
      },
    },
    updateMask: { fieldPaths: ["seccionId", "periodoId"] },
  };
}

export function toAcademicPeriodWrite(
  entry: AcademicPeriodProjection,
  projectId = FIREBASE_PROJECT_ID
): FirestoreWrite {
  if (!isValidPathSegment(entry.periodoId)) {
    throw new Error("El período académico no trae un identificador válido.");
  }
  if (!["abierto", "cerrado", "archivado"].includes(entry.status)) {
    throw new Error("El período académico no trae un estado válido.");
  }
  const updatedAt = entry.updatedAt ?? new Date().toISOString();
  return {
    update: {
      name: academicPeriodDocumentPath(entry.periodoId, projectId),
      fields: {
        periodoId: { stringValue: entry.periodoId },
        status: { stringValue: entry.status },
        updatedAt: { stringValue: updatedAt },
      },
    },
    updateMask: { fieldPaths: ["periodoId", "status", "updatedAt"] },
  };
}

/**
 * Proyecta una matrícula. Devuelve la escritura aplicada para que quien llama
 * pueda registrarla en su propia bitácora.
 */
// Implements: REQ-ACAD-02
export async function projectEnrollmentToFirestore(
  seccionId: string,
  userId: string,
  role: SectionRole,
  status: EnrollmentStatus = "activa"
): Promise<FirestoreWrite> {
  const [write] = await projectEnrollments([{ seccionId, userId, role, status }]);
  return write;
}

/**
 * Proyecta la mutación de un rol de usuario a Firestore usando credenciales de servicio.
 */
// Implements: REQ-SEC-10
export async function projectUserRoleToFirestore(
  userId: string,
  role: "teacher" | "student",
  projectId = FIREBASE_PROJECT_ID
): Promise<void> {
  const clientEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const privateKey = process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim() ?? "";
  if ((!clientEmail || !privateKey) && !resolveQaRuntime()) {
    if (isInstitutionalProduction()) {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_MISSING: faltan credenciales de cuenta de servicio para proyectar roles en producción."
      );
    }
    return;
  }

  const cleanUid = firebaseUidOf(userId);
  const name = `projects/${projectId}/databases/(default)/documents/users/${cleanUid}`;
  const write: FirestoreWrite = {
    update: {
      name,
      fields: {
        role: { stringValue: role },
      },
    },
    updateMask: { fieldPaths: ["role"] },
  };
  try {
    const token = await accessToken();
    await commit([write], token);
  } catch (err) {
    console.error("[projectUserRoleToFirestore] Error projecting role to Firestore:", err);
    throw err;
  }
}

/** Proyecta muchas matrículas particionando en lotes de `MAX_WRITES_PER_COMMIT`. */
// Implements: REQ-ACAD-02
export async function projectEnrollments(
  entries: EnrollmentProjection[]
): Promise<FirestoreWrite[]> {
  const writes = entries.map((entry) => toFirestoreWrite(parseEnrollmentProjection(entry)));
  if (writes.length === 0) return [];
  await commitFirestoreWrites(writes);
  const withdrawnSections = new Set(
    entries.flatMap((entry) => (entry.status !== "activa" ? [entry.seccionId] : []))
  );
  for (const batch of chunkWrites([...withdrawnSections], 5)) {
    await Promise.all(batch.map((sectionId) => invalidateCourseDownloadTokens(sectionId)));
  }
  return writes;
}

// Implements: REQ-SEC-02 — SEC-06: los enlaces históricos dejan de autorizar descargas.
export async function invalidateCourseDownloadTokens(sectionId?: string, dryRun = false) {
  if (sectionId !== undefined && !isValidPathSegment(sectionId))
    throw new Error("Sección inválida.");

  // Implements: REQ-CF-03
  if (fileNamespace()) return 0;
  const bucket =
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    `${FIREBASE_PROJECT_ID}.firebasestorage.app`;
  const base = `${firebaseRestOrigins().storage}/storage/v1/b/${encodeURIComponent(bucket)}/o`;
  const token = await googleAccessToken(STORAGE_SCOPE);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const prefix = sectionId ? `courses/${sectionId}/` : "courses/";
  let pageToken = "";
  let tokenizedFiles = 0;
  // ponytail: recorre los archivos de la sección al revocar; migrar a un gateway si el volumen exige revocación O(1).
  do {
    const query = new URLSearchParams({
      prefix,
      maxResults: "100",
      fields: "nextPageToken,items(name,metageneration,metadata)",
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await fetch(`${base}?${query}`, { headers });

    if (!response.ok) throw new Error("No se pudo invalidar el acceso a archivos anteriores.");
    const page = storagePageSchema.parse(await response.json());

    for (const batch of chunkWrites(page.items ?? [], 10)) {
      await Promise.all(
        batch.map(async (object) => {
          if (!object.name.startsWith(prefix))
            throw new Error("Archivo fuera del alcance de revocación.");

          if (!object.metadata?.firebaseStorageDownloadTokens) return;
          tokenizedFiles++;

          if (dryRun) return;
          const result = await fetch(
            `${base}/${encodeURIComponent(object.name)}?ifMetagenerationMatch=${encodeURIComponent(object.metageneration)}`,
            {
              method: "PATCH",
              headers,
              body: JSON.stringify({ metadata: { firebaseStorageDownloadTokens: null } }),
            }
          );

          if (!result.ok && result.status !== 404)
            throw new Error("Un archivo cambió al revocar sus enlaces. Reintenta.");
        })
      );
    }

    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return tokenizedFiles;
}

async function commitBatches(writes: FirestoreWrite[], token: string): Promise<void> {
  const batches = chunkWrites(writes);
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < batches.length) {
      const index = cursor;
      cursor += 1;
      await commit(batches[index], token);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(FIRESTORE_COMMIT_CONCURRENCY, batches.length) }, () =>
      runWorker()
    )
  );
}

// Implements: REQ-MOODLE-05
export async function commitFirestoreWrites(writes: FirestoreWrite[]): Promise<void> {
  if (writes.length === 0) return;
  const token = await accessToken();
  await commitBatches(writes, token);
}

// Implements: REQ-MOODLE-07 — SEC-03: el archivado compite con esta transacción.
export async function commitOpenSectionWrites(sectionId: string, writes: FirestoreWrite[]) {
  if (!isValidPathSegment(sectionId) || writes.length > MAX_WRITES_PER_COMMIT)
    throw new Error("Lote de sección inválido.");
  const token = await accessToken();
  const documents = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const base = `${firebaseRestOrigins().firestore}/v1/${documents}`;
  const jsonHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  const begin = await fetch(`${base}:beginTransaction`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ options: { readWrite: {} } }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!begin.ok) throw new Error("No se pudo iniciar la comprobación del período.");
  const { transaction } = firestoreTransactionSchema.parse(await begin.json());

  try {
    const section = await fetch(`${base}:batchGet`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        documents: [`${documents}/academicSections/${sectionId}`],
        transaction,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!section.ok) throw new Error("La sección no está sincronizada.");
    const [
      {
        found: { fields },
      },
    ] = academicSectionBatchGetSchema.parse(await section.json());
    const period = await fetch(`${base}:batchGet`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        documents: [`${documents}/academicPeriods/${fields.periodoId.stringValue}`],
        transaction,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!period.ok) throw new Error("El período no está sincronizado.");
    const data = openAcademicPeriodBatchGetSchema.safeParse(await period.json());

    if (!data.success) throw new Error("El período de esta sección está cerrado.");
    const response = await fetch(`${base}:commit`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ writes, transaction }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) throw new Error("El período cambió durante la importación. Reintenta.");
  } catch (cause) {
    await fetch(`${base}:rollback`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ transaction }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => undefined);
    throw cause;
  }
}

export async function projectAcademicSectionsToFirestore(
  entries: AcademicSectionProjection[]
): Promise<FirestoreWrite[]> {
  const writes = entries.map((entry) => toAcademicSectionWrite(entry));

  if (writes.length === 0) return [];
  const token = await accessToken();
  await commitBatches(writes, token);
  return writes;
}

export async function projectAcademicPeriodToFirestore(
  entry: AcademicPeriodProjection
): Promise<FirestoreWrite> {
  const write = toAcademicPeriodWrite(entry);
  const token = await accessToken();
  await commit([write], token);
  return write;
}

async function commit(writes: FirestoreWrite[], token: string) {
  const response = await fetch(
    `${firebaseRestOrigins().firestore}/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(15_000),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Firestore rechazó la proyección de matrículas (HTTP ${response.status}). Revisa la cuenta de servicio y las reglas.`
    );
  }
}

const DATASTORE_SCOPE = "https://www.googleapis.com/auth/datastore";
export const STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_write";

const cachedTokens = new Map<string, { value: string; expiresAt: number }>();
const inFlightTokens = new Map<string, Promise<string>>();

/*
  Sin firebase-admin en el servidor web: se firma un JWT RS256 con la cuenta de
  servicio y se canjea por un token OAuth. Se cachea por ámbito hasta 60 s antes
  de vencer, porque Firestore y Storage piden ámbitos distintos y un token de
  datastore no sirve para subir un objeto.
*/
export async function googleAccessToken(scope: string = DATASTORE_SCOPE): Promise<string> {
  // Firebase emulators accept this administrative token only at the guarded local origins.
  if (resolveQaRuntime()) return "owner";
  const now = Math.floor(Date.now() / 1000);
  const cachedToken = cachedTokens.get(scope);

  if (cachedToken && cachedToken.expiresAt > now + 60) return cachedToken.value;

  const existingRequest = inFlightTokens.get(scope);

  if (existingRequest) return existingRequest;

  const request = (async () => {
    const assertion = signServiceAccountJwt({
      scope,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(
        "La cuenta de servicio de Firebase no pudo autenticarse contra Google OAuth."
      );
    }

    const token = (await response.json()) as { access_token?: string; expires_in?: number };

    if (!token.access_token) throw new Error("Google OAuth no devolvió un token de acceso.");
    const issued = { value: token.access_token, expiresAt: now + (token.expires_in ?? 3600) };
    cachedTokens.set(scope, issued);
    return issued.value;
  })();

  inFlightTokens.set(scope, request);

  try {
    return await request;
  } finally {
    if (inFlightTokens.get(scope) === request) {
      inFlightTokens.delete(scope);
    }
  }
}

export function signServiceAccountJwt(claims: Record<string, unknown>): string {
  const clientEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL ?? "";
  const privateKey = (process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) {
    throw new Error(
      "Faltan FIREBASE_SERVICE_ACCOUNT_EMAIL y FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY para proyectar matrículas."
    );
  }

  const payload = { iss: clientEmail, ...claims };
  const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify(payload))}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(privateKey, "base64url");
  return `${unsigned}.${signature}`;
}

const accessToken = googleAccessToken;

function base64url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}
