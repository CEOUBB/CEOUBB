// Implements: REQ-SEC-14, REQ-SEC-17, REQ-SEC-22, REQ-SEC-23

export const PRIVATE_API_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
} as const;

const PAYLOAD_TOO_LARGE_ERROR = "El cuerpo de la solicitud es demasiado extenso.";
const INVALID_JSON_ERROR = "El cuerpo de la petición no es un JSON válido.";
const UNAUTHORIZED_ORIGIN_ERROR = "Origen no autorizado.";

export type BoundedTextResult =
  { ok: true; text: string } | { ok: false; status: 413; error: string };

export type BoundedJsonResult =
  { ok: true; value: unknown } | { ok: false; status: 400 | 413; error: string };

export function privateJson(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  for (const [key, value] of Object.entries(PRIVATE_API_HEADERS)) {
    headers.set(key, value);
  }
  return Response.json(data, { ...init, headers });
}

export function withPrivateHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(PRIVATE_API_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function rejectCrossOrigin(
  request: Request,
  options?: { requireOrigin?: boolean }
): Response | null {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") {
    return privateJson({ error: UNAUTHORIZED_ORIGIN_ERROR }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  if (origin === null) {
    if (options?.requireOrigin) {
      return privateJson({ error: UNAUTHORIZED_ORIGIN_ERROR }, { status: 403 });
    }
    return null;
  }

  const requestOrigin = new URL(request.url).origin;
  if (origin.trim() !== requestOrigin) {
    return privateJson({ error: UNAUTHORIZED_ORIGIN_ERROR }, { status: 403 });
  }

  return null;
}

export async function readBoundedText(
  request: Request,
  maxBytes: number
): Promise<BoundedTextResult> {
  const limit = Number.isFinite(maxBytes) && maxBytes >= 0 ? Math.floor(maxBytes) : 0;
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > limit) {
      return { ok: false, status: 413, error: PAYLOAD_TOO_LARGE_ERROR };
    }
  }

  if (!request.body) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > limit) {
      return { ok: false, status: 413, error: PAYLOAD_TOO_LARGE_ERROR };
    }
    return { ok: true, text };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > limit) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413, error: PAYLOAD_TOO_LARGE_ERROR };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder("utf-8").decode(combined) };
}

export async function readBoundedJson(
  request: Request,
  maxBytes: number
): Promise<BoundedJsonResult> {
  const body = await readBoundedText(request, maxBytes);
  if (!body.ok) return body;

  try {
    const value: unknown = JSON.parse(body.text);
    return { ok: true, value };
  } catch {
    return { ok: false, status: 400, error: INVALID_JSON_ERROR };
  }
}
