import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { asignaturas, matriculas, secciones, sectionProfiles, users } from "../db/schema.ts";
import {
  academicPeriodDocumentPath,
  academicSectionDocumentPath,
  enrollmentDocumentPath,
} from "../lib/services/enrollment-projection.ts";
import {
  CourseManagementError,
  createTeacherCourse,
} from "../lib/services/teacher-course-management.ts";
import { createIsolatedTestDb } from "./helpers/db-harness.ts";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_KEY_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const TEACHER = {
  id: "firebase:teacher-wave1",
  email: "docente.wave1@ubiobio.cl",
  name: "Docente Wave 1",
  role: "teacher" as const,
};

const FIXED_NOW = "2026-08-23T12:00:00.000Z";

const BASE_COURSE = {
  code: "440301",
  name: "Mecánica de Fluidos",
  creditsSct: 6,
  departmentId: "dep-ceoubb-general",
  periodId: "2026-2",
  sectionNumber: 1,
  summary: "Fundamentos de hidrostática e hidrodinámica.",
  modality: "presencial",
  room: "Sala F-201",
  tone: "sky",
};

const firestoreCommitBodySchema = z.object({
  writes: z.array(
    z.object({
      update: z.object({
        name: z.string(),
        fields: z.record(z.string(), z.object({ stringValue: z.string() })),
      }),
      updateMask: z.object({
        fieldPaths: z.array(z.string()),
      }),
    })
  ),
});

async function setupMemoryDb() {
  const ctx = await createIsolatedTestDb();
  await ctx.db.insert(users).values({
    ...TEACHER,
    createdAt: "2026-08-23T10:00:00.000Z",
  });
  return ctx;
}

function withServiceAccountEnv(): () => void {
  const originalEmail = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
  const originalKey = process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;
  process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "wave1-test@example.test";
  process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = PRIVATE_KEY_PEM;
  return () => {
    if (originalEmail === undefined) {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
    } else {
      process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = originalEmail;
    }
    if (originalKey === undefined) {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY;
    } else {
      process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = originalKey;
    }
  };
}

test("createTeacherCourse commits academicPeriods, academicSections and enrollments atomically on production path", async (t) => {
  const { db, cleanup } = await setupMemoryDb();
  const restoreEnv = withServiceAccountEnv();
  const commits: Array<z.infer<typeof firestoreCommitBodySchema>> = [];

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-wave1-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      const parsed = firestoreCommitBodySchema.parse(JSON.parse(String(init?.body ?? "{}")));
      commits.push(parsed);
      return Response.json({
        writeResults: parsed.writes.map(() => ({ updateTime: FIXED_NOW })),
      });
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  try {
    const created = await createTeacherCourse(TEACHER, BASE_COURSE, {
      db,
      now: () => new Date(FIXED_NOW),
    });

    assert.equal(created.id, "440301-2026-2-s1");
    assert.equal(commits.length, 1, "expected a single atomic Firestore :commit batch");

    const { writes } = commits[0];
    assert.equal(writes.length, 3);

    const periodPath = academicPeriodDocumentPath("2026-2");
    const sectionPath = academicSectionDocumentPath(created.id);
    const enrollmentPath = enrollmentDocumentPath(TEACHER.id, created.id);

    const byName = new Map(writes.map((write) => [write.update.name, write]));

    const periodWrite = byName.get(periodPath);
    assert.ok(periodWrite, `missing write for ${periodPath}`);
    assert.deepEqual(periodWrite.update.fields, {
      periodoId: { stringValue: "2026-2" },
      status: { stringValue: "abierto" },
      updatedAt: { stringValue: FIXED_NOW },
    });
    assert.deepEqual(periodWrite.updateMask.fieldPaths, ["periodoId", "status", "updatedAt"]);

    const sectionWrite = byName.get(sectionPath);
    assert.ok(sectionWrite, `missing write for ${sectionPath}`);
    assert.deepEqual(sectionWrite.update.fields, {
      seccionId: { stringValue: created.id },
      periodoId: { stringValue: "2026-2" },
    });
    assert.deepEqual(sectionWrite.updateMask.fieldPaths, ["seccionId", "periodoId"]);

    const enrollmentWrite = byName.get(enrollmentPath);
    assert.ok(enrollmentWrite, `missing write for ${enrollmentPath}`);
    assert.deepEqual(enrollmentWrite.update.fields, {
      seccionId: { stringValue: created.id },
      role: { stringValue: "teacher" },
      status: { stringValue: "activa" },
      updatedAt: { stringValue: FIXED_NOW },
    });
    assert.deepEqual(enrollmentWrite.updateMask.fieldPaths, [
      "seccionId",
      "role",
      "status",
      "updatedAt",
    ]);

    assert.equal((await db.select().from(secciones).limit(50)).length, 1);
    assert.equal((await db.select().from(sectionProfiles).limit(50)).length, 1);
    assert.equal((await db.select().from(matriculas).limit(50)).length, 1);
    assert.equal(
      (await db.select().from(asignaturas).where(eq(asignaturas.codigo, BASE_COURSE.code)).limit(5))
        .length,
      1
    );
  } finally {
    restoreEnv();
    await cleanup();
  }
});

