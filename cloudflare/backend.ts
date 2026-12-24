import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { authenticationIsActive } from "../firebase/functions/auth-access.js";
import functions from "../firebase/functions/index.js";
import { privateJson, readBoundedJson } from "../lib/api-http.ts";
import { FirestoreRestError, Timestamp, getFirestore } from "./firestore.ts";
import { handleFile } from "./files.ts";
import { HttpsError } from "./functions.ts";
import { verifyRequest, type RequestAuth } from "./id-token.ts";
import { DELIVERY_PATH, deliver, deliverySchema } from "./messaging.ts";
import { bindRuntime, runtimeBindings, type RuntimeBindings } from "./runtime.ts";

const FUNCTIONS_PREFIX = "/api/functions/";
const MAX_CALL_BYTES = 2 * 1024 * 1024;
const ANNOUNCEMENT_WINDOW_MS = 10 * 60 * 1000;
const callables = new Map<string, unknown>([
  ["publishQuiz", functions.publishQuiz],
  ["startQuizAttempt", functions.startQuizAttempt],
  ["submitQuizAttempt", functions.submitQuizAttempt],
  ["saveAuditedStudentScores", functions.saveAuditedStudentScores],
  ["saveAuditedGradeFeedback", functions.saveAuditedGradeFeedback],
  ["registerTeamSubmission", functions.registerTeamSubmission],
  ["saveAuditedGradebook", functions.saveAuditedGradebook],
]);
const callSchema = z.object({ data: z.unknown() });
const announcementSchema = z.object({
  courseId: z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/),
  postId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
});

async function invoke(handler: unknown, event: unknown): Promise<unknown> {
  if (typeof handler !== "function") throw new HttpsError("not-found", "La operación no existe.");
  return handler(event);
}

type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

function failure(cause: unknown) {
  if (!(cause instanceof HttpsError)) console.error("[backend] Error inesperado:", cause);
  const error =
    cause instanceof HttpsError
      ? cause
      : new HttpsError("internal", "No fue posible completar la operación.");
  return privateJson(
    { error: { status: error.status, message: error.message } },
    { status: error.httpStatus }
  );
}

async function readCall(request: Request) {
  if (request.method !== "POST") throw new HttpsError("invalid-argument", "Usa el método POST.");
  const body = await readBoundedJson(request, MAX_CALL_BYTES);

  if (!body.ok) throw new HttpsError("invalid-argument", body.error);
  return body.value;
}

// Implements: REQ-CF-04
async function announceCoursePost(auth: RequestAuth, data: unknown, ctx: ExecutionContext) {
  const input = announcementSchema.safeParse(data);

  if (!input.success) throw new HttpsError("invalid-argument", "El aviso indicado no es válido.");
  const { courseId, postId } = input.data;
  const db = getFirestore();
  const course = db.collection("courses").doc(courseId);
  const [post, revocation, profile] = await db.getAll(
    course.collection("posts").doc(postId),
    db.collection("authRevocations").doc(auth.uid),
    db.collection("users").doc(auth.uid)
  );

  if (!authenticationIsActive(auth, revocation.data() ?? null, profile.get("role"))) {
    throw new HttpsError("unauthenticated", "Vuelve a autenticarte con tu cuenta institucional.");
  }
  const createdAt = post.get("createdAt");

  if (
    post.get("authorId") !== auth.uid ||
    !(createdAt instanceof Timestamp) ||
    createdAt.toMillis() < Date.now() - ANNOUNCEMENT_WINDOW_MS
  ) {
    throw new HttpsError("permission-denied", "Sólo puedes notificar tus avisos recientes.");
  }

  try {
    await course.collection("announcements").doc(postId).create({ createdAt: Timestamp.now() });
  } catch (cause) {
    if (cause instanceof FirestoreRestError && cause.status === "ALREADY_EXISTS") {
      return { accepted: false };
    }
    throw cause;
  }
  ctx.waitUntil(
    invoke(functions.notifyStudentsOnCoursePost, {
      data: post,
      params: { courseId, postId },
    }).catch((cause: unknown) => console.error("[announceCoursePost]", cause))
  );
  return { accepted: true };
}

function isInternal(request: Request) {
  const secret = runtimeBindings().CRON_SECRET;

  if (!secret) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(
    digest(request.headers.get("authorization") ?? ""),
    digest(`Bearer ${secret}`)
  );
}

async function handleDelivery(request: Request) {
  if (!isInternal(request)) throw new HttpsError("unauthenticated", "Credencial inválida.");
  const input = deliverySchema.safeParse(await readCall(request));

  if (!input.success) throw new HttpsError("invalid-argument", "El envío no es válido.");
  return privateJson(await deliver(input.data.message, input.data.tokens));
}

// Implements: REQ-CF-01, REQ-CF-02
async function handleCallable(
  request: Request,
  name: string,
  auth: RequestAuth,
  ctx: ExecutionContext
) {
  const input = callSchema.safeParse(await readCall(request));

  if (!input.success) throw new HttpsError("invalid-argument", "La solicitud no es válida.");
  const { data } = input.data;
  const result =
    name === "announceCoursePost"
      ? await announceCoursePost(auth, data, ctx)
      : await invoke(callables.get(name), { data, auth });
  return privateJson({ result });
}

export function handleBackend(
  request: Request,
  env: RuntimeBindings,
  ctx: ExecutionContext
): Promise<Response> {
  bindRuntime(env);
  const response = respond(request, ctx);
  ctx.waitUntil(response);
  return response;
}

async function respond(request: Request, ctx: ExecutionContext): Promise<Response> {
  try {
    const { pathname } = new URL(request.url);

    if (pathname === DELIVERY_PATH) return await handleDelivery(request);
    const auth = await verifyRequest(request);

    if (!auth) throw new HttpsError("unauthenticated", "Vuelve a iniciar sesión.");

    if (!pathname.startsWith(FUNCTIONS_PREFIX)) return await handleFile(request, auth);
    return await handleCallable(request, pathname.slice(FUNCTIONS_PREFIX.length), auth, ctx);
  } catch (cause) {
    return failure(cause);
  }
}

export async function publishScheduledCourseContent(env: RuntimeBindings) {
  bindRuntime(env);
  await invoke(functions.publishScheduledCourseContent, {});
}
