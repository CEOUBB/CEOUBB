import { z } from "zod";
import { FILE_METADATA_HEADER, MAX_FILE_BYTES } from "../file-limits.ts";
import { qaClientRuntime } from "../qa-runtime.ts";
import { cloudStorage, idToken } from "./sdk.ts";

// Implements: REQ-CF-03
type UploadOptions = {
  contentType: string;
  customMetadata?: Record<string, string>;
  onProgress?: (current: number, total: number) => void;
  signal?: AbortSignal;
};

const metadataSchema = z.object({
  size: z.number(),
  custom: z.record(z.string(), z.string()),
});

function fileUrl(path: string) {
  return `/api/files/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function failureMessage(payload: string, status: number) {
  try {
    const { error } = JSON.parse(payload) as { error?: { message?: unknown } };

    if (typeof error?.message === "string") return error.message;
  } catch {
    return `El almacenamiento respondió HTTP ${status}.`;
  }
  return `El almacenamiento respondió HTTP ${status}.`;
}

async function request(method: "GET" | "HEAD" | "DELETE", path: string) {
  const response = await fetch(fileUrl(path), {
    method,
    headers: { Authorization: `Bearer ${await idToken()}` },
    cache: "no-store",
  });

  if (response.status === 404 && method !== "GET") return null;

  if (!response.ok) throw new Error(failureMessage(await response.text(), response.status));
  return response;
}

async function uploadToEmulator(
  path: string,
  body: Blob | Uint8Array<ArrayBuffer>,
  { contentType, customMetadata, onProgress, signal }: UploadOptions
) {
  const { sdk, storage } = await cloudStorage();
  const task = sdk.uploadBytesResumable(sdk.ref(storage, path), body, {
    contentType,
    customMetadata,
  });
  const cancel = () => task.cancel();
  signal?.addEventListener("abort", cancel, { once: true });

  try {
    await new Promise<void>((resolve, reject) =>
      task.on(
        "state_changed",
        ({ bytesTransferred, totalBytes }) => onProgress?.(bytesTransferred, totalBytes),
        reject,
        resolve
      )
    );
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

export async function uploadFile(
  path: string,
  body: Blob | Uint8Array<ArrayBuffer>,
  options: UploadOptions
): Promise<void> {
  const size = body instanceof Blob ? body.size : body.byteLength;

  if (size <= 0 || size > MAX_FILE_BYTES) {
    throw new Error("El archivo debe pesar entre 1 byte y 25 MB.");
  }

  if (qaClientRuntime()) return uploadToEmulator(path, body, options);
  const { contentType, customMetadata, onProgress, signal } = options;
  const token = await idToken();
  signal?.throwIfAborted();
  const upload = new XMLHttpRequest();
  const cancel = () => upload.abort();
  signal?.addEventListener("abort", cancel, { once: true });

  try {
    await new Promise<void>((resolve, reject) => {
      upload.open("PUT", fileUrl(path));
      upload.setRequestHeader("Authorization", `Bearer ${token}`);
      upload.setRequestHeader("Content-Type", contentType);

      if (customMetadata) {
        upload.setRequestHeader(
          FILE_METADATA_HEADER,
          encodeURIComponent(JSON.stringify(customMetadata))
        );
      }
      upload.upload.onprogress = ({ loaded, total }) => onProgress?.(loaded, total);
      upload.onload = () =>
        upload.status === 204
          ? resolve()
          : reject(new Error(failureMessage(upload.responseText, upload.status)));
      upload.onerror = () => reject(new Error("Se perdió la conexión al subir el archivo."));
      upload.onabort = () => reject(new DOMException("Subida cancelada.", "AbortError"));
      upload.send(body);
    });
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

export async function fileMetadata(path: string) {
  if (qaClientRuntime()) {
    const { sdk, storage } = await cloudStorage();

    try {
      const { size, customMetadata = {} } = await sdk.getMetadata(sdk.ref(storage, path));
      return { size, customMetadata };
    } catch (cause) {
      if (isMissing(cause)) return null;
      throw cause;
    }
  }
  const response = await request("HEAD", path);

  if (!response) return null;
  const { size, custom } = metadataSchema.parse(
    JSON.parse(decodeURIComponent(response.headers.get(FILE_METADATA_HEADER) ?? "null"))
  );
  return { size, customMetadata: custom };
}

function isMissing(cause: unknown) {
  return (
    cause !== null &&
    typeof cause === "object" &&
    "code" in cause &&
    cause.code === "storage/object-not-found"
  );
}

export async function downloadFile(path: string): Promise<Blob> {
  if (qaClientRuntime()) {
    const { sdk, storage } = await cloudStorage();
    return sdk.getBlob(sdk.ref(storage, path), MAX_FILE_BYTES);
  }
  const response = await request("GET", path);

  if (!response) throw new Error("El archivo no existe.");
  return response.blob();
}

export async function deleteFile(path: string): Promise<void> {
  if (!qaClientRuntime()) {
    await request("DELETE", path);
    return;
  }
  const { sdk, storage } = await cloudStorage();

  try {
    await sdk.deleteObject(sdk.ref(storage, path));
  } catch (cause) {
    if (!isMissing(cause)) throw cause;
  }
}
