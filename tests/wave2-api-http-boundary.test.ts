import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server.js";
import { z } from "zod";
import {
  PRIVATE_API_HEADERS,
  privateJson,
  readBoundedJson,
  readBoundedText,
  rejectCrossOrigin,
  withPrivateHeaders,
} from "../lib/api-http.ts";
import { EnrollmentImportError, MAX_ENROLLMENT_CSV_BYTES } from "../lib/bulk-enrollment.ts";
import { enrollmentImportPayload } from "../app/api/enrollments/import/route-utils.ts";

const temporaryDirectory = mkdtempSync(join(tmpdir(), "ceoubb-wave2-boundary-"));
process.env.TURSO_DATABASE_URL = `file:${join(temporaryDirectory, "boundary.db").replaceAll("\\", "/")}`;

const { getDb } = await import("../db/index.ts");
const { users } = await import("../db/schema.ts");
const { createSession, getSessionUser } = await import("../lib/auth.ts");
const assistantsRoute = await import("../app/api/teacher/courses/[courseId]/assistants/route.ts");
const logoutRoute = await import("../app/api/auth/logout/route.ts");
const enrollmentsMeRoute = await import("../app/api/enrollments/me/route.ts");
const profileSessionsRoute = await import("../app/api/profile/sessions/route.ts");
const devLoginRoute = await import("../app/api/auth/dev-login/route.ts");
const adeccaRoute = await import("../app/api/courses/[sectionId]/imports/adecca/route.ts");
const moodleRoute = await import("../app/api/courses/[sectionId]/imports/moodle/route.ts");

const require = createRequire(import.meta.url);

type StreamingRequestInit = RequestInit & { duplex: "half" };

function chunkedRequest(
  url: string,
  method: string,
  chunks: Uint8Array[],
  headers?: HeadersInit,
  onPull?: (index: number) => void
): Request {
  let index = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= chunks.length) {
        controller.close();
        return;
      }
      onPull?.(index);
      controller.enqueue(chunks[index]);
      index += 1;
    },
  });
  const init: StreamingRequestInit = {
    method,
    headers,
    body: stream,
    duplex: "half",
  };
  return new Request(url, init);
}

