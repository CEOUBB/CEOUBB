import { z } from "zod";
import { authenticationIsActive } from "../firebase/functions/auth-access.js";
import { roleForEmail } from "../lib/access-policy.ts";
import { withPrivateHeaders } from "../lib/api-http.ts";
import { FILE_METADATA_HEADER, MAX_FILE_BYTES } from "../lib/file-limits.ts";
import { openStoredFile } from "../lib/services/file-store.ts";
import { getFirestore, type DocumentSnapshot } from "./firestore.ts";
import { HttpsError } from "./functions.ts";
import type { RequestAuth } from "./id-token.ts";
import { fileBinding } from "./runtime.ts";

const FILES_PREFIX = "/api/files/";
const MAX_KEY_BYTES = 512;
const COURSE_ID = /^[a-z0-9][a-z0-9-]{1,60}$/;
const CONTENT_TYPE =
  /^(application\/pdf|application\/zip|application\/x-zip-compressed|application\/vnd\.openxmlformats-officedocument\.[a-z0-9.-]+|application\/msword|application\/vnd\.ms-excel|application\/vnd\.ms-powerpoint|image\/(png|jpeg|webp)|text\/plain|text\/csv)$/;
const customMetadataSchema = z
  .record(z.string().max(40), z.string().max(128))
  .refine((value) => Object.keys(value).length <= 4);

type FileTarget = { key: string; courseId: string; ownerUid: string; evalId: string | null };
export type FileAction = "read" | "write" | "delete";

export function parseFileTarget(pathname: string): FileTarget | null {
  let segments: string[];

  try {
    segments = pathname.slice(FILES_PREFIX.length).split("/").map(decodeURIComponent);
  } catch {
    return null;
  }
  const key = segments.join("/");

  if (
    segments.some((segment) => !segment || /^\.{1,2}$|[/\\\p{Cc}]/u.test(segment)) ||
    new TextEncoder().encode(key).byteLength > MAX_KEY_BYTES ||
    segments[0] !== "courses" ||
    !COURSE_ID.test(segments[1] ?? "")
  ) {
    return null;
  }

  if (segments.length === 4 && segments[2] !== "submissions") {
    return { key, courseId: segments[1], ownerUid: segments[2], evalId: null };
  }

  if (segments.length === 6 && segments[2] === "submissions") {
    return { key, courseId: segments[1], ownerUid: segments[4], evalId: segments[3] };
  }
  return null;
}

async function sectionIsOpen(section: DocumentSnapshot) {
  const periodId = section.get("periodoId");

  if (typeof periodId !== "string" || !periodId) return false;
  const period = await getFirestore().collection("academicPeriods").doc(periodId).get();
  return period.get("status") === "abierto";
}

// Implements: REQ-CF-03, REQ-SEC-02
export async function fileAccessAllowed(
  auth: RequestAuth,
  target: FileTarget,
  action: FileAction
): Promise<boolean> {
  const db = getFirestore();
  const { courseId, evalId, key, ownerUid } = target;
  const receiptUid = action === "read" ? auth.uid : ownerUid;
  const [profile, revocation, enrollment, section, receipt] = await db.getAll(
    db.collection("users").doc(auth.uid),
    db.collection("authRevocations").doc(auth.uid),
    db.collection("enrollments").doc(auth.uid).collection("sections").doc(courseId),
    db.collection("academicSections").doc(courseId),
    ...(evalId
      ? [
          db
            .collection("courses")
            .doc(courseId)
            .collection("submissions")
            .doc(`${evalId}_${receiptUid}`),
        ]
      : [])
  );
  const role = profile.get("role");

  if (!authenticationIsActive(auth, revocation.data() ?? null, role)) return false;
  const emailRole = roleForEmail(auth.token.email ?? "");
  const owner = role === "owner";
  const teacher = emailRole === "teacher" && role === "teacher";
  const student = emailRole === "student" && role === "student";
  const member = owner || teacher || student;
  const enrolled = enrollment.exists;
  const sectionRole = String(enrollment.get("role") ?? "");
  const teaches = owner || (teacher && ["teacher", "coordinator"].includes(sectionRole));
  const manages = teaches || ((teacher || student) && sectionRole === "assistant");
  const own = auth.uid === ownerUid;
  const cited = receipt?.exists === true && receipt.get("storagePath") === key;

  if (action === "read") {
    if (owner) return true;

    if (!evalId) return member && enrolled;
    return (
      teaches ||
      (own && enrolled) ||
      (member && enrolled && cited && receipt.get("submittedBy") === ownerUid)
    );
  }
  const permitted = evalId
    ? action === "write"
      ? member && enrolled && own && !cited
      : owner || (own && enrolled && !cited)
    : manages && (action === "delete" || own);
  return permitted && (await sectionIsOpen(section));
}

