import { and, eq } from "drizzle-orm";
import { firebaseRestOrigins } from "../firebase-endpoints.ts";
import { getDb } from "../../db/index.ts";
import { interopResources } from "../../db/schema.ts";
import type { PublicUser } from "../auth.ts";
import { fail } from "../interop/errors.ts";
import { packageBuffer } from "../interop/zip.ts";
import { inspectLearningPackage, packageContentType } from "../interop/packages.ts";
import { resolveQaRuntime } from "../qa-runtime.ts";
import { FIREBASE_PROJECT_ID, googleAccessToken, STORAGE_SCOPE } from "./enrollment-projection.ts";
import {
  authorizeInteropSection,
  hasInteropSectionAuthorization,
  insertInteropResource,
  type InteropSectionAuthorization,
} from "./interop.ts";

// Implements: REQ-STG-01, REQ-STG-04
export function storageBucket(): string {
  const explicit =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  if (explicit) return explicit;
  const projectId =
    resolveQaRuntime()?.projectId ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    FIREBASE_PROJECT_ID;
  return `${projectId}.firebasestorage.app`;
}

const objectUrl = (path: string) =>
  firebaseRestOrigins().storage +
  "/storage/v1/b/" +
  encodeURIComponent(storageBucket()) +
  "/o/" +
  encodeURIComponent(path);

async function uploadObject(path: string, bytes: Uint8Array, contentType: string, token: string) {
  const url =
    firebaseRestOrigins().storage +
    "/upload/storage/v1/b/" +
    encodeURIComponent(storageBucket()) +
    "/o?uploadType=media&ifGenerationMatch=0&name=" +
    encodeURIComponent(path);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": contentType },
    body: packageBuffer(bytes),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) fail("No se pudo guardar el paquete en el almacenamiento privado.", 503);
}
async function deleteObject(path: string, token: string) {
  await fetch(objectUrl(path), {
    method: "DELETE",
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(15000),
  });
}
export async function readInteropObject(path: string) {
  const response = await fetch(objectUrl(path) + "?alt=media", {
    headers: { Authorization: "Bearer " + (await googleAccessToken(STORAGE_SCOPE)) },
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok || !response.body)
    fail("El archivo del recurso no está disponible.", response.status === 404 ? 404 : 503);
  return response;
}
export const UPLOAD_CONCURRENCY = 6;
export const MAX_WORKER_PACKAGE_ENTRIES = 400;

// Implements: REQ-INT-05 REQ-QMD-06
export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  const safeLimit = Number.isFinite(concurrency) ? Math.floor(concurrency) : 1;
  const limit = Math.max(1, Math.min(safeLimit, items.length));
  let nextIndex = 0;
  let failed = false;
  let failure: unknown = undefined;

  async function runWorker(): Promise<void> {
    while (!failed) {
      const current = nextIndex++;
      if (current >= items.length) return;
      try {
        await worker(items[current]);
      } catch (error) {
        if (!failed) {
          failed = true;
          failure = error;
        }
        return;
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  if (failed) throw failure;
}

export async function importLearningPackage(
  actor: PublicUser,
  sectionId: string,
  bytes: Uint8Array,
  authorization?: InteropSectionAuthorization
) {
  if (!hasInteropSectionAuthorization(authorization, actor, sectionId, true)) {
    await authorizeInteropSection(actor, sectionId, true);
  }
  const fingerprint = Buffer.from(
    await crypto.subtle.digest("SHA-256", packageBuffer(bytes))
  ).toString("hex");
  const [existing] = await getDb()
    .select({ id: interopResources.id })
    .from(interopResources)
    .where(
      and(eq(interopResources.sectionId, sectionId), eq(interopResources.fingerprint, fingerprint))
    )
    .limit(1);

  if (existing) return { id: existing.id, reused: true };
  const { archive, manifest } = await inspectLearningPackage(bytes);
  if (archive.entries.length > MAX_WORKER_PACKAGE_ENTRIES) {
    fail(
      `El paquete supera el máximo de ${MAX_WORKER_PACKAGE_ENTRIES} archivos soportados por importación directa.`,
      413
    );
  }
  const id = crypto.randomUUID();
  const prefix = "interop/" + sectionId + "/" + id + "/";
  const token = await googleAccessToken(STORAGE_SCOPE);
  const uploaded: string[] = [];
  let published = false;

  try {
    // Implements: REQ-INT-05 REQ-QMD-06
    const originalPath = prefix + "original.zip";
    uploaded.push(originalPath);
    await uploadObject(originalPath, bytes, "application/zip", token);
    await runWithConcurrency(archive.entries, UPLOAD_CONCURRENCY, async (entry) => {
      const content = await archive.read(entry.name);
      const entryPath = prefix + "files/" + entry.name;
      uploaded.push(entryPath);
      await uploadObject(entryPath, content, packageContentType(entry.name), token);
    });
    await authorizeInteropSection(actor, sectionId, true);
    const savedId = await insertInteropResource({
      id,
      sectionId,
      title: manifest.title,
      kind: manifest.kind,
      manifestJson: JSON.stringify(manifest),
      storagePrefix: prefix,
      fingerprint,
      createdBy: actor.id,
      createdAt: new Date().toISOString(),
    });
    published = savedId === id;
    return { id: savedId, reused: savedId !== id };
  } finally {
    if (!published && uploaded.length > 0) {
      // Implements: REQ-INT-05 REQ-QMD-06
      await runWithConcurrency(uploaded, UPLOAD_CONCURRENCY, async (path) => {
        await deleteObject(path, token).catch(() => undefined);
      });
    }
  }
}
