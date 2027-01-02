import { z } from "zod";

export const ADECCA_CONSENT_VERSION = "2027-01-01";
export const ADECCA_RESOURCE_ICON = "recursos";

export const adeccaCredentialsSchema = z.object({
  identifier: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(200),
  consentVersion: z.literal(ADECCA_CONSENT_VERSION),
  turnstileToken: z.string().max(4096).optional(),
});

export const ADECCA_FAILURES = [
  "credentials",
  "expired",
  "unavailable",
  "unexpected",
  "email-missing",
  "email-mismatch",
  "email-not-student",
  "email-not-eligible",
  "account-not-allowed",
  "account-unverified",
  "already-linked",
  "different-account",
  "rate-limited",
  "not-connected",
  "not-found",
  "not-available",
  "too-large",
  "verification",
  "disabled",
] as const;

export type AdeccaFailure = (typeof ADECCA_FAILURES)[number];

export type AdeccaNode = {
  id: string;
  name: string;
  type: "folder" | "item";
  icon: string;
  children: AdeccaNode[];
};

export const adeccaNodeSchema: z.ZodType<AdeccaNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    name: z.string(),
    type: z.enum(["folder", "item"]),
    icon: z.string(),
    children: z.array(adeccaNodeSchema),
  })
);

export const adeccaFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.string(),
  date: z.string(),
  description: z.string(),
});

export const adeccaCourseSchema = z.object({
  id: z.string(),
  name: z.string(),
  coordinator: z.string(),
  period: z.string(),
  campus: z.string(),
  current: z.boolean(),
});

export const adeccaCourseContentSchema = z.object({
  course: adeccaCourseSchema,
  tree: z.array(adeccaNodeSchema).nullable(),
  syncedAt: z.string().nullable(),
  files: z.record(z.string(), z.array(adeccaFileSchema)),
});

export const adeccaSignInSchema = z.object({ customToken: z.string().min(1) });

export const adeccaConnectionSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("unavailable") }),
  z.object({ state: z.literal("disconnected"), eligible: z.boolean() }),
  z.object({
    state: z.enum(["connected", "expired"]),
    consented: z.boolean(),
    sessionExpiresAt: z.string().nullable(),
    syncedAt: z.string().nullable(),
    courses: z.array(adeccaCourseSchema),
  }),
]);

export type AdeccaFile = z.infer<typeof adeccaFileSchema>;
export type AdeccaCourse = z.infer<typeof adeccaCourseSchema>;
export type AdeccaCourseContent = z.infer<typeof adeccaCourseContentSchema>;
export type AdeccaConnection = z.infer<typeof adeccaConnectionSchema>;
