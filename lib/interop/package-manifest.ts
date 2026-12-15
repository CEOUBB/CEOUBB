import { z } from "zod";

export const packageManifestSchema = z.object({
  kind: z.enum(["scorm12", "scorm2004", "xapi"]),
  title: z.string().min(1).max(160),
  launchPath: z.string().max(240),
  activityId: z.string().max(1000),
  files: z
    .array(
      z.object({
        name: z.string().max(240),
        size: z
          .number()
          .int()
          .min(0)
          .max(10 * 1024 * 1024),
      })
    )
    .max(1000),
});

export type PackageManifest = z.infer<typeof packageManifestSchema>;
