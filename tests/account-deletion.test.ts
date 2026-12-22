import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";

const temporaryDirectory = mkdtempSync(join(tmpdir(), "ceoubb-account-deletion-"));
process.env.TURSO_DATABASE_URL = `file:${join(temporaryDirectory, "deletion.db").replaceAll("\\", "/")}`;
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "account-deletion@example.test";
process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();

const { getDb } = await import("../db/index.ts");
const { asignaturas, departamentos, facultades, matriculas, periodos, secciones, sessions, users } =
  await import("../db/schema.ts");
const { SESSION_COOKIE } = await import("../lib/auth.ts");
const { DELETE } = await import("../app/api/auth/me/route.ts");

const NOW = "2026-12-22T12:00:00.000Z";
const UID = "student-del";
const DOCUMENTS = "/databases/(default)/documents/";

function source(relative: string): string {
  return readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");
}

function prose(relative: string): string {
  return source(relative).replace(/\s+/g, " ");
}

async function openAccount(id: string, email: string, role: "student" | "teacher") {
  const token = `session-${id}`;
  const db = getDb();
  await db.insert(users).values({ id, email, name: "Cuenta de prueba", role, createdAt: NOW });
  await db.insert(sessions).values({
    tokenHash: createHash("sha256").update(token).digest("hex"),
    userId: id,
    createdAt: NOW,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });
  return () =>
    DELETE(
      new Request("https://ceoubb.com/api/auth/me", {
        method: "DELETE",
        headers: { Origin: "https://ceoubb.com", Cookie: `${SESSION_COOKIE}=${token}` },
      })
    );
}

function firebaseDouble(collections: Record<string, string[]>, failing?: string) {
  const deleted: string[] = [];
  const identities: string[] = [];
  const handler = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === "https://oauth2.googleapis.com")
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    if (url.pathname.endsWith(":commit")) {
      const { writes } = JSON.parse(String(init?.body)) as { writes: { delete?: string }[] };
      for (const write of writes)
        if (write.delete) deleted.push(write.delete.split(DOCUMENTS)[1] ?? write.delete);
      return Response.json({});
    }
    if (url.pathname.endsWith("accounts:delete")) {
      identities.push(JSON.parse(String(init?.body)).localId);
      return Response.json({});
    }
    if (url.pathname.endsWith("accounts:update")) return Response.json({});
    const path = decodeURIComponent(url.pathname).split(DOCUMENTS)[1] ?? "";
    if (failing && path === failing) return new Response(null, { status: 503 });
    const root = decodeURIComponent(url.pathname).replace(/^\/v1\//, "");
    const ids = collections[path] ?? [];
    const start = Number(url.searchParams.get("pageToken") ?? "0");
    return Response.json({
      documents: ids.slice(start, start + 1).map((id) => ({ name: `${root}/${id}` })),
      ...(start + 1 < ids.length ? { nextPageToken: String(start + 1) } : {}),
    });
  };
  return { deleted, identities, handler };
}

before(async () => {
  const db = getDb();
  await db.run(sql`PRAGMA foreign_keys = ON;`);
  await migrate(db, { migrationsFolder: resolve("drizzle") });
  await db.insert(facultades).values({ id: "fac", nombre: "Facultad", sede: "Concepcion" });
  await db.insert(departamentos).values({ id: "dep", facultadId: "fac", nombre: "Departamento" });
  await db
    .insert(asignaturas)
    .values({ id: "asi", departamentoId: "dep", codigo: "000001", nombre: "Asignatura" });
  await db.insert(periodos).values({
    id: "per",
    nombre: "2026-2",
    fechaInicio: "2026-08-01",
    fechaFin: "2026-12-31",
  });
});

after(() => {
  getDb().$client.close();
  if (process.platform !== "win32") rmSync(temporaryDirectory, { recursive: true });
});

async function openSection(id: string, numeroSeccion: number, docenteId: string) {
  await getDb().insert(secciones).values({
    id,
    asignaturaId: "asi",
    periodoId: "per",
    numeroSeccion,
    docenteId,
    createdAt: NOW,
  });
}

