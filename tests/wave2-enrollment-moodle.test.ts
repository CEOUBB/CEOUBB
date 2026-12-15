import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import type { InArgs, InStatement } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.ts";
import {
  asignaturas,
  departamentos,
  facultades,
  matriculas,
  matriculasPendientes,
  moodleImports,
  pendingMatriculas,
  periodos,
  secciones,
  users,
} from "../db/schema.ts";
import {
  buildEnrollmentMutationPlan,
  classifyEnrollmentRows,
  parseEnrollmentCsv,
} from "../lib/bulk-enrollment.ts";
import {
  applyEnrollmentImport,
  claimPendingEnrollments,
  previewEnrollmentImport,
  reconcileSectionProjections,
} from "../lib/services/bulk-enrollment.ts";
import {
  claimPendingMoodleEnrollments,
  completeMoodleImport,
  reconcileMoodleRoster,
  startMoodleImport,
  writeMoodleImportPosts,
} from "../lib/services/moodle-import.ts";
import { POST as firebaseAuthPost } from "../app/api/auth/firebase/route.ts";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_KEY_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const TEMP_DIR = mkdtempSync(join(tmpdir(), "ceoubb-wave2-enrollment-moodle-"));
const NOW = "2026-08-23T12:00:00.000Z";
const FUTURE_EXPIRY = "2099-12-31T23:59:59.000Z";
const TEST_FINGERPRINT = "a".repeat(64);
const TEST_SOURCE_KEY = "b".repeat(64);

const firestoreCommitSchema = z.object({
  writes: z.array(
    z.object({
      update: z
        .object({
          name: z.string(),
          fields: z.record(z.string(), z.record(z.string(), z.unknown())),
        })
        .optional(),
      delete: z.string().optional(),
    })
  ),
  transaction: z.string().optional(),
});

const firestoreBatchGetSchema = z.object({
  documents: z.array(z.string()),
  transaction: z.string().optional(),
});

const firestoreStringFieldSchema = z.object({
  stringValue: z.string(),
});

const openedClients: Array<{ close: () => void }> = [];
let dbCounter = 0;

after(() => {
  for (const client of openedClients) {
    client.close();
  }
  if (process.platform !== "win32") {
    rmSync(TEMP_DIR, { recursive: true, force: true });
  }
});

async function setupIsolatedDb(label: string) {
  dbCounter += 1;
  const dbPath = join(TEMP_DIR, `${dbCounter}-${label}.db`).replaceAll("\\", "/");
  process.env.TURSO_DATABASE_URL = `file:${dbPath}`;
  const db = getDb();
  openedClients.push(db.$client);

  const migrations = (await readdir(new URL("../drizzle/", import.meta.url)))
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort();
  for (const migration of migrations) {
    const rawSql = await readFile(new URL(`../drizzle/${migration}`, import.meta.url), "utf8");
    await db.$client.executeMultiple(rawSql.replaceAll("--> statement-breakpoint", ""));
  }

  return db;
}

