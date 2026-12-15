import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { createClient } from "@libsql/client";
import { eq, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { createIsolatedTestDb } from "./helpers/db-harness.ts";

const temporaryDirectory = mkdtempSync(join(tmpdir(), "ceoubb-wave2-retention-"));
const originalDbUrl = process.env.TURSO_DATABASE_URL;
const originalCronSecret = process.env.CRON_SECRET;
const originalServiceEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
const originalServiceKey = process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;

process.env.TURSO_DATABASE_URL = `file:${join(temporaryDirectory, "retention.db").replaceAll("\\", "/")}`;
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "wave2-retention@example.test";
process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();

const { getDb } = await import("../db/index.ts");
const {
  adeccaImports,
  asignaturas,
  departamentos,
  facultades,
  gradeAuditLogs,
  interopGrants,
  interopProgress,
  interopResources,
  interopStatements,
  matriculasPendientes,
  periodos,
  secciones,
  sessions,
  users,
} = await import("../db/schema.ts");
const {
  SESSION_COOKIE,
  pruneExpiredInteropGrants,
  pruneExpiredSessions,
  pruneExpiredSessionsBatch,
} = await import("../lib/auth.ts");
const { GET: GET_AUDIT_RETENTION } = await import("../app/api/cron/audit-retention/route.ts");
const { DELETE: DELETE_ME } = await import("../app/api/auth/me/route.ts");

const EXPECTED_SCALE_INDEXES = [
  "idx_matriculas_usuario_estado",
  "idx_support_requests_created_at",
  "idx_grade_audit_aged_ip",
  "idx_grade_audit_actor",
  "idx_grade_audit_student",
  "idx_interop_progress_user",
  "idx_interop_statements_user",
] as const;

before(async () => {
  const db = getDb();
  await db.run(sql`PRAGMA foreign_keys = ON;`);
  await migrate(db, { migrationsFolder: resolve("drizzle") });
});

after(() => {
  getDb().$client.close();
  if (originalDbUrl === undefined) delete process.env.TURSO_DATABASE_URL;
  else process.env.TURSO_DATABASE_URL = originalDbUrl;
  if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalCronSecret;
  if (originalServiceEmail === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
  else process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = originalServiceEmail;
  if (originalServiceKey === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;
  else process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = originalServiceKey;
  if (process.platform !== "win32") rmSync(temporaryDirectory, { recursive: true, force: true });
});

async function seedAcademicFixture() {
  const db = getDb();
  const now = new Date().toISOString();
  await db
    .insert(facultades)
    .values({ id: "fac-w2", nombre: "Facultad de Ciencias", sede: "Concepcion" })
    .onConflictDoNothing();
  await db
    .insert(departamentos)
    .values({ id: "dep-w2", facultadId: "fac-w2", nombre: "Departamento de Computacion" })
    .onConflictDoNothing();
  await db
    .insert(asignaturas)
    .values({
      id: "asig-w2",
      codigo: "INF-W201",
      nombre: "Sistemas Distribuidos",
      creditosSct: 6,
      departamentoId: "dep-w2",
    })
    .onConflictDoNothing();
  await db
    .insert(periodos)
    .values({
      id: "per-w2",
      nombre: "2026-2",
      fechaInicio: "2026-08-01",
      fechaFin: "2026-12-20",
      estado: "abierto",
    })
    .onConflictDoNothing();
  await db
    .insert(users)
    .values([
      {
        id: "firebase:teacher-w2",
        email: "docente.w2@ubiobio.cl",
        name: "Docente W2",
        role: "teacher",
        createdAt: now,
      },
      {
        id: "firebase:student-w2",
        email: "estudiante.w2@alumnos.ubiobio.cl",
        name: "Estudiante W2",
        role: "student",
        createdAt: now,
      },
    ])
    .onConflictDoNothing();
  await db
    .insert(secciones)
    .values({
      id: "sec-w2-1",
      asignaturaId: "asig-w2",
      periodoId: "per-w2",
      numeroSeccion: 1,
      docenteId: "firebase:teacher-w2",
      createdAt: now,
    })
    .onConflictDoNothing();
  await db
    .insert(interopResources)
    .values({
      id: "res-w2-1",
      sectionId: "sec-w2-1",
      title: "Laboratorio SCORM",
      kind: "scorm2004",
      fingerprint: "fp-w2-1",
      createdBy: "firebase:teacher-w2",
      createdAt: now,
    })
    .onConflictDoNothing();
}

test("migration 0015 creates all 7 scale indexes in both harness and Drizzle migrator", async () => {
  const ctx = await createIsolatedTestDb();
  try {
    const harnessResult = await ctx.client.execute(
      "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name IS NOT NULL"
    );
    const harnessIndexes = new Map(
      harnessResult.rows.map((row) => [String(row.name), String(row.sql ?? "")])
    );
    for (const name of EXPECTED_SCALE_INDEXES) {
      assert.ok(harnessIndexes.has(name), `harness DB is missing index ${name}`);
    }
    assert.match(
      harnessIndexes.get("idx_grade_audit_aged_ip") ?? "",
      /WHERE.*ip_address.*IS NOT NULL/i
    );
  } finally {
    await ctx.cleanup();
  }

  const journaledClient = createClient({ url: "file::memory:" });
  try {
    await migrate(drizzle(journaledClient), { migrationsFolder: resolve("drizzle") });
    const migratedResult = await journaledClient.execute(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name IS NOT NULL"
    );
    const migratedNames = new Set(migratedResult.rows.map((row) => String(row.name)));
    for (const name of EXPECTED_SCALE_INDEXES) {
      assert.ok(migratedNames.has(name), `Drizzle migrate() DB is missing index ${name}`);
    }
  } finally {
    journaledClient.close();
  }

  const auditIndexes = new Set(
    getTableConfig(gradeAuditLogs).indexes.map((entry) => entry.config.name)
  );
  assert.ok(auditIndexes.has("idx_grade_audit_aged_ip"));
  assert.ok(auditIndexes.has("idx_grade_audit_actor"));
  assert.ok(auditIndexes.has("idx_grade_audit_student"));

  const progressIndexes = new Set(
    getTableConfig(interopProgress).indexes.map((entry) => entry.config.name)
  );
  assert.ok(progressIndexes.has("idx_interop_progress_user"));

  const statementIndexes = new Set(
    getTableConfig(interopStatements).indexes.map((entry) => entry.config.name)
  );
  assert.ok(statementIndexes.has("idx_interop_statements_user"));
});

test("pruneExpiredSessionsBatch and pruneExpiredInteropGrants enforce batch bounds and createSession has no floating prune", async () => {
  await seedAcademicFixture();
  const db = getDb();
  await db.delete(sessions);
  await db.delete(interopGrants);

  const now = Date.now();
  await db.insert(sessions).values([
    {
      tokenHash: "sess-exp-1",
      userId: "firebase:student-w2",
      createdAt: new Date(now - 400_000).toISOString(),
      expiresAt: new Date(now - 300_000).toISOString(),
    },
    {
      tokenHash: "sess-exp-2",
      userId: "firebase:student-w2",
      createdAt: new Date(now - 300_000).toISOString(),
      expiresAt: new Date(now - 200_000).toISOString(),
    },
    {
      tokenHash: "sess-exp-3",
      userId: "firebase:student-w2",
      createdAt: new Date(now - 200_000).toISOString(),
      expiresAt: new Date(now - 100_000).toISOString(),
    },
    {
      tokenHash: "sess-active-1",
      userId: "firebase:student-w2",
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 300_000).toISOString(),
    },
  ]);

  const firstBatch = await pruneExpiredSessionsBatch(2);
  assert.equal(firstBatch, 2);
  const afterFirst = await db.select({ tokenHash: sessions.tokenHash }).from(sessions).limit(10);
  assert.deepEqual(afterFirst.map((row) => row.tokenHash).sort(), ["sess-active-1", "sess-exp-3"]);

  const secondBatch = await pruneExpiredSessions();
  assert.equal(secondBatch, 1);
  const afterSecond = await db.select({ tokenHash: sessions.tokenHash }).from(sessions).limit(10);
  assert.deepEqual(
    afterSecond.map((row) => row.tokenHash),
    ["sess-active-1"]
  );

  await db.insert(interopGrants).values([
    {
      tokenHash: "grant-exp-1",
      registration: "reg-exp-1",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "sess-active-1",
      expiresAt: new Date(now - 300_000).toISOString(),
    },
    {
      tokenHash: "grant-exp-2",
      registration: "reg-exp-2",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "sess-active-1",
      expiresAt: new Date(now - 200_000).toISOString(),
    },
    {
      tokenHash: "grant-exp-3",
      registration: "reg-exp-3",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "sess-active-1",
      expiresAt: new Date(now - 100_000).toISOString(),
    },
    {
      tokenHash: "grant-active-1",
      registration: "reg-active-1",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "sess-active-1",
      expiresAt: new Date(now + 300_000).toISOString(),
    },
  ]);

  const firstGrantBatch = await pruneExpiredInteropGrants(2);
  assert.equal(firstGrantBatch, 2);
  const remainingGrants = await db
    .select({ tokenHash: interopGrants.tokenHash })
    .from(interopGrants)
    .limit(10);
  assert.deepEqual(remainingGrants.map((row) => row.tokenHash).sort(), [
    "grant-active-1",
    "grant-exp-3",
  ]);

  const authSource = await readFile(new URL("../lib/auth.ts", import.meta.url), "utf8");
  const createSessionSlice = authSource.slice(
    authSource.indexOf("export async function createSession"),
    authSource.indexOf("export async function destroySession")
  );
  assert.doesNotMatch(createSessionSlice, /pruneExpiredSessions|Math\.random/);
});

test("GET /api/cron/audit-retention enforces CRON_SECRET and batches aged audit IPs, sessions, and interop grants", async () => {
  await seedAcademicFixture();
  const db = getDb();
  await db.delete(gradeAuditLogs);
  await db.delete(sessions);
  await db.delete(interopGrants);

  process.env.CRON_SECRET = "wave2-cron-secret-value";

  const unauthorizedMissing = await GET_AUDIT_RETENTION(
    new Request("https://ceoubb.com/api/cron/audit-retention")
  );
  assert.equal(unauthorizedMissing.status, 401);

  const unauthorizedWrong = await GET_AUDIT_RETENTION(
    new Request("https://ceoubb.com/api/cron/audit-retention", {
      headers: { Authorization: "Bearer wrong-secret" },
    })
  );
  assert.equal(unauthorizedWrong.status, 401);

  const now = Date.now();
  const agedTimestamp = new Date(now - 1000 * 60 * 60 * 24 * 400).toISOString();
  const recentTimestamp = new Date(now - 1000 * 60 * 60 * 24 * 30).toISOString();

  // 150 aged audit rows (> AUDIT_IP_PURGE_BATCH of 100) + 10 already-null aged rows + 5 recent rows
  const auditRows = [
    ...Array.from({ length: 150 }, (_, index) => ({
      id: `audit-aged-${String(index).padStart(3, "0")}`,
      seccionId: "sec-w2-1",
      evaluacionId: "eval-1",
      studentId: "firebase:student-w2",
      actorId: "firebase:teacher-w2",
      prevScore: 4.0,
      newScore: 5.5,
      timestamp: agedTimestamp,
      ipAddress: "203.0.113.10",
    })),
    ...Array.from({ length: 10 }, (_, index) => ({
      id: `audit-null-${String(index).padStart(2, "0")}`,
      seccionId: "sec-w2-1",
      evaluacionId: "eval-1",
      studentId: "firebase:student-w2",
      actorId: "firebase:teacher-w2",
      prevScore: 5.0,
      newScore: 6.0,
      timestamp: agedTimestamp,
      ipAddress: null,
    })),
    ...Array.from({ length: 5 }, (_, index) => ({
      id: `audit-recent-${String(index).padStart(2, "0")}`,
      seccionId: "sec-w2-1",
      evaluacionId: "eval-2",
      studentId: "firebase:student-w2",
      actorId: "firebase:teacher-w2",
      prevScore: 5.0,
      newScore: 6.5,
      timestamp: recentTimestamp,
      ipAddress: "203.0.113.20",
    })),
  ];
  await db.insert(gradeAuditLogs).values(auditRows);

  await db.insert(sessions).values([
    {
      tokenHash: "cron-sess-exp-1",
      userId: "firebase:student-w2",
      createdAt: agedTimestamp,
      expiresAt: new Date(now - 60_000).toISOString(),
    },
    {
      tokenHash: "cron-sess-exp-2",
      userId: "firebase:student-w2",
      createdAt: agedTimestamp,
      expiresAt: new Date(now - 30_000).toISOString(),
    },
    {
      tokenHash: "cron-sess-exp-3",
      userId: "firebase:student-w2",
      createdAt: agedTimestamp,
      expiresAt: new Date(now - 10_000).toISOString(),
    },
    {
      tokenHash: "cron-sess-active",
      userId: "firebase:student-w2",
      createdAt: recentTimestamp,
      expiresAt: new Date(now + 600_000).toISOString(),
    },
  ]);

  await db.insert(interopGrants).values([
    {
      tokenHash: "cron-grant-exp-1",
      registration: "cron-reg-exp-1",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "cron-sess-active",
      expiresAt: new Date(now - 60_000).toISOString(),
    },
    {
      tokenHash: "cron-grant-exp-2",
      registration: "cron-reg-exp-2",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "cron-sess-active",
      expiresAt: new Date(now - 30_000).toISOString(),
    },
    {
      tokenHash: "cron-grant-active",
      registration: "cron-reg-active",
      userId: "firebase:student-w2",
      resourceId: "res-w2-1",
      kind: "content",
      sessionHash: "cron-sess-active",
      expiresAt: new Date(now + 600_000).toISOString(),
    },
  ]);

  const response = await GET_AUDIT_RETENTION(
    new Request("https://ceoubb.com/api/cron/audit-retention", {
      headers: { Authorization: "Bearer wave2-cron-secret-value" },
    })
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    purged: number;
    pendingAdeccaPurged: number;
    pendingMoodlePurged: number;
    sessionsPurged: number;
    interopGrantsPurged: number;
  };
  assert.deepEqual(body, {
    purged: 150,
    pendingAdeccaPurged: 0,
    pendingMoodlePurged: 0,
    sessionsPurged: 3,
    interopGrantsPurged: 2,
  });

  const remainingWithIp = await db
    .select({ id: gradeAuditLogs.id })
    .from(gradeAuditLogs)
    .where(isNotNull(gradeAuditLogs.ipAddress))
    .limit(200);
  assert.equal(remainingWithIp.length, 5);

  const nullIpRows = await db
    .select({ id: gradeAuditLogs.id })
    .from(gradeAuditLogs)
    .where(isNull(gradeAuditLogs.ipAddress))
    .limit(200);
  assert.equal(nullIpRows.length, 160);

  const activeSessions = await db
    .select({ tokenHash: sessions.tokenHash })
    .from(sessions)
    .limit(10);
  assert.deepEqual(
    activeSessions.map((row) => row.tokenHash),
    ["cron-sess-active"]
  );

  const activeGrants = await db
    .select({ tokenHash: interopGrants.tokenHash })
    .from(interopGrants)
    .limit(10);
  assert.deepEqual(
    activeGrants.map((row) => row.tokenHash),
    ["cron-grant-active"]
  );
});

test("DELETE /api/auth/me nullifies adeccaImports and matriculasPendientes FKs and performs best-effort avatar cleanup", async (t) => {
  await seedAcademicFixture();
  const db = getDb();
  const now = new Date().toISOString();
  const userId = "firebase:delete-me-w2";
  const rawToken = "wave2-delete-me-session-token";
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  await db.insert(users).values({
    id: userId,
    email: "eliminar.w2@alumnos.ubiobio.cl",
    name: "Cuenta Temporal W2",
    role: "student",
    photoUrl:
      "https://firebasestorage.googleapis.com/v0/b/centro-de-estudio-ubb.firebasestorage.app/o/avatars%2Fdelete-me-w2%2Fprofile.webp?alt=media",
    createdAt: now,
  });

  await db.insert(sessions).values({
    tokenHash,
    userId,
    createdAt: now,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });

  await db.insert(adeccaImports).values({
    id: "adecca-imp-w2",
    seccionId: "sec-w2-1",
    fingerprint: "fp-adecca-w2",
    sourceKey: "src-adecca-w2",
    actorId: userId,
    status: "completed",
    sourceFormat: "json",
    sourceFileName: "export.json",
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(matriculasPendientes).values({
    id: "mat-pend-w2",
    seccionId: "sec-w2-1",
    email: "pendiente.w2@alumnos.ubiobio.cl",
    nombre: "Estudiante Pendiente",
    importedBy: userId,
    createdAt: now,
  });

  const deletedAvatarPaths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (new URL(url).origin === "https://oauth2.googleapis.com") {
      return Response.json({ access_token: "synthetic-token", expires_in: 3600 });
    }
    if (url.includes("/storage/v1/b/") && init?.method === "DELETE") {
      deletedAvatarPaths.push(decodeURIComponent(url.split("/o/")[1] ?? ""));
      // Simulate one transient 500 to confirm avatar cleanup is best-effort
      if (url.includes("profile.jpg")) {
        return Response.json({ error: "transient" }, { status: 500 });
      }
      return new Response(null, { status: 204 });
    }
    if (url.includes(":commit")) return Response.json({});
    if (url.includes("accounts:update") || url.includes("accounts:delete")) {
      return Response.json({ error: { message: "USER_NOT_FOUND" } }, { status: 400 });
    }
    return Response.json({ documents: [] });
  });

  const response = await DELETE_ME(
    new Request("https://ceoubb.com/api/auth/me", {
      method: "DELETE",
      headers: {
        Origin: "https://ceoubb.com",
        Cookie: `${SESSION_COOKIE}=${rawToken}`,
      },
    })
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true });

  const remainingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  assert.equal(remainingUser.length, 0);

  const updatedAdecca = await db
    .select({ actorId: adeccaImports.actorId })
    .from(adeccaImports)
    .where(eq(adeccaImports.id, "adecca-imp-w2"))
    .limit(1);
  assert.equal(updatedAdecca[0]?.actorId, null);

  const updatedPending = await db
    .select({ importedBy: matriculasPendientes.importedBy })
    .from(matriculasPendientes)
    .where(eq(matriculasPendientes.id, "mat-pend-w2"))
    .limit(1);
  assert.equal(updatedPending[0]?.importedBy, null);

  assert.deepEqual(deletedAvatarPaths.sort(), [
    "avatars/delete-me-w2/profile.jpg",
    "avatars/delete-me-w2/profile.png",
    "avatars/delete-me-w2/profile.webp",
  ]);
});
