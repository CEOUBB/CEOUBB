import { generateKeyPairSync } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import type { TestContext } from "node:test";
import "./next-resolver.ts";
import { getDb } from "../../db/index.ts";
import * as schema from "../../db/schema.ts";
import { createSession } from "../../lib/auth.ts";

const REPO_ROOT = new URL("../../", import.meta.url);

export const ORIGIN = "https://ceoubb.com";

export async function openRouteDatabase() {
  process.env.TURSO_DATABASE_URL = "file::memory:?cache=shared";
  process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "routes@example.test";
  process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  })
    .privateKey.export({ type: "pkcs8", format: "pem" })
    .toString();
  const db = getDb();
  const directory = new URL("drizzle/", REPO_ROOT);
  const migrations = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();

  for (const migration of migrations) {
    const sql = await readFile(new URL(migration, directory), "utf8");
    await db.$client.executeMultiple(sql.replaceAll("--> statement-breakpoint", ""));
  }
  return db;
}

async function signIn(userId: string): Promise<string> {
  return (await createSession(userId)).split(";")[0];
}

export function apiRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    origin?: string;
    json?: unknown;
    body?: BodyInit;
    headers?: Record<string, string>;
  } = {}
): Request {
  const headers = new Headers(options.headers);
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.origin) headers.set("origin", options.origin);
  if (options.json !== undefined) headers.set("content-type", "application/json");
  return new Request(`${ORIGIN}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.json === undefined ? options.body : JSON.stringify(options.json),
  });
}

export type FirebaseCall = { method: string; url: string; body: string };

export function mockFirebase(
  t: TestContext,
  respond: (call: FirebaseCall) => Response = () => Response.json({})
): FirebaseCall[] {
  const calls: FirebaseCall[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (new URL(url).hostname === "oauth2.googleapis.com") {
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    }
    const call = {
      method: init?.method ?? "GET",
      url,
      body: typeof init?.body === "string" ? init.body : "",
    };
    calls.push(call);
    return respond(call);
  });
  return calls;
}

const CREATED_AT = "2026-03-01T00:00:00.000Z";

export const ACTORS = {
  owner: { id: "firebase:owner", email: "coordinacion@ubiobio.cl", name: "Olga Owner" },
  teacher: { id: "firebase:teacher", email: "docente@ubiobio.cl", name: "Tomás Docente" },
  student: { id: "firebase:student", email: "sofia@alumnos.ubiobio.cl", name: "Sofía Ayala" },
  outsider: { id: "firebase:outsider", email: "omar_x@alumnos.ubiobio.cl", name: "Omar Externo" },
} as const;

export const SECTION_ID = "mat101-2026-1-s1";
export const PERIOD_ID = "2026-1";

export type ActorName = keyof typeof ACTORS;

export async function seedCampus(): Promise<Record<ActorName, string>> {
  const db = getDb();
  await db.insert(schema.users).values([
    { ...ACTORS.owner, role: "owner", createdAt: CREATED_AT },
    { ...ACTORS.teacher, role: "teacher", createdAt: CREATED_AT },
    { ...ACTORS.student, role: "student", createdAt: CREATED_AT },
    { ...ACTORS.outsider, role: "student", createdAt: CREATED_AT },
  ]);
  await db.insert(schema.facultades).values({ id: "fac", nombre: "Ciencias", sede: "Concepcion" });
  await db
    .insert(schema.departamentos)
    .values({ id: "dep", facultadId: "fac", nombre: "Matemática" });
  await db.insert(schema.asignaturas).values({
    id: "asig",
    codigo: "MAT101",
    nombre: "Álgebra",
    creditosSct: 6,
    departamentoId: "dep",
  });
  await db.insert(schema.periodos).values({
    id: PERIOD_ID,
    nombre: "Primer Semestre 2026",
    fechaInicio: "2026-03-01",
    fechaFin: "2026-07-31",
    estado: "abierto",
  });
  await db.insert(schema.secciones).values({
    id: SECTION_ID,
    asignaturaId: "asig",
    periodoId: PERIOD_ID,
    numeroSeccion: 1,
    docenteId: ACTORS.teacher.id,
    createdAt: CREATED_AT,
  });
  await db.insert(schema.matriculas).values(
    (["teacher", "student"] as const).map((role) => ({
      id: `matricula-${role}`,
      seccionId: SECTION_ID,
      usuarioId: ACTORS[role].id,
      rolSeccion: role,
      estado: "activa" as const,
      createdAt: CREATED_AT,
    }))
  );
  return {
    owner: await signIn(ACTORS.owner.id),
    teacher: await signIn(ACTORS.teacher.id),
    student: await signIn(ACTORS.student.id),
    outsider: await signIn(ACTORS.outsider.id),
  };
}
