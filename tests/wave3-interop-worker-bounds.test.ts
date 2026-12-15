import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test, { after, before } from "node:test";
import type { InArgs, InStatement, ResultSet } from "@libsql/client";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import type { PublicUser } from "../lib/auth.ts";
import { InteropError } from "../lib/interop/errors.ts";
import { createZip } from "../lib/interop/zip.ts";

const envSnapshot = {
  TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
  INTEROP_PLATFORM_ORIGIN: process.env.INTEROP_PLATFORM_ORIGIN,
  INTEROP_CONTENT_ORIGIN: process.env.INTEROP_CONTENT_ORIGIN,
  FIREBASE_SERVICE_ACCOUNT_EMAIL: process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL,
  FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY,
  CEOUBB_QA: process.env.CEOUBB_QA,
  NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
};

process.env.TURSO_DATABASE_URL = "file::memory:?cache=shared";
process.env.INTEROP_PLATFORM_ORIGIN = "https://portal.test";
process.env.INTEROP_CONTENT_ORIGIN = "https://contenido.test";
delete process.env.CEOUBB_QA;
delete process.env.NEXT_PUBLIC_CEOUBB_QA;

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "wave3-interop@example.test";
process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();

const { getDb } = await import("../db/index.ts");
const {
  asignaturas,
  departamentos,
  facultades,
  interopGrants,
  interopResources,
  matriculas,
  periodos,
  secciones,
  sessions,
  users,
} = await import("../db/schema.ts");
const { createSession } = await import("../lib/auth.ts");
const { contentGrant, hashToken, insertInteropResource, launchInteropResource } =
  await import("../lib/services/interop.ts");
const {
  importLearningPackage,
  MAX_WORKER_PACKAGE_ENTRIES,
  runWithConcurrency,
  UPLOAD_CONCURRENCY,
} = await import("../lib/services/interop-storage.ts");

const owner: PublicUser = {
  id: "w3-owner",
  role: "owner",
  email: "owner.w3@ubiobio.cl",
  name: "Administración W3",
};
const teacher: PublicUser = {
  id: "w3-teacher",
  role: "teacher",
  email: "teacher.w3@ubiobio.cl",
  name: "Docente W3",
};
const student: PublicUser = {
  id: "w3-student",
  role: "student",
  email: "student.w3@alumnos.ubiobio.cl",
  name: "Estudiante W3",
};
const sectionId = "calculo-2026-2-1";

const encode = (value: string) => new TextEncoder().encode(value);
const delay = (ms: number) => new Promise<void>((resolveDelay) => setTimeout(resolveDelay, ms));

function expectInteropError(status: number, message: string) {
  return (error: unknown): boolean =>
    error instanceof InteropError && error.status === status && error.message === message;
}

function makeScormZip(extraAssetCount: number, tag: string): Uint8Array {
  const fileTags = Array.from(
    { length: extraAssetCount },
    (_, index) => `<file href="assets/item-${String(index).padStart(3, "0")}.txt"/>`
  ).join("");
  const manifest =
    '<manifest xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2" identifier="m">' +
    "<metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>" +
    `<organizations default="o"><organization identifier="o"><title>Paquete ${tag}</title>` +
    '<item identifier="i" identifierref="s"/></organization></organizations>' +
    '<resources><resource identifier="s" type="webcontent" adlcp:scormtype="sco" href="index.html">' +
    '<file href="index.html"/>' +
    fileTags +
    "</resource></resources></manifest>";

  return createZip([
    { name: "imsmanifest.xml", bytes: encode(manifest) },
    { name: "index.html", bytes: encode(`<h1>${tag}</h1>`) },
    ...Array.from({ length: extraAssetCount }, (_, index) => ({
      name: `assets/item-${String(index).padStart(3, "0")}.txt`,
      bytes: encode(`${tag}-asset-${index}`),
    })),
  ]);
}

function sqlOf(statement: InStatement): string {
  return typeof statement === "string" ? statement : statement.sql;
}