function withServiceAccountEnv(): () => void {
  const previousEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
  const previousKey = process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;
  process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "wave2-test@example.test";
  process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = PRIVATE_KEY_PEM;
  return () => {
    if (previousEmail === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
    else process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = previousEmail;
    if (previousKey === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;
    else process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = previousKey;
  };
}

async function seedBaseAcademicStructure(db: ReturnType<typeof getDb>) {
  await db.insert(users).values([
    {
      id: "firebase:owner-1",
      email: "owner@ubiobio.cl",
      name: "Owner UBB",
      role: "owner",
      createdAt: NOW,
    },
    {
      id: "firebase:teacher-1",
      email: "docente@ubiobio.cl",
      name: "Docente UBB",
      role: "teacher",
      createdAt: NOW,
    },
  ]);
  await db.insert(facultades).values({
    id: "fi",
    nombre: "Facultad de Ingeniería",
    sede: "Concepcion",
  });
  await db.insert(departamentos).values({
    id: "dim",
    facultadId: "fi",
    nombre: "Ingeniería Mecánica",
  });
  await db.insert(asignaturas).values({
    id: "asig-1",
    codigo: "440201",
    nombre: "Estática",
    creditosSct: 6,
    departamentoId: "dim",
  });
  await db
    .insert(periodos)
    .values([
      {
        id: "2026-2",
        nombre: "Segundo semestre 2026",
        fechaInicio: "2026-08-01",
        fechaFin: "2026-12-31",
        estado: "abierto",
      },
      {
        id: "2025-2",
        nombre: "Segundo semestre 2025",
        fechaInicio: "2025-08-01",
        fechaFin: "2025-12-31",
        estado: "archivado",
      },
    ])
    .onConflictDoNothing();
  await db.insert(secciones).values([
    {
      id: "440201-2026-2-1",
      asignaturaId: "asig-1",
      periodoId: "2026-2",
      numeroSeccion: 1,
      docenteId: "firebase:teacher-1",
      createdAt: NOW,
    },
    {
      id: "440201-2026-2-2",
      asignaturaId: "asig-1",
      periodoId: "2026-2",
      numeroSeccion: 2,
      docenteId: "firebase:teacher-1",
      createdAt: NOW,
    },
    {
      id: "440201-2025-2-1",
      asignaturaId: "asig-1",
      periodoId: "2025-2",
      numeroSeccion: 1,
      docenteId: "firebase:teacher-1",
      createdAt: NOW,
    },
  ]);
}

function makeFakeJwt(sub: string, authTime: number) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub, auth_time: authTime })).toString("base64url");
  return `${header}.${payload}.signature`;
}

test("classifyEnrollmentRows preserves active non-student roles as unchanged", () => {
  const parsed = parseEnrollmentCsv(
    [
      "nombre,correo",
      "Ayudante Activo,ayudante@alumnos.ubiobio.cl",
      "Docente Activo,docente.apoyo@alumnos.ubiobio.cl",
      "Coordinador Activo,coordinador@alumnos.ubiobio.cl",
      "Estudiante Retirado,retirado@alumnos.ubiobio.cl",
    ].join("\n")
  );
  const classified = classifyEnrollmentRows(parsed, {
    registeredUsers: [
      { id: "u-asst", email: "ayudante@alumnos.ubiobio.cl" },
      { id: "u-teach", email: "docente.apoyo@alumnos.ubiobio.cl" },
      { id: "u-coord", email: "coordinador@alumnos.ubiobio.cl" },
      { id: "u-ret", email: "retirado@alumnos.ubiobio.cl" },
    ],
    currentEnrollments: [
      { userId: "u-asst", role: "assistant", status: "activa" },
      { userId: "u-teach", role: "teacher", status: "activa" },
      { userId: "u-coord", role: "coordinator", status: "activa" },
      { userId: "u-ret", role: "student", status: "retirada" },
    ],
    pendingEmails: [],
  });

  assert.deepEqual(
    classified.map((row) => row.status),
    ["unchanged", "unchanged", "unchanged", "reactivate"]
  );
  const plan = buildEnrollmentMutationPlan(classified);
  assert.deepEqual(
    plan.enrollments.map((row) => row.userId),
    ["u-ret"]
  );
});

