import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { getDb } from "../db/index.ts";
import { sessions, users } from "../db/schema.ts";
import { pruneExpiredSessions, publicUser } from "../lib/auth.ts";

test("REQ-PERF-01: sessions table defines idx_sessions_user_id index on userId", async () => {
  const config = getTableConfig(sessions);
  const userIndex = config.indexes.find((idx) => idx.config.name === "idx_sessions_user_id");
  assert.ok(userIndex, "sessions table must have idx_sessions_user_id index");
  assert.equal(userIndex.config.name, "idx_sessions_user_id");
  assert.equal(userIndex.config.unique, false);

  const schemaSource = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  assert.match(schemaSource, /Implements:\s*REQ-PERF-01/);
  assert.match(schemaSource, /index\("idx_sessions_user_id"\)\.on\(table\.userId\)/);

  const migration = await readFile(
    new URL("../drizzle/0003_stormy_mach_iv.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /CREATE INDEX `idx_sessions_user_id` ON `sessions` \(`user_id`\);/);
});

test("REQ-PERF-02: pruneExpiredSessions removes expired sessions and preserves active ones", async () => {
  const authSource = await readFile(new URL("../lib/auth.ts", import.meta.url), "utf8");
  assert.match(authSource, /Implements:\s*REQ-PERF-02/);
  assert.match(authSource, /export async function pruneExpiredSessions\(\)/);
  assert.match(authSource, /lte\(sessions\.expiresAt,\s*now\)/);

  assert.equal(typeof pruneExpiredSessions, "function");

  // Functional test against in-memory libSQL instance
  const originalUrl = process.env.TURSO_DATABASE_URL;
  try {
    process.env.TURSO_DATABASE_URL = "file::memory:";
    const db = getDb();
    await db.run(
      sql`CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY NOT NULL, email text NOT NULL, name text NOT NULL, role text NOT NULL, photo_url text, created_at text NOT NULL);`
    );
    await db.run(
      sql`CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY NOT NULL, user_id text NOT NULL, expires_at text NOT NULL, created_at text NOT NULL);`
    );

    // Clean up any test records
    await db.delete(sessions);
    await db.delete(users);

    const now = Date.now();
    await db.insert(users).values({
      id: "u-test-prune",
      email: "test@ubiobio.cl",
      name: "Docente Test",
      role: "teacher",
      createdAt: new Date(now).toISOString(),
    });

    // 2 expired sessions, 1 active session
    await db.insert(sessions).values([
      {
        tokenHash: "expired-1",
        userId: "u-test-prune",
        createdAt: new Date(now - 100000).toISOString(),
        expiresAt: new Date(now - 50000).toISOString(),
      },
      {
        tokenHash: "expired-2",
        userId: "u-test-prune",
        createdAt: new Date(now - 80000).toISOString(),
        expiresAt: new Date(now - 1000).toISOString(),
      },
      {
        tokenHash: "active-1",
        userId: "u-test-prune",
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 100000).toISOString(),
      },
    ]);

    const prunedCount = await pruneExpiredSessions();
    assert.equal(prunedCount, 2, "must report 2 expired sessions deleted");

    const remainingSessions = await db.select().from(sessions).limit(100);
    assert.equal(remainingSessions.length, 1, "only active session should remain");
    assert.equal(remainingSessions[0]?.tokenHash, "active-1");
  } finally {
    if (originalUrl !== undefined) {
      process.env.TURSO_DATABASE_URL = originalUrl;
    } else {
      delete process.env.TURSO_DATABASE_URL;
    }
  }
});

test("REQ-PERF-05: AdminView and portal-utils client contract verification", async () => {
  const portalUtilsSource = await readFile(
    new URL("../lib/portal-utils.ts", import.meta.url),
    "utf8"
  );
  assert.match(portalUtilsSource, /export async function loadAdminUsers/);
  assert.match(portalUtilsSource, /AdminUsersResponse/);
  assert.match(portalUtilsSource, /\/api\/admin\/users\?page=\$\{page\}&limit=\$\{limit\}&q=/);

  const adminViewSource = await readFile(
    new URL("../app/views/AdminView.tsx", import.meta.url),
    "utf8"
  );
  assert.match(adminViewSource, /Implements:\s*REQ-PERF-05/);
  assert.match(adminViewSource, /searchQuery/);
  assert.match(adminViewSource, /admin-search-input/);
  assert.match(adminViewSource, /admin-pagination/);
  assert.match(adminViewSource, /Página/);
  assert.match(adminViewSource, /Anterior/);
  assert.match(adminViewSource, /Siguiente/);
});

test("REQ-ACCESS-04: Dual-store user role mutation contract (Turso + Firestore projection)", async () => {
  const profileSource = await readFile(
    new URL("../lib/firebase/profile.ts", import.meta.url),
    "utf8"
  );
  assert.match(profileSource, /Implements:\s*REQ-ACCESS-04/);
  assert.match(profileSource, /export async function updateRemoteUserRole/);
  assert.match(profileSource, /profileRef/);
  assert.match(profileSource, /merge:\s*true/);

  const adminViewSource = await readFile(
    new URL("../app/views/AdminView.tsx", import.meta.url),
    "utf8"
  );
  assert.match(adminViewSource, /updateRemoteUserRole/);
  assert.match(adminViewSource, /Dual-store sync/);

  const rulesSource = await readFile(
    new URL("../firebase/firestore.rules", import.meta.url),
    "utf8"
  );
  assert.match(rulesSource, /isOwner\(\)\s*\|\|\s*signedIn\(\)/);
  assert.match(rulesSource, /match \/users\/\{userId\}/);
});

test("publicUser maps user attributes into PublicUser and omits non-public fields like carrera", () => {
  const fullUser = {
    id: "usr-123",
    email: "estudiante@alumnos.ubiobio.cl",
    name: "María González",
    role: "student" as const,
    carrera: "Ingeniería Civil Informática",
    internalNotes: "Estudiante regular",
  };

  const mapped = publicUser(fullUser);

  // La foto propia sí es pública: el avatar la necesita en cliente. La carrera
  // y las notas internas siguen fuera del contrato.
  assert.deepEqual(mapped, {
    id: "usr-123",
    email: "estudiante@alumnos.ubiobio.cl",
    name: "María González",
    role: "student",
    photoUrl: null,
  });
  assert.equal("carrera" in mapped, false);
  assert.equal("internalNotes" in (mapped as Record<string, unknown>), false);
  assert.equal(
    publicUser({ ...fullUser, photoUrl: "https://ejemplo/avatar.png" }).photoUrl,
    "https://ejemplo/avatar.png"
  );
});

test("publicUser handles all account roles (student, teacher, owner)", () => {
  const roles = ["student", "teacher", "owner"] as const;
  for (const role of roles) {
    const user = {
      id: `usr-${role}`,
      email: `${role}@ubiobio.cl`,
      name: `Usuario ${role}`,
      role,
    };
    const mapped = publicUser(user);
    assert.equal(mapped.role, role);
    assert.equal(mapped.id, user.id);
    assert.equal(mapped.email, user.email);
    assert.equal(mapped.name, user.name);
  }
});

test("publicUser creates a new object reference without mutating the source", () => {
  const user = {
    id: "usr-ref",
    email: "test@ubiobio.cl",
    name: "Test Reference",
    role: "teacher" as const,
    carrera: null,
  };
  const mapped = publicUser(user);
  assert.notEqual(mapped, user as unknown as ReturnType<typeof publicUser>);
});