function customMetadata(request: Request) {
  const header = request.headers.get(FILE_METADATA_HEADER);

  if (!header) return undefined;

  try {
    return customMetadataSchema.parse(JSON.parse(decodeURIComponent(header)));
  } catch {
    throw new HttpsError("invalid-argument", "Los metadatos del archivo no son válidos.");
  }
}

async function assertUnusedSubmission(auth: RequestAuth, target: FileTarget) {
  const previous = await openStoredFile(fileBinding(), target.key);
  await previous?.body.cancel();

  if (previous || !(await fileAccessAllowed(auth, target, "write"))) {
    throw new HttpsError("permission-denied", "Una entrega guardada no se puede reemplazar.");
  }
}

async function store(request: Request, auth: RequestAuth, target: FileTarget) {
  const size = Number(request.headers.get("content-length"));
  const contentType = request.headers.get("content-type") ?? "";

  if (!Number.isInteger(size) || size <= 0 || size > MAX_FILE_BYTES || !request.body) {
    throw new HttpsError("invalid-argument", "El archivo debe pesar entre 1 byte y 25 MB.");
  }

  if (!CONTENT_TYPE.test(contentType)) {
    throw new HttpsError("invalid-argument", "Ese tipo de archivo no está permitido.");
  }
  const custom = customMetadata(request);

  const body = target.evalId ? await request.arrayBuffer() : request.body;

  if (target.evalId) await assertUnusedSubmission(auth, target);
  await fileBinding().put(target.key, body, {
    metadata: { contentType, size, ...(custom ? { custom } : {}) },
  });
  return new Response(null, { status: 204 });
}

async function open(request: Request, target: FileTarget) {
  const file = await openStoredFile(fileBinding(), target.key);

  if (!file) throw new HttpsError("not-found", "El archivo no existe.");
  const { contentType, custom = {}, size } = file.metadata;

  if (request.method === "HEAD") await file.body.cancel();
  return new Response(request.method === "HEAD" ? null : file.body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "attachment",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      [FILE_METADATA_HEADER]: encodeURIComponent(JSON.stringify({ size, custom })),
    },
  });
}

const ACTIONS: Record<string, FileAction> = {
  GET: "read",
  HEAD: "read",
  PUT: "write",
  DELETE: "delete",
};

// Implements: REQ-CF-03
export async function handleFile(request: Request, auth: RequestAuth) {
  const action = ACTIONS[request.method];
  const target = parseFileTarget(new URL(request.url).pathname);

  if (!action || !target) throw new HttpsError("not-found", "La ruta del archivo no es válida.");

  if (!(await fileAccessAllowed(auth, target, action))) {
    throw new HttpsError("permission-denied", "No tienes acceso a este archivo.");
  }

  if (action === "write") return withPrivateHeaders(await store(request, auth, target));

  if (action === "read") return withPrivateHeaders(await open(request, target));
  await fileBinding().delete(target.key);
  return withPrivateHeaders(new Response(null, { status: 204 }));
}