test("bulk CSV import and claimPendingEnrollments preserve active assistant role in Turso and Firestore", async (t) => {
  const db = await setupIsolatedDb("bulk-preserve-assistant");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  await db.insert(users).values([
    {
      id: "firebase:asst-1",
      email: "ayudante@alumnos.ubiobio.cl",
      name: "Ayudante UBB",
      role: "student",
      createdAt: NOW,
    },
    {
      id: "firebase:student-1",
      email: "ana@alumnos.ubiobio.cl",
      name: "Ana Estudiante",
      role: "student",
      createdAt: NOW,
    },
  ]);
  await db.insert(matriculas).values({
    id: "mat-asst-1",
    seccionId: "440201-2026-2-1",
    usuarioId: "firebase:asst-1",
    rolSeccion: "assistant",
    estado: "activa",
    createdAt: NOW,
  });

  const projectedWrites: Array<{ path: string; role: string }> = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      const parsed = firestoreCommitSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      for (const write of parsed.writes) {
        if (write.update) {
          const roleField = firestoreStringFieldSchema.parse(write.update.fields.role);
          projectedWrites.push({ path: write.update.name, role: roleField.stringValue });
        }
      }
      return Response.json({});
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const actor = {
    id: "firebase:teacher-1",
    email: "docente@ubiobio.cl",
    name: "Docente UBB",
    role: "teacher" as const,
  };
  const csv = [
    "nombre;correo",
    "Ayudante UBB;ayudante@alumnos.ubiobio.cl",
    "Ana Estudiante;ana@alumnos.ubiobio.cl",
  ].join("\n");

  const preview = await previewEnrollmentImport(actor, { sectionId: "440201-2026-2-1", csv });
  assert.equal(preview.totals.unchanged, 1);
  assert.equal(preview.totals.activate, 1);
  assert.equal(preview.totals.reactivate, 0);

  const applied = await applyEnrollmentImport(actor, {
    sectionId: "440201-2026-2-1",
    csv,
    fingerprint: preview.fingerprint,
  });
  assert.equal(applied.activated, 1);
  assert.equal(applied.unchanged, 1);
  assert.equal(applied.projectionPending, false);

  const [assistantRow] = await db
    .select()
    .from(matriculas)
    .where(
      and(eq(matriculas.seccionId, "440201-2026-2-1"), eq(matriculas.usuarioId, "firebase:asst-1"))
    )
    .limit(1);
  assert.equal(assistantRow?.rolSeccion, "assistant");
  assert.equal(assistantRow?.estado, "activa");

  const [studentRow] = await db
    .select()
    .from(matriculas)
    .where(
      and(
        eq(matriculas.seccionId, "440201-2026-2-1"),
        eq(matriculas.usuarioId, "firebase:student-1")
      )
    )
    .limit(1);
  assert.equal(studentRow?.rolSeccion, "student");
  assert.equal(
    projectedWrites.some((entry) => entry.path.includes("/enrollments/asst-1/")),
    false,
    "bulk CSV apply must never overwrite assistant Firestore projection with student"
  );
  assert.equal(
    projectedWrites.some(
      (entry) =>
        entry.path.endsWith("/enrollments/student-1/sections/440201-2026-2-1") &&
        entry.role === "student"
    ),
    true
  );

  // Also verify claimPendingEnrollments preserves an existing assistant role.
  projectedWrites.length = 0;
  await db.insert(matriculasPendientes).values({
    id: "pend-asst-1",
    seccionId: "440201-2026-2-1",
    email: "ayudante@alumnos.ubiobio.cl",
    nombre: "Ayudante UBB",
    importedBy: "firebase:teacher-1",
    createdAt: NOW,
  });

  const claimed = await claimPendingEnrollments({
    id: "firebase:asst-1",
    email: "ayudante@alumnos.ubiobio.cl",
  });
  assert.deepEqual(claimed, { claimed: 0, projectionPending: false });

  const [assistantAfterClaim] = await db
    .select()
    .from(matriculas)
    .where(
      and(eq(matriculas.seccionId, "440201-2026-2-1"), eq(matriculas.usuarioId, "firebase:asst-1"))
    )
    .limit(1);
  assert.equal(assistantAfterClaim?.rolSeccion, "assistant");
  assert.equal(projectedWrites.length, 0);
  const remainingPending = await db
    .select()
    .from(matriculasPendientes)
    .where(eq(matriculasPendientes.email, "ayudante@alumnos.ubiobio.cl"))
    .limit(10);
  assert.equal(remainingPending.length, 0);
});

