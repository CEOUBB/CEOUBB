import Papa from "papaparse";
import { normalizeAccessEmail, roleForEmail } from "./access-policy.ts";
import {
  ENROLLMENT_PREVIEW_PAGE_SIZE,
  EnrollmentImportError,
  MAX_ENROLLMENT_CSV_BYTES,
  MAX_ENROLLMENT_ROWS,
  MAX_IMPORT_QUERY_SIZE,
  buildEnrollmentMutationPlan,
  classifyEnrollmentRows,
  enrollmentImportFingerprint,
  enrollmentImportTotals,
  enrollmentPreviewPage,
  importChunks,
  type ClassifiedEnrollmentRow,
  type CurrentEnrollment,
  type EnrollmentImportErrorCode,
  type EnrollmentImportPreview,
  type EnrollmentImportState,
  type EnrollmentImportStatus,
  type EnrollmentImportTotals,
  type EnrollmentPreviewRow,
  type ParsedEnrollmentRow,
  type RegisteredImportUser,
} from "./bulk-enrollment-common.ts";

export {
  ENROLLMENT_PREVIEW_PAGE_SIZE,
  EnrollmentImportError,
  MAX_ENROLLMENT_CSV_BYTES,
  MAX_ENROLLMENT_ROWS,
  MAX_IMPORT_QUERY_SIZE,
  buildEnrollmentMutationPlan,
  classifyEnrollmentRows,
  enrollmentImportFingerprint,
  enrollmentImportTotals,
  enrollmentPreviewPage,
  importChunks,
  type ClassifiedEnrollmentRow,
  type CurrentEnrollment,
  type EnrollmentImportErrorCode,
  type EnrollmentImportPreview,
  type EnrollmentImportState,
  type EnrollmentImportStatus,
  type EnrollmentImportTotals,
  type EnrollmentPreviewRow,
  type ParsedEnrollmentRow,
  type RegisteredImportUser,
};

const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_HEADERS = new Set(["correo", "email", "correo_institucional"]);
const NAME_HEADERS = new Set(["nombre", "name", "nombre_completo"]);

type CsvRecord = {
  line: number;
  values: string[];
};

export function parseEnrollmentCsv(csv: string): ParsedEnrollmentRow[] {
  if (typeof csv !== "string" || csv.trim().length === 0) {
    throw new EnrollmentImportError("invalid_csv", "El archivo CSV está vacío.", 422);
  }
  // Implements: REQ-PERF-03
  const byteLength =
    typeof Buffer !== "undefined" ? Buffer.byteLength(csv, "utf8") : new Blob([csv]).size;

  if (byteLength > MAX_ENROLLMENT_CSV_BYTES) {
    throw new EnrollmentImportError("file_too_large", "El archivo supera el máximo de 5 MiB.", 413);
  }

  const source = csv.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(source);
  const parsed = Papa.parse<string[]>(source, { delimiter });

  const quoteErr = parsed.errors.find((err) => err.type === "Quotes");
  if (quoteErr) {
    const line =
      quoteErr.index !== undefined
        ? source.slice(0, quoteErr.index).split(/\r\n|\r|\n/).length
        : quoteErr.row !== undefined
          ? quoteErr.row + 1
          : 1;
    throw new EnrollmentImportError(
      "invalid_csv",
      `La fila ${line} tiene comillas mal formadas o texto fuera de lugar.`,
      422
    );
  }

  const rawData = parsed.data;
  if (rawData.length === 0) {
    throw new EnrollmentImportError("invalid_csv", "El archivo CSV no tiene cabecera.", 422);
  }

  const headerRow = rawData[0];
  if (!headerRow || !headerRow.some(validText)) {
    throw new EnrollmentImportError("invalid_csv", "El archivo CSV no tiene cabecera.", 422);
  }

  const newlinesInRow = (row: string[]) =>
    row.reduce((count, field) => count + (field.match(/\r\n|\r|\n/g)?.length ?? 0), 0);

  let currentLine = 1 + 1 + newlinesInRow(headerRow);
  const records: CsvRecord[] = [];

  for (const row of rawData.slice(1)) {
    const rowLine = currentLine;
    const hasText = row.some(validText);
    currentLine += 1 + newlinesInRow(row);
    if (hasText) {
      records.push({ line: rowLine, values: row });
    }
  }

  if (records.length > MAX_ENROLLMENT_ROWS) {
    throw new EnrollmentImportError(
      "file_too_large",
      `El archivo supera el máximo de ${MAX_ENROLLMENT_ROWS.toLocaleString("es-CL")} estudiantes.`,
      413
    );
  }

  const headers = headerRow.map(normalizeHeader);
  const emailIndex = headers.findIndex((value) => EMAIL_HEADERS.has(value));
  const nameIndex = headers.findIndex((value) => NAME_HEADERS.has(value));
  if (emailIndex < 0 || nameIndex < 0) {
    throw new EnrollmentImportError(
      "invalid_csv",
      "La cabecera debe incluir las columnas nombre y correo.",
      422
    );
  }

  const seenEmails = new Set<string>();
  return records.map((record) => {
    const name = normalizeName(record.values[nameIndex] ?? "");
    const email = normalizeAccessEmail(record.values[emailIndex] ?? "");
    let error: string | null = null;

    if (
      record.values.length > headers.length &&
      record.values.slice(headers.length).some(validText)
    ) {
      error = "La fila contiene más columnas que la cabecera.";
    } else if (!name) {
      error = "Falta el nombre del estudiante.";
    } else if (name.length > MAX_NAME_LENGTH) {
      error = `El nombre supera ${MAX_NAME_LENGTH} caracteres.`;
    } else if (!email) {
      error = "Falta el correo institucional.";
    } else if (email.length > MAX_EMAIL_LENGTH) {
      error = `El correo supera ${MAX_EMAIL_LENGTH} caracteres.`;
    } else if (roleForEmail(email) !== "student") {
      error = "El correo debe pertenecer a @alumnos.ubiobio.cl.";
    } else if (seenEmails.has(email)) {
      error = "El correo está repetido dentro del archivo.";
    }

    if (email) seenEmails.add(email);
    return { row: record.line, name, email, error };
  });
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function validText(value: string): boolean {
  return value.trim().length > 0;
}

// Implements: REQ-PERF-04
function detectDelimiter(source: string): "," | ";" {
  const pSemi = Papa.parse<string[]>(source, { delimiter: ";", preview: 1 });
  const pComma = Papa.parse<string[]>(source, { delimiter: ",", preview: 1 });

  const qErr =
    pSemi.errors.find((e) => e.type === "Quotes") || pComma.errors.find((e) => e.type === "Quotes");
  if (qErr) {
    const line =
      qErr.index !== undefined
        ? source.slice(0, qErr.index).split(/\r\n|\r|\n/).length
        : qErr.row !== undefined
          ? qErr.row + 1
          : 1;
    throw new EnrollmentImportError(
      "invalid_csv",
      `La fila ${line} tiene comillas mal formadas o texto fuera de lugar.`,
      422
    );
  }

  const semiCols = (pSemi.data[0]?.length ?? 0) - 1;
  const commaCols = (pComma.data[0]?.length ?? 0) - 1;
  if (semiCols <= 0 && commaCols <= 0) {
    throw new EnrollmentImportError(
      "invalid_csv",
      "La cabecera debe estar separada por coma o punto y coma.",
      422
    );
  }
  return semiCols > commaCols ? ";" : ",";
}
