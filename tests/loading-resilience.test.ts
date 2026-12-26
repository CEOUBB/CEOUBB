import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { eq } from "drizzle-orm";
import { sectionProfiles } from "../db/schema.ts";
import { getServerSessionState } from "../lib/auth.ts";
import { courseToneValue } from "../lib/course-management.ts";
import { commitFirestoreWrites } from "../lib/services/enrollment-projection.ts";
import {
  ACTORS,
  ORIGIN,
  SECTION_ID,
  apiRequest,
  openRouteDatabase,
  seedCampus,
} from "./helpers/route-harness.ts";

const { POST: signIn } = await import("../app/api/auth/firebase/route.ts");

let db: Awaited<ReturnType<typeof openRouteDatabase>>;
let studentToken: string;

before(async () => {
  db = await openRouteDatabase();
  studentToken = (await seedCampus()).student.split("=")[1];
});

after(() => db.$client.close());

// Implements: REQ-PERF-01
test("la sesión trae el tono elegido por el docente y conserva nulo sin perfil", async () => {
  const plain = await getServerSessionState(studentToken);
  assert.deepEqual(
    plain.sections?.map(({ seccionId, tono }) => [seccionId, tono]),
    [[SECTION_ID, null]]
  );

  await db.insert(sectionProfiles).values({
    seccionId: SECTION_ID,
    title: "Álgebra",
    tone: "teal",
    updatedAt: "2026-03-01T00:00:00.000Z",
  });
  const toned = await getServerSessionState(studentToken);
  await db.delete(sectionProfiles).where(eq(sectionProfiles.seccionId, SECTION_ID));
  assert.equal(toned.sections?.[0]?.tono, courseToneValue("teal"));
});

// Implements: REQ-PERF-01
test("abrir el campus cuesta tres consultas: sesión, ramos vigentes y archivados", async (t) => {
  const execute = t.mock.method(db.$client, "execute");
  await getServerSessionState(studentToken);
  assert.equal(execute.mock.callCount(), 3);
});

test("cada llamada a Google durante el ingreso lleva tiempo límite", async (t) => {
  const uid = ACTORS.student.id.replace("firebase:", "");
  const now = Math.floor(Date.now() / 1000);
  const claims = Buffer.from(JSON.stringify({ sub: uid, auth_time: now, iat: now })).toString(
    "base64url"
  );
  const signals = new Map<string, unknown>();
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const { hostname } = new URL(String(input));
    signals.set(hostname, init?.signal);

    if (hostname === "oauth2.googleapis.com") {
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    }

    if (hostname === "identitytoolkit.googleapis.com") {
      return Response.json({
        users: [
          {
            localId: uid,
            email: ACTORS.student.email,
            emailVerified: true,
            displayName: ACTORS.student.name,
          },
        ],
      });
    }
    return new Response(null, { status: 404 });
  });
  const response = await signIn(
    apiRequest("/api/auth/firebase", {
      method: "POST",
      origin: ORIGIN,
      json: { idToken: `cabecera.${claims}.firma` },
    })
  );
  assert.equal(response.status, 200);
  assert.deepEqual([...signals.keys()].sort(), [
    "firestore.googleapis.com",
    "identitytoolkit.googleapis.com",
    "oauth2.googleapis.com",
  ]);

  for (const [hostname, signal] of signals) {
    assert.ok(signal instanceof AbortSignal, `${hostname} no tiene tiempo límite`);
  }
});

test("las escrituras del servidor en Firestore llevan tiempo límite", async (t) => {
  const signals: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
    signals.push(init?.signal);
    return Response.json({ access_token: "synthetic", expires_in: 3600 });
  });
  await commitFirestoreWrites([{ delete: "projects/qa/databases/(default)/documents/users/qa" }]);
  assert.ok(signals.length > 0);
  assert.ok(signals.every((signal) => signal instanceof AbortSignal));
});