test("claimPendingEnrollments skips archived sections and claims only open sections", async (t) => {
  const db = await setupIsolatedDb("bulk-claim-open-periods");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  await db.insert(users).values({
    id: "firebase:student-2",
    email: "est.archivo@alumnos.ubiobio.cl",
    name: "Estudiante Archivo",
    role: "student",
    createdAt: NOW,
  });
  await db.insert(matriculasPendientes).values([
    {
      id: "pend-archived",
      seccionId: "440201-2025-2-1",
      email: "est.archivo@alumnos.ubiobio.cl",
      nombre: "Estudiante Archivo",
      importedBy: "firebase:teacher-1",
      createdAt: NOW,
    },
    {
      id: "pend-open",
      seccionId: "440201-2026-2-1",
      email: "est.archivo@alumnos.ubiobio.cl",
      nombre: "Estudiante Archivo",
      importedBy: "firebase:teacher-1",
      createdAt: NOW,
    },
  ]);

  const projectedPaths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      const parsed = firestoreCommitSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      for (const write of parsed.writes) {
        if (write.update) projectedPaths.push(write.update.name);
      }
      return Response.json({});
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const result = await claimPendingEnrollments({
    id: "firebase:student-2",
    email: "est.archivo@alumnos.ubiobio.cl",
  });
  assert.deepEqual(result, { claimed: 1, projectionPending: false });

  const enrollments = await db
    .select()
    .from(matriculas)
    .where(eq(matriculas.usuarioId, "firebase:student-2"))
    .limit(10);
  assert.deepEqual(
    enrollments.map((row) => row.seccionId),
    ["440201-2026-2-1"]
  );
  assert.equal(projectedPaths.length, 1);
  assert.match(projectedPaths[0] ?? "", /\/sections\/440201-2026-2-1$/);

  const remainingPending = await db
    .select()
    .from(matriculasPendientes)
    .where(eq(matriculasPendientes.email, "est.archivo@alumnos.ubiobio.cl"))
    .limit(10);
  assert.deepEqual(
    remainingPending.map((row) => row.seccionId),
    ["440201-2025-2-1"]
  );
});

test("reconcileSectionProjections paginates cleanly beyond one page of 200 active enrollments", async (t) => {
  const db = await setupIsolatedDb("bulk-reconcile-pagination");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  const totalActive = 250;
  const studentUsers = Array.from({ length: totalActive + 3 }, (_, index) => {
    const padded = String(index + 1).padStart(3, "0");
    return {
      id: `firebase:stu-${padded}`,
      email: `stu${padded}@alumnos.ubiobio.cl`,
      name: `Estudiante ${padded}`,
      role: "student" as const,
      createdAt: NOW,
    };
  });
  await db.insert(users).values(studentUsers);

  const enrollmentRows = studentUsers.map((student, index) => ({
    id: `mat-pag-${index + 1}`,
    seccionId: "440201-2026-2-1",
    usuarioId: student.id,
    rolSeccion: index === 0 ? ("assistant" as const) : ("student" as const),
    estado: index < totalActive ? ("activa" as const) : ("retirada" as const),
    createdAt: NOW,
  }));
  await db.insert(matriculas).values(enrollmentRows);

  const batchSizes: number[] = [];
  const projectedByPath = new Map<string, string>();
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      const parsed = firestoreCommitSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      batchSizes.push(parsed.writes.length);
      for (const write of parsed.writes) {
        if (write.update) {
          const roleField = firestoreStringFieldSchema.parse(write.update.fields.role);
          projectedByPath.set(write.update.name, roleField.stringValue);
        }
      }
      return Response.json({});
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const teacher = {
    id: "firebase:teacher-1",
    email: "docente@ubiobio.cl",
    name: "Docente UBB",
    role: "teacher" as const,
  };
  const result = await reconcileSectionProjections(teacher, "440201-2026-2-1");

  assert.deepEqual(result, { total: 250, reconciled: 250 });
  assert.deepEqual(batchSizes, [200, 50]);
  assert.equal(projectedByPath.size, 250);
  const assistantEntry = [...projectedByPath.entries()].find(([path]) =>
    path.includes("/enrollments/stu-001/sections/440201-2026-2-1")
  );
  assert.equal(assistantEntry?.[1], "assistant");
  const retiredEntry = [...projectedByPath.keys()].find((path) =>
    path.includes("/enrollments/stu-251/")
  );
  assert.equal(retiredEntry, undefined);
});

