import { z } from "zod";
import { AccessError } from "../access-errors.ts";
import { isNativeShell } from "../mobile-bridge";
import { openDocumentNatively } from "../native-files";
import { ADECCA_FAILURES, type AdeccaFailure, type AdeccaFile } from "./live-contract.ts";

const failureSchema = z.object({
  error: z.string(),
  code: z.enum(ADECCA_FAILURES).optional(),
});

export class AdeccaRequestError extends AccessError {
  override name = "AdeccaRequestError";
  readonly code?: AdeccaFailure;

  constructor(message: string, code?: AdeccaFailure) {
    super(message);
    this.code = code;
  }
}

async function requireOk(response: Response): Promise<Response> {
  if (response.ok) return response;
  const raw = await response.clone().text();
  const failure = failureSchema.safeParse(await response.json().catch(() => null));

  if (failure.success) throw new AdeccaRequestError(failure.data.error, failure.data.code);
  throw new Error(`Respuesta inesperada (${response.status}): ${raw.slice(0, 300)}`);
}

// Implements: REQ-ADECCA-24, REQ-ADECCA-30
export async function requestAdecca<T>(
  path: string,
  schema: z.ZodType<T>,
  method: "GET" | "POST" | "DELETE" = "GET",
  body?: unknown
): Promise<T> {
  const response = await requireOk(
    await fetch(path, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
  return schema.parse(await response.json());
}

// Implements: REQ-ADECCA-29
export async function downloadAdecca(file: Pick<AdeccaFile, "id" | "name">): Promise<void> {
  const response = await requireOk(await fetch(`/api/adecca/files/${file.id}`));
  const url = URL.createObjectURL(await response.blob());

  try {
    if (await openDocumentNatively(url, file.name)) return;

    if (isNativeShell())
      throw new AdeccaRequestError("No pudimos abrir el archivo en este dispositivo.");
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