async function loadProxy(): Promise<{ proxy: (request: NextRequest) => Response }> {
  const source = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");
  const stripped = stripTypeScriptTypes(source);
  const nextServerUrl = pathToFileURL(require.resolve("next/server")).href;
  const qaRuntimeUrl = pathToFileURL(resolve("lib/qa-runtime.ts")).href;
  const sessionCookieUrl = pathToFileURL(resolve("lib/session-cookie.ts")).href;
  const rewritten = stripped
    .replace(/from\s+"next\/server"/g, `from "${nextServerUrl}"`)
    .replace(/from\s+"\.\/lib\/qa-runtime"/g, `from "${qaRuntimeUrl}"`)
    .replace(/from\s+"\.\/lib\/session-cookie"/g, `from "${sessionCookieUrl}"`);
  const loaded: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(rewritten, "utf8").toString("base64")}`
  );
  const proxySchema = z.object({
    proxy: z.function({
      input: [z.instanceof(NextRequest)],
      output: z.instanceof(Response),
    }),
  });
  return proxySchema.parse(loaded);
}

function restoreEnv(snapshot: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
}

let teacherCookie = "";

before(async () => {
  const db = getDb();
  await db.run(sql`PRAGMA foreign_keys = ON;`);
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS users (
      id text PRIMARY KEY NOT NULL,
      email text NOT NULL UNIQUE,
      name text NOT NULL,
      role text NOT NULL,
      carrera text,
      photo_url text,
      created_at text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS sessions (
      token_hash text PRIMARY KEY NOT NULL,
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at text NOT NULL,
      expires_at text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS periodos (
      id text PRIMARY KEY NOT NULL,
      nombre text NOT NULL,
      estado text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS asignaturas (
      id text PRIMARY KEY NOT NULL,
      codigo text NOT NULL UNIQUE,
      nombre text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS secciones (
      id text PRIMARY KEY NOT NULL,
      asignatura_id text NOT NULL REFERENCES asignaturas(id),
      periodo_id text NOT NULL REFERENCES periodos(id),
      docente_id text NOT NULL REFERENCES users(id),
      numero_seccion integer NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS matriculas (
      id text PRIMARY KEY NOT NULL,
      usuario_id text NOT NULL REFERENCES users(id),
      seccion_id text NOT NULL REFERENCES secciones(id),
      rol_seccion text NOT NULL,
      estado text NOT NULL,
      created_at text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS moodle_imports (
      id text PRIMARY KEY NOT NULL,
      seccion_id text NOT NULL REFERENCES secciones(id),
      fingerprint text NOT NULL,
      actor_id text REFERENCES users(id),
      status text NOT NULL DEFAULT 'running',
      source_course_id text NOT NULL DEFAULT '',
      source_course_name text NOT NULL DEFAULT '',
      source_moodle_version text NOT NULL DEFAULT '',
      source_file_name text NOT NULL DEFAULT '',
      content_count integer NOT NULL DEFAULT 0,
      file_count integer NOT NULL DEFAULT 0,
      participant_count integer NOT NULL DEFAULT 0,
      warning_count integer NOT NULL DEFAULT 0,
      report_json text NOT NULL DEFAULT '{}',
      created_at text NOT NULL,
      updated_at text NOT NULL
    );`
  );
  await db.run(
    sql`CREATE TABLE IF NOT EXISTS adecca_imports (
      id text PRIMARY KEY NOT NULL,
      seccion_id text NOT NULL REFERENCES secciones(id),
      fingerprint text NOT NULL,
      source_key text NOT NULL,
      actor_id text REFERENCES users(id),
      status text NOT NULL DEFAULT 'running',
      source_course_id text NOT NULL DEFAULT '',
      source_course_name text NOT NULL DEFAULT '',
      source_adecca_version text NOT NULL DEFAULT '',
      source_format text NOT NULL,
      source_file_name text NOT NULL,
      run_token text NOT NULL DEFAULT '',
      operation_token text,
      operation_started_at text,
      planned_content_count integer NOT NULL DEFAULT 0,
      planned_file_count integer NOT NULL DEFAULT 0,
      planned_participant_count integer NOT NULL DEFAULT 0,
      content_count integer NOT NULL DEFAULT 0,
      file_count integer NOT NULL DEFAULT 0,
      participant_count integer NOT NULL DEFAULT 0,
      participant_matched_count integer NOT NULL DEFAULT 0,
      participant_pending_count integer NOT NULL DEFAULT 0,
      participant_skipped_count integer NOT NULL DEFAULT 0,
      warning_count integer NOT NULL DEFAULT 0,
      report_json text NOT NULL DEFAULT '{}',
      finished_at text,
      created_at text NOT NULL,
      updated_at text NOT NULL
    );`
  );

  await db
    .insert(users)
    .values({
      id: "teacher-boundary-1",
      email: "docente.boundary@ubiobio.cl",
      name: "Docente Prueba",
      role: "teacher",
      createdAt: new Date().toISOString(),
    })
    .onConflictDoNothing();

  await db.run(
    sql`INSERT OR IGNORE INTO periodos (id, nombre, estado) VALUES ('per-2026-1', '2026-1', 'abierto');`
  );
  await db.run(
    sql`INSERT OR IGNORE INTO asignaturas (id, codigo, nombre) VALUES ('asig-mat', 'MAT101', 'Matemática');`
  );
  await db.run(
    sql`INSERT OR IGNORE INTO secciones (id, asignatura_id, periodo_id, docente_id, numero_seccion)
      VALUES ('mat-2026-1-1', 'asig-mat', 'per-2026-1', 'teacher-boundary-1', 1);`
  );
  await db.run(
    sql`INSERT OR IGNORE INTO matriculas (id, usuario_id, seccion_id, rol_seccion, estado, created_at)
      VALUES ('mat-teacher-1', 'teacher-boundary-1', 'mat-2026-1-1', 'teacher', 'activa', '2026-03-01T00:00:00.000Z');`
  );

  const setCookie = await createSession("teacher-boundary-1");
  teacherCookie = setCookie.split(";")[0];
});