before(async () => {
  const db = getDb();
  await db.run(sql`PRAGMA foreign_keys = ON;`);
  await migrate(db, { migrationsFolder: resolve("drizzle") });

  const now = new Date().toISOString();
  await db.insert(users).values([owner, teacher, student].map((u) => ({ ...u, createdAt: now })));
  await db.insert(facultades).values({ id: "fac-w3", nombre: "Ciencias", sede: "Concepcion" });
  await db
    .insert(departamentos)
    .values({ id: "dep-w3", facultadId: "fac-w3", nombre: "Matemática" });
  await db.insert(asignaturas).values({
    id: "asig-w3",
    departamentoId: "dep-w3",
    codigo: "MAT-W301",
    nombre: "Cálculo",
    creditosSct: 6,
  });
  await db.insert(periodos).values({
    id: "per-w3",
    nombre: "2026-2",
    fechaInicio: "2026-08-01",
    fechaFin: "2026-12-31",
    estado: "abierto",
  });
  await db.insert(secciones).values({
    id: sectionId,
    asignaturaId: "asig-w3",
    periodoId: "per-w3",
    docenteId: teacher.id,
    createdAt: now,
  });
  await db.insert(matriculas).values([
    {
      id: "mat-w3-teacher",
      seccionId: sectionId,
      usuarioId: teacher.id,
      rolSeccion: "teacher",
      estado: "activa",
      createdAt: now,
    },
    {
      id: "mat-w3-student",
      seccionId: sectionId,
      usuarioId: student.id,
      rolSeccion: "student",
      estado: "activa",
      createdAt: now,
    },
  ]);
});

after(() => {
  getDb().$client.close();
  for (const [key, value] of Object.entries(envSnapshot)) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
});

test("runWithConcurrency acota concurrencia a UPLOAD_CONCURRENCY y detiene programación tras el primer error", async () => {
  assert.equal(UPLOAD_CONCURRENCY, 6);

  // Caso vacío
  await runWithConcurrency([], UPLOAD_CONCURRENCY, async () => {
    assert.fail("no debe invocar worker para lista vacía");
  });

  // 25 elementos con concurrencia 6
  let inFlight = 0;
  let peak = 0;
  const processed: number[] = [];
  await runWithConcurrency(
    Array.from({ length: 25 }, (_, i) => i),
    UPLOAD_CONCURRENCY,
    async (item) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await delay(5);
      processed.push(item);
      inFlight--;
    }
  );
  assert.equal(peak, UPLOAD_CONCURRENCY);
  assert.equal(processed.length, 25);

  // Error en elemento 2: espera a los workers activos y no lanza el resto
  let activeOnFailure = 0;
  let startedCount = 0;
  let peakFailure = 0;
  const sentinel = new Error("fallo-controlado");
  await assert.rejects(
    () =>
      runWithConcurrency(
        Array.from({ length: 25 }, (_, i) => i),
        UPLOAD_CONCURRENCY,
        async (item) => {
          startedCount++;
          activeOnFailure++;
          peakFailure = Math.max(peakFailure, activeOnFailure);
          try {
            await delay(item === 2 ? 2 : 12);
            if (item === 2) throw sentinel;
          } finally {
            activeOnFailure--;
          }
        }
      ),
    (error) => error === sentinel
  );
  assert.equal(activeOnFailure, 0, "todos los workers activos deben asentarse antes de rechazar");
  assert.ok(peakFailure <= UPLOAD_CONCURRENCY);
  assert.ok(
    startedCount <= UPLOAD_CONCURRENCY + 1,
    "no debe programar nuevas entradas tras fallar"
  );
});

