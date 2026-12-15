import { createHash } from "node:crypto";
import { normalizeAccessEmail } from "./access-policy.ts";

export const MAX_ENROLLMENT_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_ENROLLMENT_ROWS = 12_000;
export const ENROLLMENT_PREVIEW_PAGE_SIZE = 50;
export const MAX_IMPORT_QUERY_SIZE = 100;

export type EnrollmentImportErrorCode =
  | "invalid_request"
  | "unauthenticated"
  | "unauthorized_origin"
  | "forbidden"
  | "section_not_found"
  | "period_closed"
  | "preview_changed"
  | "file_too_large"
  | "invalid_csv"
  | "projection_pending"
  | "internal_error";

export class EnrollmentImportError extends Error {
  readonly code: EnrollmentImportErrorCode;
  readonly status: number;

  constructor(code: EnrollmentImportErrorCode, message: string, status: number) {
    super(message);
    this.name = "EnrollmentImportError";
    this.code = code;
    this.status = status;
  }
}

export type ParsedEnrollmentRow = {
  row: number;
  name: string;
  email: string;
  error: string | null;
};

export type EnrollmentImportStatus =
  "activate" | "reactivate" | "pending" | "unchanged" | "invalid";

export type ClassifiedEnrollmentRow = {
  row: number;
  name: string;
  email: string;
  status: EnrollmentImportStatus;
  message: string;
  userId: string | null;
};

export type EnrollmentPreviewRow = Omit<ClassifiedEnrollmentRow, "userId">;

export type EnrollmentImportTotals = Record<EnrollmentImportStatus, number>;

export type EnrollmentImportPreview = {
  fingerprint: string;
  rows: EnrollmentPreviewRow[];
  totals: EnrollmentImportTotals;
  totalRows: number;
  page: number;
  pageSize: number;
  totalPages: number;
  canApply: boolean;
};

export type RegisteredImportUser = {
  id: string;
  email: string;
};

export type CurrentEnrollment = {
  userId: string;
  role: "teacher" | "student" | "assistant" | "coordinator";
  status: "activa" | "retirada" | "congelada";
};

export type EnrollmentImportState = {
  registeredUsers: RegisteredImportUser[];
  currentEnrollments: CurrentEnrollment[];
  pendingEmails: string[];
};

export function classifyEnrollmentRows(
  rows: ParsedEnrollmentRow[],
  state: EnrollmentImportState
): ClassifiedEnrollmentRow[] {
  const usersByEmail = new Map(
    state.registeredUsers.map((user) => [normalizeAccessEmail(user.email), user])
  );
  const enrollmentsByUserId = new Map(
    state.currentEnrollments.map((enrollment) => [enrollment.userId, enrollment])
  );
  const pendingEmails = new Set(state.pendingEmails.map(normalizeAccessEmail));

  return rows.map((row) => {
    if (row.error) return classified(row, "invalid", row.error, null);
    const user = usersByEmail.get(row.email);

    if (!user) {
      return pendingEmails.has(row.email)
        ? classified(row, "unchanged", "Ya espera el primer ingreso del estudiante.", null)
        : classified(row, "pending", "Quedará pendiente hasta el primer ingreso.", null);
    }

    const enrollment = enrollmentsByUserId.get(user.id);

    if (!enrollment) {
      return classified(row, "activate", "Se matriculará al aplicar el archivo.", user.id);
    }

    if (enrollment.status === "activa") {
      return classified(
        row,
        "unchanged",
        enrollment.role === "student"
          ? "Ya tiene una matrícula activa."
          : "Ya tiene una matrícula activa con otro rol en la sección.",
        user.id
      );
    }

    return classified(row, "reactivate", "Su matrícula se activará como estudiante.", user.id);
  });
}

export function enrollmentImportFingerprint(
  sectionId: string,
  rows: ParsedEnrollmentRow[]
): string {
  const normalized = rows.map(({ name, email }) => [name, email]);
  return createHash("sha256")
    .update(JSON.stringify([sectionId, normalized]))
    .digest("hex");
}

export function enrollmentImportTotals(rows: ClassifiedEnrollmentRow[]): EnrollmentImportTotals {
  const totals: EnrollmentImportTotals = {
    activate: 0,
    reactivate: 0,
    pending: 0,
    unchanged: 0,
    invalid: 0,
  };

  for (const row of rows) {
    totals[row.status] += 1;
  }

  return totals;
}

export function enrollmentPreviewPage(
  fingerprint: string,
  rows: ClassifiedEnrollmentRow[],
  requestedPage = 1,
  pageSize = ENROLLMENT_PREVIEW_PAGE_SIZE
): EnrollmentImportPreview {
  const safePageSize = Math.max(1, Math.min(MAX_IMPORT_QUERY_SIZE, Math.trunc(pageSize)));
  const totalPages = Math.max(1, Math.ceil(rows.length / safePageSize));
  const page = Math.max(1, Math.min(totalPages, Math.trunc(requestedPage) || 1));
  const start = (page - 1) * safePageSize;
  const totals = enrollmentImportTotals(rows);
  return {
    fingerprint,
    rows: rows.slice(start, start + safePageSize).map(publicPreviewRow),
    totals,
    totalRows: rows.length,
    page,
    pageSize: safePageSize,
    totalPages,
    canApply: rows.length > 0 && totals.invalid === 0,
  };
}

export function buildEnrollmentMutationPlan(rows: ClassifiedEnrollmentRow[]) {
  if (rows.some((row) => row.status === "invalid")) {
    throw new EnrollmentImportError(
      "invalid_csv",
      "Corrige las filas observadas antes de aplicar la carga.",
      422
    );
  }

  return {
    enrollments: rows.flatMap((row) =>
      row.userId && (row.status === "activate" || row.status === "reactivate")
        ? [{ userId: row.userId, email: row.email, name: row.name }]
        : []
    ),
    pending: rows.flatMap((row) =>
      row.status === "pending" ? [{ email: row.email, name: row.name }] : []
    ),
    registeredForProjection: rows.flatMap((row) =>
      row.userId ? [{ userId: row.userId, email: row.email, name: row.name }] : []
    ),
  };
}

export function importChunks<T>(items: T[], size = MAX_IMPORT_QUERY_SIZE): T[][] {
  const limit = Math.max(1, Math.min(MAX_IMPORT_QUERY_SIZE, Math.trunc(size)));
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += limit) {
    chunks.push(items.slice(index, index + limit));
  }

  return chunks;
}

function classified(
  row: ParsedEnrollmentRow,
  status: EnrollmentImportStatus,
  message: string,
  userId: string | null
): ClassifiedEnrollmentRow {
  return { row: row.row, name: row.name, email: row.email, status, message, userId };
}

function publicPreviewRow(row: ClassifiedEnrollmentRow): EnrollmentPreviewRow {
  return {
    row: row.row,
    name: row.name,
    email: row.email,
    status: row.status,
    message: row.message,
  };
}
