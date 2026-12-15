export const RICH_TEXT_MAX_LENGTH = 40_000;

export function safeLinkDestination(value: string): string | null {
  const candidate = value.trim();

  if (!candidate) return null;

  for (let index = 0; index < candidate.length; index += 1) {
    const code = candidate.charCodeAt(index);

    if (code <= 31 || code === 127) return null;
  }

  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:"
      ? candidate
      : null;
  } catch {
    return null;
  }
}

export function normalizeRichTextBody(value: string) {
  const body = value.trim();

  if (body.length > RICH_TEXT_MAX_LENGTH) {
    throw new Error(
      `La publicación no puede superar ${RICH_TEXT_MAX_LENGTH.toLocaleString("es-CL")} caracteres.`
    );
  }

  return body;
}