after(() => {
  getDb().$client.close();
  if (process.platform !== "win32") rmSync(temporaryDirectory, { recursive: true });
});

test("readBoundedText and readBoundedJson reject oversized chunked streams without Content-Length and stop early", async () => {
  let pulledChunks = 0;
  const encoder = new TextEncoder();
  const oversizedTextReq = chunkedRequest(
    "https://ceoubb.com/api/test",
    "POST",
    [
      encoder.encode("a".repeat(60)),
      encoder.encode("b".repeat(60)),
      encoder.encode("c".repeat(60)),
      encoder.encode("d".repeat(60)),
    ],
    undefined,
    () => {
      pulledChunks += 1;
    }
  );
  assert.equal(oversizedTextReq.headers.get("content-length"), null);
  const textResult = await readBoundedText(oversizedTextReq, 100);
  assert.equal(textResult.ok, false);
  if (!textResult.ok) {
    assert.equal(textResult.status, 413);
  }
  assert.ok(pulledChunks < 4, `Expected early stream cancellation, pulled ${pulledChunks} chunks`);

  const oversizedJsonReq = chunkedRequest("https://ceoubb.com/api/test", "POST", [
    encoder.encode('{"payload":"'),
    encoder.encode("x".repeat(80)),
    encoder.encode("y".repeat(80)),
    encoder.encode('"}'),
  ]);
  assert.equal(oversizedJsonReq.headers.get("content-length"), null);
  const jsonResult = await readBoundedJson(oversizedJsonReq, 100);
  assert.equal(jsonResult.ok, false);
  if (!jsonResult.ok) {
    assert.equal(jsonResult.status, 413);
  }

  const exactReq = chunkedRequest("https://ceoubb.com/api/test", "POST", [
    encoder.encode('{"ok":'),
    encoder.encode("true}"),
  ]);
  const okResult = await readBoundedJson(exactReq, 11);
  assert.deepEqual(okResult, { ok: true, value: { ok: true } });

  const invalidJsonReq = new Request("https://ceoubb.com/api/test", {
    method: "POST",
    body: "{not-json",
  });
  const badJsonResult = await readBoundedJson(invalidJsonReq, 64);
  assert.equal(badJsonResult.ok, false);
  if (!badJsonResult.ok) {
    assert.equal(badJsonResult.status, 400);
  }
});