test("moodle-import executes zero HTTPS calls inside db.transaction and preserves assistant role in roster reconciliation", async (t) => {
  const db = await setupIsolatedDb("moodle-decoupled-tx");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  await db.insert(users).values([
    {
      id: "firebase:asst-moodle",
      email: "ayudante.moodle@alumnos.ubiobio.cl",
      name: "Ayudante Moodle",
      role: "student",
      createdAt: NOW,
    },
    {
      id: "firebase:stu-moodle",
      email: "estudiante.moodle@alumnos.ubiobio.cl",
      name: "Estudiante Moodle",
      role: "student",
      createdAt: NOW,
    },
  ]);
  await db.insert(matriculas).values({
    id: "mat-moodle-asst",
    seccionId: "440201-2026-2-1",
    usuarioId: "firebase:asst-moodle",
    rolSeccion: "assistant",
    estado: "activa",
    createdAt: NOW,
  });

  let activeTransactions = 0;
  let fetchCalledInsideTx = false;
  const originalTransaction = db.transaction.bind(db);
  t.mock.method(db, "transaction", async (...args: Parameters<typeof db.transaction>) => {
    activeTransactions += 1;
    try {
      return await originalTransaction(...args);
    } finally {
      activeTransactions -= 1;
    }
  });

  const firestoreCommits: Array<z.infer<typeof firestoreCommitSchema>> = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (activeTransactions > 0) {
      fetchCalledInsideTx = true;
    }
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.endsWith(":beginTransaction")) {
      return Response.json({ transaction: "tx-open" });
    }
    if (url.endsWith(":batchGet")) {
      const body = firestoreBatchGetSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      if (body.documents[0]?.includes("/academicSections/")) {
        return Response.json([{ found: { fields: { periodoId: { stringValue: "2026-2" } } } }]);
      }
      return Response.json([{ found: { fields: { status: { stringValue: "abierto" } } } }]);
    }
    if (url.endsWith(":commit")) {
      const parsed = firestoreCommitSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      firestoreCommits.push(parsed);
      return Response.json({});
    }
    if (url.endsWith(":rollback")) {
      return Response.json({});
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const teacher = {
    id: "firebase:teacher-1",
    email: "docente@ubiobio.cl",
    name: "Docente UBB",
    role: "teacher" as const,
  };
  const source = {
    sourceKey: TEST_SOURCE_KEY,
    fingerprint: TEST_FINGERPRINT,
    courseId: "77",
    courseName: "Estática",
    courseShortName: "440201-1",
    moodleVersion: "5.0",
    fileName: "curso.mbz",
  };

  await startMoodleImport(teacher, "440201-2026-2-1", source);
  await writeMoodleImportPosts(teacher, "440201-2026-2-1", TEST_SOURCE_KEY, TEST_FINGERPRINT, [
    {
      sourceId: "module:10",
      title: "Guía 1",
      body: "Contenido base",
      kind: "guide",
      folder: "Unidad 1",
      linkUrl: "",
      dueDate: "",
      storagePath: "",
      fileName: "",
      contentType: "",
      fileSize: 0,
      sourceCreatedAt: NOW,
    },
  ]);

  const roster = await reconcileMoodleRoster("440201-2026-2-1", TEST_FINGERPRINT, [
    {
      sourceUserId: "1",
      email: "ayudante.moodle@alumnos.ubiobio.cl",
      role: "student",
    },
    {
      sourceUserId: "2",
      email: "estudiante.moodle@alumnos.ubiobio.cl",
      role: "student",
    },
    {
      sourceUserId: "3",
      email: "futuro.moodle@alumnos.ubiobio.cl",
      role: "student",
    },
  ]);

  await completeMoodleImport("440201-2026-2-1", {
    status: "completed",
    source,
    destinationSectionId: "440201-2026-2-1",
    contentImported: 1,
    filesImported: 0,
    participantsMatched: roster.matched,
    participantsPending: roster.pending,
    warnings: [],
    finishedAt: NOW,
  });

  assert.equal(fetchCalledInsideTx, false, "zero HTTPS calls may execute inside db.transaction");
  assert.deepEqual(roster, { matched: 1, pending: 1 });

  const [assistantRow] = await db
    .select()
    .from(matriculas)
    .where(
      and(
        eq(matriculas.seccionId, "440201-2026-2-1"),
        eq(matriculas.usuarioId, "firebase:asst-moodle")
      )
    )
    .limit(1);
  assert.equal(assistantRow?.rolSeccion, "assistant");

  const [studentRow] = await db
    .select()
    .from(matriculas)
    .where(
      and(
        eq(matriculas.seccionId, "440201-2026-2-1"),
        eq(matriculas.usuarioId, "firebase:stu-moodle")
      )
    )
    .limit(1);
  assert.equal(studentRow?.rolSeccion, "student");

  const allEnrollmentCommitPaths = firestoreCommits
    .flatMap((commit) => commit.writes)
    .flatMap((write) => (write.update?.name.includes("/enrollments/") ? [write.update.name] : []));
  assert.equal(
    allEnrollmentCommitPaths.some((path) => path.includes("/enrollments/asst-moodle/")),
    false,
    "reconcileMoodleRoster must never project assistant as student"
  );
  assert.equal(
    allEnrollmentCommitPaths.some((path) =>
      path.endsWith("/enrollments/stu-moodle/sections/440201-2026-2-1")
    ),
    true
  );

  const [importRow] = await db
    .select()
    .from(moodleImports)
    .where(eq(moodleImports.seccionId, "440201-2026-2-1"))
    .limit(1);
  assert.equal(importRow?.status, "completed");
});

