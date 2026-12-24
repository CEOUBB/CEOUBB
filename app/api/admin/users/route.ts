import { asc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../db";
import { users } from "../../../../db/schema";
import { getSessionUser } from "../../../../lib/auth";
import { projectUserRoleToFirestore } from "../../../../lib/services/enrollment-projection";

/*
  Implements: REQ-SUP-01
  Los parámetros de consulta se declaran en un esquema en lugar de interpretarse
  con sentencias sueltas. Los límites son los mismos de siempre: la página cae a
  1 ante cualquier valor no entero o menor que 1, el tamaño se recorta al rango
  1..100 y cae a 50 ante un valor no entero, y la búsqueda se recorta a 100
  caracteres. Se conserva `parseInt` en vez de una coerción estricta porque
  acepta prefijos numéricos, que es como la ruta se ha comportado desde siempre.
*/
const consultaUsuariosSchema = z.object({
  page: z
    .string()
    .nullable()
    .transform((valor) => parseInt(valor ?? "1", 10))
    .transform((numero) => (Number.isInteger(numero) && numero >= 1 ? numero : 1)),
  limit: z
    .string()
    .nullable()
    .transform((valor) => parseInt(valor ?? "50", 10))
    .transform((numero) => (Number.isInteger(numero) ? Math.max(1, Math.min(100, numero)) : 50)),
  q: z
    .string()
    .nullable()
    .transform((valor) => (valor ?? "").trim().slice(0, 100)),
});

const actualizarUsuarioSchema = z.object({
  userId: z.string().trim().min(1, "Datos inválidos.").max(255, "Datos inválidos."),
  role: z.enum(["teacher", "student"]),
});

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

// Implements: REQ-PERF-03, REQ-PERF-04, REQ-SEC-06, REQ-API-02
export async function GET(request: Request) {
  const actor = await getSessionUser(request);
  if (!actor) return Response.json({ error: "Sesión no válida." }, { status: 401 });
  if (actor.role !== "owner")
    return Response.json({ error: "Acceso restringido." }, { status: 403 });

  const url = new URL(request.url);
  const { page, limit, q } = consultaUsuariosSchema.parse({
    page: url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
    q: url.searchParams.get("q"),
  });
  const offset = (page - 1) * limit;

  const sanitizedQ = q.replace(/[%_\\]/g, "\\$&").toLowerCase();
  const searchPattern = `%${sanitizedQ}%`;
  const whereClause = sanitizedQ
    ? or(
        sql`lower(${users.name}) LIKE ${searchPattern} ESCAPE '\\'`,
        sql`lower(${users.email}) LIKE ${searchPattern} ESCAPE '\\'`
      )
    : undefined;

  try {
    const db = getDb();

    const [countResult, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)` })
        .from(users)
        .where(whereClause)
        .limit(1),
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(whereClause)
        .orderBy(asc(users.email))
        .limit(limit)
        .offset(offset),
    ]);

    const total = Number(countResult[0]?.count ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return Response.json(
      {
        users: rows,
        total,
        page,
        totalPages,
      },
      {
        headers: privateHeaders,
      }
    );
  } catch {
    return Response.json({ error: "Error al consultar usuarios." }, { status: 500 });
  }
}

// Implements: REQ-SEC-01, REQ-API-01, REQ-API-02, REQ-SEC-10, REQ-SEC-15
export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Origen no autorizado." }, { status: 403 });
  }

  const actor = await getSessionUser(request);
  if (!actor) return Response.json({ error: "Sesión no válida." }, { status: 401 });
  if (actor.role !== "owner")
    return Response.json({ error: "Acceso restringido." }, { status: 403 });

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 16384) {
    return Response.json(
      { error: "El cuerpo de la solicitud es demasiado extenso." },
      { status: 413 }
    );
  }

  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 16384) {
      return Response.json(
        { error: "El cuerpo de la solicitud es demasiado extenso." },
        { status: 413 }
      );
    }

    let payload: { userId?: unknown; role?: unknown } | null = null;
    try {
      payload = JSON.parse(rawBody) as { userId?: unknown; role?: unknown };
    } catch {
      return Response.json({ error: "Datos inválidos." }, { status: 400 });
    }

    if (!payload || typeof payload !== "object" || typeof payload.userId !== "string") {
      return Response.json({ error: "Datos inválidos." }, { status: 400 });
    }

    const parsed = actualizarUsuarioSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "Datos inválidos." }, { status: 400 });
    }

    const { userId, role } = parsed.data;

    if (userId === actor.id)
      return Response.json(
        { error: "La cuenta propietaria no puede degradarse." },
        { status: 400 }
      );
    /*
      La protección ya no mira el correo: mira el rango administrativo guardado en
      Turso. Ninguna cuenta personal está codificada en el servidor.
    */
    const db = getDb();
    const target = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!target[0]) return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
    if (target[0]?.role === "owner")
      return Response.json(
        { error: "Las cuentas propietarias no pueden cambiar de rango." },
        { status: 400 }
      );

    const previousRole = target[0].role;
    if (previousRole === role) {
      return Response.json({ ok: true });
    }

    // 1. Mutar Turso (Sistema de Registro)
    await db.update(users).set({ role }).where(eq(users.id, userId));

    // 2. Proyectar a Firestore con compensación transaccional
    try {
      // Implements: REQ-SEC-10
      await projectUserRoleToFirestore(userId, role);
    } catch (projectionError) {
      console.error(
        `[PATCH /api/admin/users] Falló proyección a Firestore para ${userId}. Reversando Turso a ${previousRole}:`,
        projectionError
      );
      // Transacción compensatoria: restaurar el estado original en Turso
      await db.update(users).set({ role: previousRole }).where(eq(users.id, userId));
      return Response.json(
        {
          error: "No fue posible sincronizar el rol con Firestore. Los cambios fueron revertidos.",
        },
        { status: 502 }
      );
    }

    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Error al actualizar usuario." }, { status: 500 });
  }
}