test("REQ-DATA-01: eliminar la cuenta borra los datos personales de cada sección y conserva los académicos", async (t) => {
  const db = getDb();
  await openAccount("firebase:teacher-a", "docente.a@ubiobio.cl", "teacher");
  await openSection("sec-1", 1, "firebase:teacher-a");
  await openSection("sec-2", 2, "firebase:teacher-a");
  const requestDeletion = await openAccount(
    `firebase:${UID}`,
    "borrar.cuenta@alumnos.ubiobio.cl",
    "student"
  );
  await db.insert(matriculas).values([
    {
      id: "m-1",
      seccionId: "sec-1",
      usuarioId: `firebase:${UID}`,
      rolSeccion: "student",
      estado: "activa",
      createdAt: NOW,
    },
    {
      id: "m-2",
      seccionId: "sec-2",
      usuarioId: `firebase:${UID}`,
      rolSeccion: "student",
      estado: "retirada",
      createdAt: NOW,
    },
  ]);
  const firebase = firebaseDouble({
    [`courses/sec-1/messageThreads/${UID}/messages`]: ["msg-1", "msg-2"],
    "courses/sec-1/quizzes": ["quiz-1", "quiz-2"],
    [`courses/sec-1/submissions`]: [`eval-1_${UID}`],
  });
  t.mock.method(globalThis, "fetch", firebase.handler);

  const response = await requestDeletion();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie") ?? "", /Max-Age=0/);
  for (const path of [
    `courses/sec-1/messageThreads/${UID}/messages/msg-1`,
    `courses/sec-1/messageThreads/${UID}/messages/msg-2`,
    `courses/sec-1/quizzes/quiz-1/drafts/${UID}`,
    `courses/sec-1/quizzes/quiz-2/drafts/${UID}`,
    `courses/sec-1/messageThreads/${UID}`,
    `courses/sec-1/progress/${UID}`,
    `courses/sec-2/messageThreads/${UID}`,
    `courses/sec-2/progress/${UID}`,
    `users/${UID}`,
  ])
    assert.ok(firebase.deleted.includes(path), `no se borró ${path}`);
  assert.equal(
    firebase.deleted.some((path) =>
      /\/(submissions|grades|gradeAudit|results|posts)\/|authRevocations/.test(path)
    ),
    false
  );
  assert.deepEqual(firebase.identities, [UID]);
  assert.equal(
    (
      await db
        .select()
        .from(users)
        .where(eq(users.id, `firebase:${UID}`))
        .limit(1)
    ).length,
    0
  );
  assert.equal(
    (
      await db
        .select()
        .from(matriculas)
        .where(eq(matriculas.usuarioId, `firebase:${UID}`))
        .limit(1)
    ).length,
    0
  );
});

test("REQ-DATA-01: si la limpieza falla, la cuenta sigue abierta para poder reintentar", async (t) => {
  const db = getDb();
  await openAccount("firebase:teacher-b", "docente.b@ubiobio.cl", "teacher");
  await openSection("sec-3", 3, "firebase:teacher-b");
  const requestDeletion = await openAccount(
    "firebase:retry",
    "reintento@alumnos.ubiobio.cl",
    "student"
  );
  await db.insert(matriculas).values({
    id: "m-3",
    seccionId: "sec-3",
    usuarioId: "firebase:retry",
    rolSeccion: "student",
    estado: "activa",
    createdAt: NOW,
  });
  t.mock.method(console, "error", () => undefined);
  const broken = firebaseDouble({}, "courses/sec-3/quizzes");
  const mock = t.mock.method(globalThis, "fetch", broken.handler);

  assert.equal((await requestDeletion()).status, 500);
  assert.deepEqual(broken.identities, []);
  assert.equal(
    (await db.select().from(users).where(eq(users.id, "firebase:retry")).limit(1)).length,
    1
  );

  const healthy = firebaseDouble({});
  mock.mock.mockImplementation(healthy.handler);
  assert.equal((await requestDeletion()).status, 200);
  assert.deepEqual(healthy.identities, ["retry"]);
});

test("REQ-DATA-01: un docente a cargo de una sección debe reasignarla antes de eliminar su cuenta", async (t) => {
  const requestDeletion = await openAccount(
    "firebase:teacher-c",
    "docente.c@ubiobio.cl",
    "teacher"
  );
  await openSection("sec-4", 4, "firebase:teacher-c");
  const firebase = firebaseDouble({});
  t.mock.method(globalThis, "fetch", firebase.handler);

  assert.equal((await requestDeletion()).status, 409);
  assert.deepEqual(firebase.deleted, []);
});

test("REQ-DATA-01: Configuración ofrece eliminar la cuenta con confirmación escrita", () => {
  const settings = source("app/views/SettingsView.tsx");
  const dialog = source("app/views/DeleteAccountDialog.tsx");
  assert.match(settings, /user\.role === "owner" \? null/);
  assert.match(settings, /Eliminar mi cuenta/);
  assert.match(settings, /href="\/eliminar-cuenta"/);
  assert.match(dialog, /fetch\("\/api\/auth\/me", \{ method: "DELETE" \}\)/);
  assert.match(dialog, /disabled=\{!confirmed \|\| deleting\}/);
  assert.match(dialog, /role="alert"/);
});

test("REQ-DATA-01: la página pública explica cómo eliminar la cuenta, qué se borra y qué se conserva", () => {
  const page = prose("app/eliminar-cuenta/page.tsx");
  assert.match(page, /Centro de Estudio UBB/);
  assert.match(page, /CEOUBB/);
  assert.match(page, /mailto:contacto@ceoubb\.com/);
  assert.match(page, /3\. Qué se elimina/);
  assert.match(page, /4\. Qué se conserva y por cuánto tiempo/);
  assert.match(page, /30 días corridos/);
  for (const surface of [
    "app/site-footer.tsx",
    "app/privacidad/page.tsx",
    "app/sitemap.xml/route.ts",
  ])
    assert.match(source(surface), /\/eliminar-cuenta/, `${surface} no enlaza la página`);
});
