export type MoodleImportErrorCode =
  "INVALID_ARCHIVE" | "ARCHIVE_LIMIT" | "UNSUPPORTED_CONTENT" | "INVALID_XML";

export class MoodleImportError extends Error {
  readonly code: MoodleImportErrorCode;

  constructor(message: string, code: MoodleImportErrorCode) {
    super(message);
    this.name = "MoodleImportError";
    this.code = code;
  }
}