test("claimPendingMoodleEnrollments retains pending_matriculas on Firestore failure, recovers on retry, and preserves assistant roles", async (t) => {
  const db = await setupIsolatedDb("moodle-claim-retry-assistant");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  await db.insert(users).values({
    id: "firebase:multi-1",
    email: "multi@alumnos.ubiobio.cl",
    name: "Estudiante Multi",
    role: "student",
    createdAt: NOW,
  });
  // Existing assistant in section 1; not enrolled yet in section 2.
  await db.insert(matriculas).values({
    id: "mat-multi-asst",
    seccionId: "440201-2026-2-1",
    usuarioId: "firebase:multi-1",
    rolSeccion: "assistant",
    estado: "activa",
    createdAt: NOW,
  });
  await db.insert(moodleImports).values([
    {
      id: "moodle-imp-1",
      seccionId: "440201-2026-2-1",
      fingerprint: TEST_FINGERPRINT,
      actorId: "firebase:teacher-1",
      status: "completed",
      sourceFileName: "s1.mbz",
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "moodle-imp-2",
      seccionId: "440201-2026-2-2",
      fingerprint: TEST_FINGERPRINT,
      actorId: "firebase:teacher-1",
      status: "completed",
      sourceFileName: "s2.mbz",
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]);
  await db.insert(pendingMatriculas).values([
    {
      id: "pm-1",
      seccionId: "440201-2026-2-1",
      email: "multi@alumnos.ubiobio.cl",
      rolSeccion: "student",
      sourceImportId: "moodle-imp-1",
      expiresAt: FUTURE_EXPIRY,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "pm-2",
      seccionId: "440201-2026-2-2",
      email: "multi@alumnos.ubiobio.cl",
      rolSeccion: "student",
      sourceImportId: "moodle-imp-2",
      expiresAt: FUTURE_EXPIRY,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]);

  let failCommit = true;
  const projectedEnrollmentPaths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.endsWith(":beginTransaction")) {
      return Response.json({ transaction: "tx-claim" });
    }
    if (url.endsWith(":batchGet")) {
      const body = firestoreBatchGetSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      if (body.documents[0]?.includes("/academicSections/")) {
        return Response.json([{ found: { fields: { periodoId: { stringValue: "2026-2" } } } }]);
      }
      return Response.json([{ found: { fields: { status: { stringValue: "abierto" } } } }]);
    }
    if (url.endsWith(":commit")) {
      if (failCommit) {
        return new Response("Firestore unavailable", { status: 503 });
      }
      const parsed = firestoreCommitSchema.parse(JSON.parse(String(init?.body ?? "{}")));
      for (const write of parsed.writes) {
        if (write.update) projectedEnrollmentPaths.push(write.update.name);
      }
      return Response.json({});
    }
    if (url.endsWith(":rollback")) {
      return Response.json({});
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const actor = {
    id: "firebase:multi-1",
    email: "multi@alumnos.ubiobio.cl",
    name: "Estudiante Multi",
    role: "student" as const,
  };

  // First login: Firestore fails transiently -> pending_matriculas MUST remain intact for retry.
  await assert.rejects(() => claimPendingMoodleEnrollments(actor), /período cambió|Reintenta/i);
  const retainedPending = await db
    .select()
    .from(pendingMatriculas)
    .where(eq(pendingMatriculas.email, actor.email))
    .limit(10);
  assert.equal(retainedPending.length, 2);

  // Second login: Firestore recovers -> projection succeeds, pending rows deleted, assistant preserved.
  failCommit = false;
  const claimedCount = await claimPendingMoodleEnrollments(actor);
  assert.equal(claimedCount, 1);

  const [sec1Row] = await db
    .select()
    .from(matriculas)
    .where(and(eq(matriculas.seccionId, "440201-2026-2-1"), eq(matriculas.usuarioId, actor.id)))
    .limit(1);
  assert.equal(sec1Row?.rolSeccion, "assistant");

  const [sec2Row] = await db
    .select()
    .from(matriculas)
    .where(and(eq(matriculas.seccionId, "440201-2026-2-2"), eq(matriculas.usuarioId, actor.id)))
    .limit(1);
  assert.equal(sec2Row?.rolSeccion, "student");
  assert.equal(sec2Row?.estado, "activa");

  assert.equal(
    projectedEnrollmentPaths.some((path) => path.endsWith("/sections/440201-2026-2-1")),
    false,
    "assistant enrollment must not be overwritten in Firestore"
  );
  assert.equal(
    projectedEnrollmentPaths.some((path) => path.endsWith("/sections/440201-2026-2-2")),
    true
  );

  const pendingAfterSuccess = await db
    .select()
    .from(pendingMatriculas)
    .where(eq(pendingMatriculas.email, actor.email))
    .limit(10);
  assert.equal(pendingAfterSuccess.length, 0);
});

test("firebase login skips no-op UPDATE users and skips student-only claims for teachers", async (t) => {
  const db = await setupIsolatedDb("firebase-auth-optimization");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  const executedSql: string[] = [];
  const originalExecute = db.$client.execute.bind(db.$client);
  t.mock.method(db.$client, "execute", async (stmt: InStatement, args?: InArgs) => {
    const queryText = typeof stmt === "string" ? stmt : stmt.sql;
    executedSql.push(queryText);
    return typeof stmt === "string" && args !== undefined
      ? originalExecute(stmt, args)
      : originalExecute(stmt);
  });

  let displayName = "Docente UBB";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.includes("/v1/accounts:lookup")) {
      return Response.json({
        users: [
          {
            localId: "teacher-1",
            email: "docente@ubiobio.cl",
            emailVerified: true,
            displayName,
          },
        ],
      });
    }
    if (url.includes("/authRevocations/")) {
      return new Response("", { status: 404 });
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const makeLoginRequest = () =>
    new Request("https://ceoubb.com/api/auth/firebase", {
      method: "POST",
      headers: {
        origin: "https://ceoubb.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({ idToken: makeFakeJwt("teacher-1", 1_700_000_000) }),
    });

  // Unchanged name for teacher: zero UPDATE users and zero pending-enrollment table queries.
  const firstRes = await firebaseAuthPost(makeLoginRequest());
  assert.equal(firstRes.status, 200);
  assert.equal(
    executedSql.some((query) => /\bupdate\s+"?users"?\b/i.test(query)),
    false,
    "unchanged display name must skip UPDATE users"
  );
  assert.equal(
    executedSql.some((query) =>
      /matriculas_pendientes|pending_matriculas|pending_adecca_matriculas/i.test(query)
    ),
    false,
    "teacher login must skip student-only pending enrollment claims"
  );

  // Changed name: performs UPDATE users once and returns updated name.
  executedSql.length = 0;
  displayName = "Docente Actualizado";
  const secondRes = await firebaseAuthPost(makeLoginRequest());
  assert.equal(secondRes.status, 200);
  const secondPayload = z
    .object({ user: z.object({ name: z.string() }) })
    .parse(await secondRes.json());
  assert.equal(secondPayload.user.name, "Docente Actualizado");
  assert.equal(
    executedSql.some((query) => /\bupdate\s+"?users"?\b/i.test(query)),
    true,
    "changed display name must update users"
  );
});

test("firebase student login runs pending claims in parallel and tolerates individual claim failures", async (t) => {
  const db = await setupIsolatedDb("firebase-auth-student-claims");
  const restoreEnv = withServiceAccountEnv();
  t.after(restoreEnv);
  await seedBaseAcademicStructure(db);

  await db.insert(matriculasPendientes).values({
    id: "pend-bulk-login",
    seccionId: "440201-2026-2-1",
    email: "nuevo.login@alumnos.ubiobio.cl",
    nombre: "Nuevo Login",
    importedBy: "firebase:teacher-1",
    createdAt: NOW,
  });
  await db.insert(moodleImports).values({
    id: "moodle-imp-login",
    seccionId: "440201-2026-2-2",
    fingerprint: TEST_FINGERPRINT,
    actorId: "firebase:teacher-1",
    status: "completed",
    sourceFileName: "login.mbz",
    createdAt: NOW,
    updatedAt: NOW,
  });
  await db.insert(pendingMatriculas).values({
    id: "pend-moodle-login",
    seccionId: "440201-2026-2-2",
    email: "nuevo.login@alumnos.ubiobio.cl",
    rolSeccion: "student",
    sourceImportId: "moodle-imp-login",
    expiresAt: FUTURE_EXPIRY,
    createdAt: NOW,
    updatedAt: NOW,
  });

  const loggedErrors: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    loggedErrors.push(args);
  });

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-token", expires_in: 1 });
    }
    if (url.includes("/v1/accounts:lookup")) {
      return Response.json({
        users: [
          {
            localId: "student-login-1",
            email: "nuevo.login@alumnos.ubiobio.cl",
            emailVerified: true,
            displayName: "Nuevo Login",
          },
        ],
      });
    }
    if (url.includes("/authRevocations/")) {
      return new Response("", { status: 404 });
    }
    // Bulk projection succeeds via /documents:commit while Moodle's :beginTransaction fails.
    if (url.endsWith("/documents:commit")) {
      return Response.json({});
    }
    if (url.endsWith(":beginTransaction")) {
      return new Response("Transient Firestore error", { status: 503 });
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  const response = await firebaseAuthPost(
    new Request("https://ceoubb.com/api/auth/firebase", {
      method: "POST",
      headers: {
        origin: "https://ceoubb.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({ idToken: makeFakeJwt("student-login-1", 1_700_000_000) }),
    })
  );

  assert.equal(response.status, 200);
  const payload = z
    .object({
      sectionIds: z.array(z.string()),
    })
    .parse(await response.json());
  assert.equal(payload.sectionIds.includes("440201-2026-2-1"), true);
  assert.equal(payload.sectionIds.includes("440201-2026-2-2"), true);
  // Bulk pending row was deleted after succeeding, while Moodle pending row was retained after failure.
  const bulkPending = await db
    .select()
    .from(matriculasPendientes)
    .where(eq(matriculasPendientes.email, "nuevo.login@alumnos.ubiobio.cl"))
    .limit(10);
  assert.equal(bulkPending.length, 0);
  const moodlePending = await db
    .select()
    .from(pendingMatriculas)
    .where(eq(pendingMatriculas.email, "nuevo.login@alumnos.ubiobio.cl"))
    .limit(10);
  assert.equal(moodlePending.length, 1);
  assert.equal(
    loggedErrors.some((entry) => entry[0] === "[Moodle Pending Enrollment]:"),
    true
  );
});