test("importLearningPackage sube original.zip primero, limita subidas simultáneas a <= 6 y rechaza > MAX_WORKER_PACKAGE_ENTRIES", async (t) => {
  assert.equal(MAX_WORKER_PACKAGE_ENTRIES, 400);
  const zip = makeScormZip(20, "bounded-ok"); // 22 entradas + original.zip = 23 objetos

  let inFlightUploads = 0;
  let peakUploads = 0;
  let originalCompleted = false;
  let entryStartedBeforeOriginalDone = false;
  const uploadedPaths: string[] = [];

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "w3-storage-token", expires_in: 3600 });
    }
    if (init?.method === "POST" && url.includes("/upload/storage/v1/b/")) {
      const name = new URL(url).searchParams.get("name") ?? "";
      if (name.includes("/files/") && !originalCompleted) {
        entryStartedBeforeOriginalDone = true;
      }
      inFlightUploads++;
      peakUploads = Math.max(peakUploads, inFlightUploads);
      try {
        await delay(8);
        uploadedPaths.push(name);
        if (name.endsWith("/original.zip")) originalCompleted = true;
        return new Response(JSON.stringify({ name }), { status: 200 });
      } finally {
        inFlightUploads--;
      }
    }
    assert.fail(`Solicitud inesperada: ${init?.method ?? "GET"} ${url}`);
  });

  const saved = await importLearningPackage(teacher, sectionId, zip);
  assert.equal(saved.reused, false);
  const [persisted] = await getDb()
    .select({ id: interopResources.id })
    .from(interopResources)
    .where(eq(interopResources.id, saved.id))
    .limit(1);
  assert.equal(persisted?.id, saved.id);
  assert.equal(uploadedPaths.length, 23);
  assert.equal(entryStartedBeforeOriginalDone, false);
  assert.ok(uploadedPaths[0].endsWith("/original.zip"));
  assert.ok(
    peakUploads <= UPLOAD_CONCURRENCY,
    `se esperaban <= ${UPLOAD_CONCURRENCY} subidas simultáneas, hubo ${peakUploads}`
  );
  assert.ok(peakUploads > 1, "las entradas deben subir en paralelo acotado");

  // Paquete con 401 entradas (> MAX_WORKER_PACKAGE_ENTRIES) falla con 413 antes de llamar a Storage
  const oversized = makeScormZip(MAX_WORKER_PACKAGE_ENTRIES - 1, "oversized");
  let fetchCalls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    fetchCalls++;
    return new Response(null, { status: 500 });
  });
  await assert.rejects(
    () => importLearningPackage(teacher, sectionId, oversized),
    (error: unknown) => error instanceof InteropError && error.status === 413
  );
  assert.equal(fetchCalls, 0, "no debe iniciar subrequests de Storage al superar el límite");
});

