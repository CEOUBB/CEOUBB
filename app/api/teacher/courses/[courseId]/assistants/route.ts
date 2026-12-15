import { privateJson, readBoundedJson, rejectCrossOrigin } from "../../../../../../lib/api-http.ts";
import { getSessionUser } from "../../../../../../lib/auth.ts";
import { isSectionId } from "../../../../../../lib/section-roles.ts";
import {
  CourseManagementError,
  assignCourseAssistant,
  listCourseAssistants,
  removeCourseAssistant,
} from "../../../../../../lib/services/teacher-course-management.ts";

type CourseContext = { params: Promise<{ courseId: string }> };
type TeacherActor = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
type TeacherSessionResult = { actor: TeacherActor } | { response: Response };

const MAX_ASSISTANT_PAYLOAD_BYTES = 16_384;

function routeError(cause: unknown) {
  if (cause instanceof CourseManagementError) {
    return privateJson({ error: cause.message, code: cause.code }, { status: cause.status });
  }
  return privateJson({ error: "No fue posible actualizar las ayudantías." }, { status: 500 });
}

async function teacher(request: Request): Promise<TeacherSessionResult> {
  const actor = await getSessionUser(request);
  if (!actor) return { response: privateJson({ error: "Sesión no válida." }, { status: 401 }) };
  if (actor.role !== "teacher" && actor.role !== "owner") {
    return {
      response: privateJson({ error: "Este espacio está reservado a docentes." }, { status: 403 }),
    };
  }
  return { actor };
}

// Implements: REQ-SEC-17
export async function GET(request: Request, context: CourseContext) {
  const session = await teacher(request);
  if ("response" in session) return session.response;
  const { courseId } = await context.params;
  if (!courseId || courseId.length > 100 || !isSectionId(courseId)) {
    return privateJson({ error: "El ramo no es válido." }, { status: 400 });
  }
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit") ?? 50);
  const limit = Number.isInteger(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 50;
  try {
    const result = await listCourseAssistants(session.actor, courseId, {
      limit,
      cursor: url.searchParams.get("cursor"),
    });
    return privateJson({ assistants: result.items, nextCursor: result.nextCursor });
  } catch (cause) {
    return routeError(cause);
  }
}

// Implements: REQ-SEC-17
export async function POST(request: Request, context: CourseContext) {
  const originError = rejectCrossOrigin(request);
  if (originError) return originError;

  const session = await teacher(request);
  if ("response" in session) return session.response;
  const { courseId } = await context.params;
  if (!courseId || courseId.length > 100 || !isSectionId(courseId)) {
    return privateJson({ error: "El ramo no es válido." }, { status: 400 });
  }
  const parsedBody = await readBoundedJson(request, MAX_ASSISTANT_PAYLOAD_BYTES);
  if (!parsedBody.ok) {
    return privateJson(
      {
        error:
          parsedBody.status === 413 ? parsedBody.error : "El correo de la ayudante no es válido.",
      },
      { status: parsedBody.status }
    );
  }
  try {
    const assistant = await assignCourseAssistant(session.actor, courseId, parsedBody.value);
    return privateJson({ assistant }, { status: 201 });
  } catch (cause) {
    return routeError(cause);
  }
}

// Implements: REQ-SEC-17
export async function DELETE(request: Request, context: CourseContext) {
  const originError = rejectCrossOrigin(request);
  if (originError) return originError;

  const session = await teacher(request);
  if ("response" in session) return session.response;
  const { courseId } = await context.params;
  if (!courseId || courseId.length > 100 || !isSectionId(courseId)) {
    return privateJson({ error: "El ramo no es válido." }, { status: 400 });
  }
  const parsedBody = await readBoundedJson(request, MAX_ASSISTANT_PAYLOAD_BYTES);
  if (!parsedBody.ok) {
    return privateJson(
      { error: parsedBody.status === 413 ? parsedBody.error : "La ayudantía no es válida." },
      { status: parsedBody.status }
    );
  }
  const payload = parsedBody.value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return privateJson({ error: "La ayudantía no es válida." }, { status: 400 });
  }
  const userId = "userId" in payload ? payload.userId : undefined;
  if (typeof userId !== "string") {
    return privateJson({ error: "La ayudantía no es válida." }, { status: 400 });
  }
  try {
    await removeCourseAssistant(session.actor, courseId, userId);
    return privateJson({ removed: true });
  } catch (cause) {
    return routeError(cause);
  }
}