test("createTeacherCourse rolls back Turso section and newly created subject when Firestore commit fails", async (t) => {
  const { db, cleanup } = await setupMemoryDb();
  const restoreEnv = withServiceAccountEnv();
  let commitAttempts = 0;

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-wave1-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      commitAttempts += 1;
      return new Response("Firestore unavailable", { status: 500 });
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  try {
    await assert.rejects(
      createTeacherCourse(
        TEACHER,
        { ...BASE_COURSE, code: "440302", name: "Termodinámica" },
        { db, now: () => new Date(FIXED_NOW) }
      ),
      (cause: unknown) =>
        cause instanceof CourseManagementError &&
        cause.code === "PROJECTION_UNAVAILABLE" &&
        cause.status === 503
    );

    assert.equal(commitAttempts, 1);
    assert.equal((await db.select().from(secciones).limit(50)).length, 0);
    assert.equal((await db.select().from(sectionProfiles).limit(50)).length, 0);
    assert.equal((await db.select().from(matriculas).limit(50)).length, 0);
    assert.equal(
      (await db.select().from(asignaturas).where(eq(asignaturas.codigo, "440302")).limit(5)).length,
      0
    );
  } finally {
    restoreEnv();
    await cleanup();
  }
});

test("createTeacherCourse preserves pre-existing subject on rollback when a second section commit fails", async (t) => {
  const { db, cleanup } = await setupMemoryDb();
  const restoreEnv = withServiceAccountEnv();
  let failNextCommit = false;

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "mock-wave1-token", expires_in: 1 });
    }
    if (url.endsWith("/documents:commit")) {
      if (failNextCommit) {
        return new Response("Firestore unavailable", { status: 503 });
      }
      const parsed = firestoreCommitBodySchema.parse(JSON.parse(String(init?.body ?? "{}")));
      return Response.json({
        writeResults: parsed.writes.map(() => ({ updateTime: FIXED_NOW })),
      });
    }
    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  });

  try {
    const first = await createTeacherCourse(
      TEACHER,
      { ...BASE_COURSE, code: "440303", sectionNumber: 1 },
      { db, now: () => new Date(FIXED_NOW) }
    );
    assert.equal(first.id, "440303-2026-2-s1");

    failNextCommit = true;
    await assert.rejects(
      createTeacherCourse(
        TEACHER,
        { ...BASE_COURSE, code: "440303", sectionNumber: 2 },
        { db, now: () => new Date(FIXED_NOW) }
      ),
      (cause: unknown) =>
        cause instanceof CourseManagementError &&
        cause.code === "PROJECTION_UNAVAILABLE" &&
        cause.status === 503
    );

    const sections = await db.select().from(secciones).limit(50);
    assert.deepEqual(
      sections.map((row) => row.id),
      [first.id]
    );
    assert.equal(
      (await db.select().from(asignaturas).where(eq(asignaturas.codigo, "440303")).limit(5)).length,
      1
    );
  } finally {
    restoreEnv();
    await cleanup();
  }
});

test("createTeacherCourse supports injected projectSectionAccess and rolls back Turso when it fails", async (t) => {
  const { db, cleanup } = await setupMemoryDb();
  let fetchCalled = false;

  t.mock.method(globalThis, "fetch", async () => {
    fetchCalled = true;
    return new Response("Should not reach network", { status: 500 });
  });

  const enrollments: Array<{ sectionId: string; userId: string; role: string; status: string }> =
    [];
  const sectionAccessCalls: Array<{
    seccionId: string;
    periodoId: string;
    periodStatus: "abierto" | "cerrado" | "archivado";
  }> = [];

  try {
    const created = await createTeacherCourse(
      TEACHER,
      { ...BASE_COURSE, code: "440304", sectionNumber: 1 },
      {
        db,
        now: () => new Date(FIXED_NOW),
        projectEnrollment: async (sectionId, userId, role, status) => {
          enrollments.push({ sectionId, userId, role, status });
        },
        projectSectionAccess: async (entry) => {
          sectionAccessCalls.push(entry);
        },
      }
    );

    assert.equal(fetchCalled, false);
    assert.deepEqual(enrollments, [
      { sectionId: created.id, userId: TEACHER.id, role: "teacher", status: "activa" },
    ]);
    assert.deepEqual(sectionAccessCalls, [
      { seccionId: created.id, periodoId: "2026-2", periodStatus: "abierto" },
    ]);

    await assert.rejects(
      createTeacherCourse(
        TEACHER,
        { ...BASE_COURSE, code: "440305", sectionNumber: 1 },
        {
          db,
          now: () => new Date(FIXED_NOW),
          projectEnrollment: async () => undefined,
          projectSectionAccess: async () => {
            throw new Error("section projection failed");
          },
        }
      ),
      (cause: unknown) =>
        cause instanceof CourseManagementError &&
        cause.code === "PROJECTION_UNAVAILABLE" &&
        cause.status === 503
    );

    assert.equal(fetchCalled, false);
    assert.equal(
      (await db.select().from(secciones).where(eq(secciones.id, "440305-2026-2-s1")).limit(5))
        .length,
      0
    );
    assert.equal(
      (await db.select().from(asignaturas).where(eq(asignaturas.codigo, "440305")).limit(5)).length,
      0
    );
  } finally {
    await cleanup();
  }
});