test("importLearningPackage hace rollback solo de rutas iniciadas y con concurrencia <= 6", async (t) => {
  const db = getDb();

  await t.test(
    "fallo a mitad de subida elimina únicamente rutas iniciadas sin solaparse",
    async (sub) => {
      const zip = makeScormZip(24, "mid-fail"); // 26 entradas + original.zip = 27 objetos
      let inFlightUploads = 0;
      let peakUploads = 0;
      let inFlightDeletes = 0;
      let peakDeletes = 0;
      let deleteStartedDuringUpload = false;
      let entryUploadCounter = 0;
      const startedPaths = new Set<string>();
      const deletedPaths = new Set<string>();

      sub.mock.method(
        globalThis,
        "fetch",
        async (input: string | URL | Request, init?: RequestInit) => {
          const url = String(input);
          if (url === "https://oauth2.googleapis.com/token") {
            return Response.json({ access_token: "w3-storage-token", expires_in: 3600 });
          }
          if (init?.method === "POST" && url.includes("/upload/storage/v1/b/")) {
            const name = new URL(url).searchParams.get("name") ?? "";
            startedPaths.add(name);
            inFlightUploads++;
            peakUploads = Math.max(peakUploads, inFlightUploads);
            try {
              const isEntry = name.includes("/files/");
              const order = isEntry ? ++entryUploadCounter : 0;
              await delay(order === 4 ? 2 : 10);
              if (order === 4) {
                return new Response("storage unavailable", { status: 503 });
              }
              return new Response(JSON.stringify({ name }), { status: 200 });
            } finally {
              inFlightUploads--;
            }
          }
          if (init?.method === "DELETE" && url.includes("/storage/v1/b/")) {
            if (inFlightUploads > 0) deleteStartedDuringUpload = true;
            const encodedPath = url.split("/o/")[1] ?? "";
            deletedPaths.add(decodeURIComponent(encodedPath));
            inFlightDeletes++;
            peakDeletes = Math.max(peakDeletes, inFlightDeletes);
            try {
              await delay(8);
              return new Response(null, { status: 204 });
            } finally {
              inFlightDeletes--;
            }
          }
          assert.fail(`Solicitud inesperada: ${init?.method ?? "GET"} ${url}`);
        }
      );

      await assert.rejects(
        () => importLearningPackage(teacher, sectionId, zip),
        expectInteropError(503, "No se pudo guardar el paquete en el almacenamiento privado.")
      );
      assert.equal(deleteStartedDuringUpload, false);
      assert.ok(peakUploads <= UPLOAD_CONCURRENCY);
      assert.ok(peakDeletes <= UPLOAD_CONCURRENCY);
      assert.deepEqual([...deletedPaths].sort(), [...startedPaths].sort());
      assert.ok(
        deletedPaths.size < 27,
        `no debe emitir DELETE para entradas nunca iniciadas (borró ${deletedPaths.size} de 27)`
      );
    }
  );

  await t.test(
    "rollback completo tras subir 21 objetos limita DELETE simultáneos a <= 6",
    async (sub) => {
      const zip = makeScormZip(18, "full-rollback"); // 20 entradas + original.zip = 21 objetos
      let completedUploads = 0;
      let inFlightDeletes = 0;
      let peakDeletes = 0;
      const deletedPaths = new Set<string>();

      sub.mock.method(
        globalThis,
        "fetch",
        async (input: string | URL | Request, init?: RequestInit) => {
          const url = String(input);
          if (url === "https://oauth2.googleapis.com/token") {
            return Response.json({ access_token: "w3-storage-token", expires_in: 3600 });
          }
          if (init?.method === "POST" && url.includes("/upload/storage/v1/b/")) {
            completedUploads++;
            if (completedUploads === 21) {
              // Cerrar período justo antes de la segunda verificación de autorización
              await db
                .update(periodos)
                .set({ estado: "archivado" })
                .where(eq(periodos.id, "per-w3"));
            }
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
          }
          if (init?.method === "DELETE" && url.includes("/storage/v1/b/")) {
            const encodedPath = url.split("/o/")[1] ?? "";
            deletedPaths.add(decodeURIComponent(encodedPath));
            inFlightDeletes++;
            peakDeletes = Math.max(peakDeletes, inFlightDeletes);
            try {
              await delay(8);
              return new Response(null, { status: 204 });
            } finally {
              inFlightDeletes--;
            }
          }
          assert.fail(`Solicitud inesperada: ${init?.method ?? "GET"} ${url}`);
        }
      );

      try {
        await assert.rejects(
          () => importLearningPackage(teacher, sectionId, zip),
          expectInteropError(403, "Esta sección no admite cambios de tu cuenta.")
        );
        assert.equal(deletedPaths.size, 21);
        assert.ok(
          peakDeletes <= UPLOAD_CONCURRENCY,
          `se esperaban <= ${UPLOAD_CONCURRENCY} borrados simultáneos, hubo ${peakDeletes}`
        );
        assert.ok(peakDeletes > 1, "el rollback debe borrar en paralelo acotado");
      } finally {
        await db.update(periodos).set({ estado: "abierto" }).where(eq(periodos.id, "per-w3"));
      }
    }
  );
});