test("rejectCrossOrigin and privateJson enforce CSRF and private cache headers", async () => {
  const crossOrigin = new Request("https://ceoubb.com/api/test", {
    method: "POST",
    headers: { Origin: "https://evil.example" },
  });
  const crossOriginResp = rejectCrossOrigin(crossOrigin);
  assert.ok(crossOriginResp);
  assert.equal(crossOriginResp.status, 403);
  assert.equal(crossOriginResp.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(crossOriginResp.headers.get("vary"), PRIVATE_API_HEADERS.Vary);
  assert.deepEqual(await crossOriginResp.json(), { error: "Origen no autorizado." });

  const crossSite = new Request("https://ceoubb.com/api/test", {
    method: "POST",
    headers: { "Sec-Fetch-Site": "cross-site" },
  });
  const crossSiteResp = rejectCrossOrigin(crossSite);
  assert.ok(crossSiteResp);
  assert.equal(crossSiteResp.status, 403);

  const noOrigin = new Request("https://ceoubb.com/api/test", { method: "POST" });
  assert.equal(rejectCrossOrigin(noOrigin), null);
  assert.equal(rejectCrossOrigin(noOrigin, { requireOrigin: true })?.status, 403);

  const sameOrigin = new Request("https://ceoubb.com/api/test", {
    method: "POST",
    headers: { Origin: "https://ceoubb.com", "Sec-Fetch-Site": "same-origin" },
  });
  assert.equal(rejectCrossOrigin(sameOrigin, { requireOrigin: true }), null);

  const privateResp = privateJson({ ok: true }, { headers: { "Set-Cookie": "a=1; HttpOnly" } });
  assert.equal(privateResp.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.equal(privateResp.headers.get("vary"), "Cookie");
  assert.equal(privateResp.headers.get("set-cookie"), "a=1; HttpOnly");

  const wrapped = withPrivateHeaders(Response.json({ sectionIds: [], memberships: [] }));
  assert.equal(wrapped.headers.get("cache-control"), "private, no-store, max-age=0");
  assert.equal(wrapped.headers.get("vary"), "Cookie");
  assert.deepEqual(await wrapped.json(), { sectionIds: [], memberships: [] });
});

test("assistants route rejects cross-origin POST/DELETE with 403 and oversized payloads with 413", async () => {
  const context = { params: Promise.resolve({ courseId: "mat-2026-1-1" }) };
  const url = "https://ceoubb.com/api/teacher/courses/mat-2026-1-1/assistants";

  for (const method of ["POST", "DELETE"] as const) {
    const handler = method === "POST" ? assistantsRoute.POST : assistantsRoute.DELETE;
    const crossOriginResp = await handler(
      new Request(url, {
        method,
        headers: {
          Origin: "https://evil.example",
          Cookie: teacherCookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "ayudante@alumnos.ubiobio.cl", userId: "u-1" }),
      }),
      context
    );
    assert.equal(crossOriginResp.status, 403, `${method} must reject cross-origin with 403`);
    assert.match(crossOriginResp.headers.get("cache-control") ?? "", /private, no-store/);

    const encoder = new TextEncoder();
    const oversizedReq = chunkedRequest(
      url,
      method,
      [
        encoder.encode('{"email":"'),
        encoder.encode("a".repeat(9_000)),
        encoder.encode("b".repeat(9_000)),
        encoder.encode('@alumnos.ubiobio.cl"}'),
      ],
      {
        Origin: "https://ceoubb.com",
        Cookie: teacherCookie,
        "Content-Type": "application/json",
      }
    );
    assert.equal(oversizedReq.headers.get("content-length"), null);
    const oversizedResp = await handler(oversizedReq, context);
    assert.equal(oversizedResp.status, 413, `${method} must reject oversized chunked payload`);
    assert.match(oversizedResp.headers.get("cache-control") ?? "", /private, no-store/);
  }

  const getUnauth = await assistantsRoute.GET(new Request(url), context);
  assert.equal(getUnauth.status, 401);
  assert.match(getUnauth.headers.get("cache-control") ?? "", /private, no-store/);
});

test("POST /api/auth/logout rejects cross-origin Origin with 403 while allowing absent Origin", async () => {
  const sessionSetCookie = await createSession("teacher-boundary-1");
  const sessionCookie = sessionSetCookie.split(";")[0];

  const crossOriginResp = await logoutRoute.POST(
    new Request("https://ceoubb.com/api/auth/logout", {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        Cookie: sessionCookie,
      },
    })
  );
  assert.equal(crossOriginResp.status, 403);
  assert.match(crossOriginResp.headers.get("cache-control") ?? "", /private, no-store/);

  // Session must still be valid after a rejected cross-origin logout attempt.
  const stillSignedIn = await getSessionUser(
    new Request("https://ceoubb.com/api/auth/me", { headers: { Cookie: sessionCookie } })
  );
  assert.equal(stillSignedIn?.id, "teacher-boundary-1");

  const crossSiteResp = await logoutRoute.POST(
    new Request("https://ceoubb.com/api/auth/logout", {
      method: "POST",
      headers: {
        "Sec-Fetch-Site": "cross-site",
        Cookie: sessionCookie,
      },
    })
  );
  assert.equal(crossSiteResp.status, 403);

  // Absent Origin (e.g. non-browser client / rendered-html test) must still succeed.
  const validLogout = await logoutRoute.POST(
    new Request("https://ceoubb.com/api/auth/logout", {
      method: "POST",
      headers: { Cookie: sessionCookie },
    })
  );
  assert.equal(validLogout.status, 200);
  assert.match(validLogout.headers.get("set-cookie") ?? "", /Max-Age=0/);
  assert.equal(validLogout.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(validLogout.headers.get("vary"), PRIVATE_API_HEADERS.Vary);

  const afterLogout = await getSessionUser(
    new Request("https://ceoubb.com/api/auth/me", { headers: { Cookie: sessionCookie } })
  );
  assert.equal(afterLogout, null);
});

test("private GET routes return private, no-store headers and bounded routes cap streamed bodies", async (t) => {
  const enrollmentsResp = await enrollmentsMeRoute.GET(
    new Request("https://ceoubb.com/api/enrollments/me", {
      headers: { Cookie: teacherCookie },
    })
  );
  assert.equal(enrollmentsResp.status, 200);
  assert.equal(enrollmentsResp.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(enrollmentsResp.headers.get("vary"), PRIVATE_API_HEADERS.Vary);
  assert.deepEqual(await enrollmentsResp.json(), {
    sectionIds: ["mat-2026-1-1"],
    memberships: [{ sectionId: "mat-2026-1-1", role: "teacher" }],
  });

  const sessionsResp = await profileSessionsRoute.GET(
    new Request("https://ceoubb.com/api/profile/sessions", {
      headers: { Cookie: teacherCookie },
    })
  );
  assert.equal(sessionsResp.status, 200);
  assert.equal(sessionsResp.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(sessionsResp.headers.get("vary"), PRIVATE_API_HEADERS.Vary);

  const importContext = { params: Promise.resolve({ sectionId: "mat-2026-1-1" }) };
  const adeccaGetAuth = await adeccaRoute.GET(
    new Request("https://ceoubb.com/api/courses/mat-2026-1-1/imports/adecca", {
      headers: { Cookie: teacherCookie },
    }),
    importContext
  );
  assert.equal(adeccaGetAuth.status, 200);
  assert.equal(adeccaGetAuth.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(adeccaGetAuth.headers.get("vary"), PRIVATE_API_HEADERS.Vary);

  const moodleGetAuth = await moodleRoute.GET(
    new Request("https://ceoubb.com/api/courses/mat-2026-1-1/imports/moodle", {
      headers: { Cookie: teacherCookie },
    }),
    importContext
  );
  assert.equal(moodleGetAuth.status, 200);
  assert.equal(moodleGetAuth.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  assert.equal(moodleGetAuth.headers.get("vary"), PRIVATE_API_HEADERS.Vary);

  // Streamed 2 MiB cap on ADECCA and Moodle import POST routes without Content-Length.
  const halfMiB = new Uint8Array(512 * 1024).fill(120);
  for (const [label, handler, path] of [
    ["adecca", adeccaRoute.POST, "/api/courses/mat-2026-1-1/imports/adecca"],
    ["moodle", moodleRoute.POST, "/api/courses/mat-2026-1-1/imports/moodle"],
  ] as const) {
    const oversizedImportPost = chunkedRequest(
      `https://ceoubb.com${path}`,
      "POST",
      [halfMiB, halfMiB, halfMiB, halfMiB, halfMiB],
      {
        Origin: "https://ceoubb.com",
        Cookie: teacherCookie,
        "Content-Type": "application/json",
      }
    );
    const oversizedResp = await handler(oversizedImportPost, importContext);
    assert.equal(oversizedResp.status, 413, `${label} POST must enforce 2 MiB streamed body cap`);
    assert.equal(oversizedResp.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
  }

  // Streamed byte cap on enrollment import route-utils (5 MiB + 128 KiB overhead) without Content-Length.
  const chunk = new Uint8Array(512 * 1024).fill(97);
  const chunks = Array.from({ length: 12 }, () => chunk);
  const oversizedImportReq = chunkedRequest(
    "https://ceoubb.com/api/enrollments/import/preview",
    "POST",
    chunks,
    { Origin: "https://ceoubb.com", "Content-Type": "application/json" }
  );
  assert.ok(12 * chunk.byteLength > MAX_ENROLLMENT_CSV_BYTES + 128 * 1024);
  await assert.rejects(
    () => enrollmentImportPayload(oversizedImportReq, false),
    (cause) =>
      cause instanceof EnrollmentImportError &&
      cause.code === "file_too_large" &&
      cause.status === 413
  );

  // Streamed byte cap on dev-login (4096 bytes) without Content-Length.
  const envSnapshot = {
    VERCEL_ENV: process.env.VERCEL_ENV,
    NODE_ENV: process.env.NODE_ENV,
  };
  t.after(() => restoreEnv(envSnapshot));
  process.env.VERCEL_ENV = "preview";
  Object.assign(process.env, { NODE_ENV: "development" });

  const encoder = new TextEncoder();
  const oversizedDevLogin = chunkedRequest(
    "http://localhost:3000/api/auth/dev-login",
    "POST",
    [
      encoder.encode('{"role":"student","pad":"'),
      encoder.encode("z".repeat(4500)),
      encoder.encode('"}'),
    ],
    { "Content-Type": "application/json" }
  );
  const devLoginResp = await devLoginRoute.POST(oversizedDevLogin);
  assert.equal(devLoginResp.status, 413);
  assert.equal(devLoginResp.headers.get("cache-control"), PRIVATE_API_HEADERS["Cache-Control"]);
});

test("proxy.ts attaches private, no-store and Vary: * to private API routes while sparing public interop endpoints", async (t) => {
  const snapshot = {
    INTEROP_CONTENT_ORIGIN: process.env.INTEROP_CONTENT_ORIGIN,
    CEOUBB_QA: process.env.CEOUBB_QA,
    NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
  };
  t.after(() => restoreEnv(snapshot));

  process.env.INTEROP_CONTENT_ORIGIN = "https://contenido.ceoubb.com";
  delete process.env.CEOUBB_QA;
  delete process.env.NEXT_PUBLIC_CEOUBB_QA;

  const { proxy } = await loadProxy();

  for (const pathname of ["/api/enrollments/me", "/api/profile/sessions", "/api/auth/logout"]) {
    const resp = proxy(new NextRequest(`https://ceoubb.com${pathname}`));
    assert.equal(resp.status, 200);
    assert.equal(
      resp.headers.get("cache-control"),
      "private, no-store",
      `${pathname} must receive private, no-store`
    );
    assert.ok(
      (resp.headers.get("vary") ?? "").split(/\s*,\s*/).includes("*"),
      `${pathname} must include Vary: *`
    );
  }

  for (const pathname of ["/api/interop/lti/jwks", "/api/interop/lti/configuration"]) {
    const resp = proxy(new NextRequest(`https://ceoubb.com${pathname}`));
    assert.equal(resp.status, 200);
    assert.equal(
      resp.headers.get("cache-control"),
      null,
      `${pathname} must be spared from blanket private cache headers`
    );
    assert.equal(resp.headers.get("vary"), null);
  }

  const contentResp = proxy(
    new NextRequest("https://contenido.ceoubb.com/api/interop/content/grant-1/player")
  );
  assert.equal(contentResp.status, 200);
  assert.equal(contentResp.headers.get("cache-control"), null);

  const mainHostContentBlocked = proxy(
    new NextRequest("https://ceoubb.com/api/interop/content/grant-1/player")
  );
  assert.equal(mainHostContentBlocked.status, 404);
  assert.equal(mainHostContentBlocked.headers.get("cache-control"), "no-store");

  const anonymousHome = proxy(new NextRequest("https://ceoubb.com/"));
  assert.equal(anonymousHome.status, 200);
  assert.equal(anonymousHome.headers.get("cache-control"), null);
});
