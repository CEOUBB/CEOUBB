import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";

// Implements: REQ-CF-03
export type FileNamespace = {
  put(
    key: string,
    value: ReadableStream | ArrayBuffer,
    options: { metadata: FileMetadata }
  ): Promise<void>;
  getWithMetadata(
    key: string,
    type: "stream"
  ): Promise<{ value: ReadableStream | null; metadata: unknown }>;
  delete(key: string): Promise<void>;
};

declare global {
  interface CloudflareEnv {
    FILES?: FileNamespace;
  }
}

const fileMetadataSchema = z.object({
  contentType: z.string().min(1),
  size: z.number().int().nonnegative(),
  custom: z.record(z.string(), z.string()).optional(),
});

export type FileMetadata = z.infer<typeof fileMetadataSchema>;

export function fileNamespace(): FileNamespace | null {
  try {
    return getCloudflareContext().env.FILES ?? null;
  } catch {
    return null;
  }
}

export async function openStoredFile(files: FileNamespace, key: string) {
  const { value, metadata } = await files.getWithMetadata(key, "stream");
  return value ? { body: value, metadata: fileMetadataSchema.parse(metadata) } : null;
}