test("contentGrant resuelve en 2 saltos DB mediante LEFT JOIN y conserva códigos HTTP y mensajes exactos", async (t) => {
  const db = getDb();
  const now = new Date().toISOString();
  const manifest = {
    kind: "scorm12" as const,
    title: "Laboratorio SCORM W3",
    launchPath: "index.html",
    activityId: "",
    files: [{ name: "index.html", size: 12 }],
  };
  const scormResourceId = await insertInteropResource({
    id: crypto.randomUUID(),
    sectionId,
    title: manifest.title,
    kind: "scorm12",
    manifestJson: JSON.stringify(manifest),
    fingerprint: "w3-scorm-fp",
    storagePrefix: "interop/w3/",
    createdBy: teacher.id,
    createdAt: now,
  });
  const ltiResourceId = await insertInteropResource({
    id: crypto.randomUUID(),
    sectionId,
    title: "Herramienta LTI W3",
    kind: "lti",
    targetUrl: "https://tool.test/lab",
    fingerprint: "w3-lti-fp",
    createdBy: teacher.id,
    createdAt: now,
  });

  const studentCookie = (await createSession(student.id)).split(";")[0];
  const studentSessionHash = await hashToken(studentCookie.split("=")[1]);
  const ownerCookie = (await createSession(owner.id)).split(";")[0];
  const ownerSessionHash = await hashToken(ownerCookie.split("=")[1]);

  const studentLaunch = await launchInteropResource(
    student,
    sectionId,
    scormResourceId,
    studentSessionHash
  );
  const studentToken = new URL(studentLaunch.url).pathname.split("/")[4];
  const studentGrantHash = await hashToken(studentToken);

  const ownerLaunch = await launchInteropResource(
    owner,
    sectionId,
    scormResourceId,
    ownerSessionHash
  );
  const ownerToken = new URL(ownerLaunch.url).pathname.split("/")[4];

  const client = db.$client;
  const originalExecute = client.execute.bind(client);

  async function traceDb<R>(fn: () => Promise<R>): Promise<{
    result: R;
    queries: string[];
    hops: number;
  }> {
    const queries: string[] = [];
    let inFlight = 0;
    let hops = 0;

    function tracedExecute(stmt: InStatement): Promise<ResultSet>;
    function tracedExecute(sqlText: string, args?: InArgs): Promise<ResultSet>;
    async function tracedExecute(
      stmtOrSql: InStatement | string,
      args?: InArgs
    ): Promise<ResultSet> {
      if (inFlight === 0) hops++;
      inFlight++;
      queries.push(sqlOf(stmtOrSql));
      try {
        return typeof stmtOrSql === "string"
          ? await originalExecute(stmtOrSql, args)
          : await originalExecute(stmtOrSql);
      } finally {
        inFlight--;
      }
    }

    const spy = t.mock.method(client, "execute", tracedExecute);
    try {
      const result = await fn();
      return { result, queries, hops };
    } finally {
      spy.mock.restore();
    }
  }

  async function traceDbReject(
    fn: () => Promise<unknown>,
    expectedStatus: number,
    expectedMessage: string
  ): Promise<{ queries: string[]; hops: number }> {
    const { queries, hops } = await traceDb(async () => {
      await assert.rejects(fn, expectInteropError(expectedStatus, expectedMessage));
    });
    return { queries, hops };
  }

  // 1. Camino feliz estudiante: exactamente 2 saltos DB (3 consultas: 1 LEFT JOIN + 2 en authorizeInteropSection)
  const studentTrace = await traceDb(() => contentGrant(studentToken, "https://contenido.test"));
  assert.equal(studentTrace.hops, 2);
  assert.equal(studentTrace.queries.length, 3);
  assert.match(studentTrace.queries[0], /left join/i);
  assert.match(studentTrace.queries[0], /limit/i);
  assert.equal(studentTrace.result.actor.id, student.id);
  assert.equal(studentTrace.result.resource.id, scormResourceId);
  assert.equal(studentTrace.result.grant.tokenHash, studentGrantHash);
  assert.equal(studentTrace.result.manifest.title, manifest.title);

  // 2. Camino feliz owner: exactamente 2 saltos DB (2 consultas)
  const ownerTrace = await traceDb(() => contentGrant(ownerToken, "https://contenido.test"));
  assert.equal(ownerTrace.hops, 2);
  assert.equal(ownerTrace.queries.length, 2);
  assert.equal(ownerTrace.result.actor.id, owner.id);

  // 3. Origen no aislado -> 403 sin tocar la DB
  const wrongOrigin = await traceDbReject(
    () => contentGrant(studentToken, "https://portal.test"),
    403,
    "El contenido sólo se sirve desde su origen aislado."
  );
  assert.equal(wrongOrigin.queries.length, 0);

  // 4. Token malformado -> 401 sin tocar la DB
  const badToken = await traceDbReject(
    () => contentGrant("not-a-hex-token", "https://contenido.test"),
    401,
    "La sesión de aprendizaje no es válida."
  );
  assert.equal(badToken.queries.length, 0);

  // 5. Grant inexistente -> 401 en 1 consulta
  const missingGrant = await traceDbReject(
    () => contentGrant("0".repeat(64), "https://contenido.test"),
    401,
    "La sesión de aprendizaje venció. Vuelve a abrir el recurso."
  );
  assert.equal(missingGrant.hops, 1);
  assert.equal(missingGrant.queries.length, 1);

  // 6. Grant vencido -> 401 en 1 consulta
  await db
    .update(interopGrants)
    .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
    .where(eq(interopGrants.tokenHash, studentGrantHash));
  const expiredGrant = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    401,
    "La sesión de aprendizaje venció. Vuelve a abrir el recurso."
  );
  assert.equal(expiredGrant.hops, 1);
  assert.equal(expiredGrant.queries.length, 1);
  await db
    .update(interopGrants)
    .set({ expiresAt: new Date(Date.now() + 3600_000).toISOString() })
    .where(eq(interopGrants.tokenHash, studentGrantHash));

  // 7. Grant de tipo "lti" -> 401 en 1 consulta
  const ltiGrantToken = "a".repeat(64);
  await db.insert(interopGrants).values({
    tokenHash: await hashToken(ltiGrantToken),
    registration: crypto.randomUUID(),
    userId: student.id,
    resourceId: scormResourceId,
    kind: "lti",
    sessionHash: studentSessionHash,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const ltiKindGrant = await traceDbReject(
    () => contentGrant(ltiGrantToken, "https://contenido.test"),
    401,
    "La sesión de aprendizaje venció. Vuelve a abrir el recurso."
  );
  assert.equal(ltiKindGrant.hops, 1);
  assert.equal(ltiKindGrant.queries.length, 1);

  // 8. Sesión vencida -> 401 en 1 consulta
  const [savedSession] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, studentSessionHash))
    .limit(1);
  await db
    .update(sessions)
    .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
    .where(eq(sessions.tokenHash, studentSessionHash));
  const expiredSession = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    401,
    "La sesión del portal terminó. Vuelve a iniciar sesión."
  );
  assert.equal(expiredSession.hops, 1);
  assert.equal(expiredSession.queries.length, 1);

  // 9. Sesión eliminada -> 401 en 1 consulta
  await db.delete(sessions).where(eq(sessions.tokenHash, studentSessionHash));
  const deletedSession = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    401,
    "La sesión del portal terminó. Vuelve a iniciar sesión."
  );
  assert.equal(deletedSession.hops, 1);
  assert.equal(deletedSession.queries.length, 1);

  // 10. Sesión activa pero perteneciente a otro usuario -> 401 en 1 consulta
  await db.insert(sessions).values({ ...savedSession, userId: owner.id });
  const mismatchedSessionUser = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    401,
    "La sesión del portal terminó. Vuelve a iniciar sesión."
  );
  assert.equal(mismatchedSessionUser.hops, 1);
  assert.equal(mismatchedSessionUser.queries.length, 1);
  await db.delete(sessions).where(eq(sessions.tokenHash, studentSessionHash));
  await db.insert(sessions).values(savedSession);

  // 11. Recurso de tipo LTI referenciado por grant de contenido -> 404 en 1 consulta
  const ltiResourceToken = "b".repeat(64);
  await db.insert(interopGrants).values({
    tokenHash: await hashToken(ltiResourceToken),
    registration: crypto.randomUUID(),
    userId: student.id,
    resourceId: ltiResourceId,
    kind: "content",
    sessionHash: studentSessionHash,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const ltiResourceTrace = await traceDbReject(
    () => contentGrant(ltiResourceToken, "https://contenido.test"),
    404,
    "El recurso no está disponible."
  );
  assert.equal(ltiResourceTrace.hops, 1);
  assert.equal(ltiResourceTrace.queries.length, 1);

  // 12. Recurso o usuario huérfano (simulado deshabilitando FK temporalmente) -> 404 en 1 consulta
  const missingResourceToken = "c".repeat(64);
  const missingUserToken = "d".repeat(64);
  const orphanSessionHash = await hashToken("orphan-session-secret");
  await db.run(sql`PRAGMA foreign_keys = OFF;`);
  try {
    await db.insert(interopGrants).values({
      tokenHash: await hashToken(missingResourceToken),
      registration: crypto.randomUUID(),
      userId: student.id,
      resourceId: "non-existent-resource-id",
      kind: "content",
      sessionHash: studentSessionHash,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    await db.insert(sessions).values({
      tokenHash: orphanSessionHash,
      userId: "non-existent-user-id",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      createdAt: now,
    });
    await db.insert(interopGrants).values({
      tokenHash: await hashToken(missingUserToken),
      registration: crypto.randomUUID(),
      userId: "non-existent-user-id",
      resourceId: scormResourceId,
      kind: "content",
      sessionHash: orphanSessionHash,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    const missingResourceTrace = await traceDbReject(
      () => contentGrant(missingResourceToken, "https://contenido.test"),
      404,
      "El recurso no está disponible."
    );
    assert.equal(missingResourceTrace.hops, 1);
    assert.equal(missingResourceTrace.queries.length, 1);

    const missingUserTrace = await traceDbReject(
      () => contentGrant(missingUserToken, "https://contenido.test"),
      404,
      "El recurso no está disponible."
    );
    assert.equal(missingUserTrace.hops, 1);
    assert.equal(missingUserTrace.queries.length, 1);
  } finally {
    await db
      .delete(interopGrants)
      .where(eq(interopGrants.tokenHash, await hashToken(missingResourceToken)));
    await db
      .delete(interopGrants)
      .where(eq(interopGrants.tokenHash, await hashToken(missingUserToken)));
    await db.delete(sessions).where(eq(sessions.tokenHash, orphanSessionHash));
    await db.run(sql`PRAGMA foreign_keys = ON;`);
  }

  // 13. Matrícula inactiva -> 403 en 2 saltos DB
  await db
    .update(matriculas)
    .set({ estado: "retirada" })
    .where(eq(matriculas.id, "mat-w3-student"));
  const inactiveEnrollment = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    403,
    "No tienes matrícula activa en esta sección."
  );
  assert.equal(inactiveEnrollment.hops, 2);
  assert.equal(inactiveEnrollment.queries.length, 3);
  await db.update(matriculas).set({ estado: "activa" }).where(eq(matriculas.id, "mat-w3-student"));

  // 14. Sección cerrada / archivada -> 403 en 2 saltos DB
  await db.update(periodos).set({ estado: "cerrado" }).where(eq(periodos.id, "per-w3"));
  const closedSection = await traceDbReject(
    () => contentGrant(studentToken, "https://contenido.test"),
    403,
    "La sección está cerrada."
  );
  assert.equal(closedSection.hops, 2);
  assert.equal(closedSection.queries.length, 3);
  await db.update(periodos).set({ estado: "abierto" }).where(eq(periodos.id, "per-w3"));
});

test("guardias estáticas confirman concurrencia acotada en interop-storage.ts y LEFT JOIN acotado en interop.ts", async () => {
  const storageSource = await readFile(
    new URL("../lib/services/interop-storage.ts", import.meta.url),
    "utf8"
  );
  const importBody = storageSource.slice(
    storageSource.indexOf("export async function importLearningPackage")
  );
  assert.doesNotMatch(importBody, /Promise\.all\(/);
  assert.match(storageSource, /export function storageBucket\(\)/);
  assert.match(importBody, /runWithConcurrency\(archive\.entries,\s*UPLOAD_CONCURRENCY/);
  assert.match(importBody, /runWithConcurrency\(uploaded,\s*UPLOAD_CONCURRENCY/);

  const interopSource = await readFile(
    new URL("../lib/services/interop.ts", import.meta.url),
    "utf8"
  );
  const contentGrantBody = interopSource.slice(
    interopSource.indexOf("export async function contentGrant"),
    interopSource.indexOf("export async function loadInteropProgress")
  );
  assert.match(contentGrantBody, /\.leftJoin\(\s*sessions,/);
  assert.match(contentGrantBody, /\.leftJoin\(users,/);
  assert.match(contentGrantBody, /\.leftJoin\(interopResources,/);
  assert.match(contentGrantBody, /\.limit\(1\)/);
});
