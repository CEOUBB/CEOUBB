// Implements: REQ-DOC-01
export function isTeacherPreviewEnabled(
  environment = process.env.CEOUBB_ENVIRONMENT ||
    process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT ||
    process.env.VERCEL_ENV,
  nodeEnv = process.env.NODE_ENV
) {
  const normalized = environment?.trim().toLowerCase();
  if (normalized === "production") {
    return false;
  }
  if (nodeEnv === "production") {
    return normalized === "preview" || normalized === "staging";
  }
  return true;
}
