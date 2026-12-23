import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import "./helpers/next-resolver.ts";

type Snapshot = { docs: unknown[]; size?: number; exists: () => boolean };
type Listener = { next: (snapshot: Snapshot) => void; error: (cause: { code: string }) => void };

const listeners = new Map<string, Listener>();
const batches: { date: string }[][] = [];
const firestoreFake = { listeners, batches, offline: false };
Object.assign(globalThis, { firestoreFake });

const TRANSPORT = `
  const fake = globalThis.firestoreFake;
  const { listeners } = fake;
  const path = (_, ...parts) => parts.join("/");
  const sdk = {
    collection: path,
    doc: path,
    query: (...parts) => parts.filter(Boolean).join(""),
    startAfter: (cursor) => "?after=" + cursor.id,
    documentId: () => undefined,
    serverTimestamp: () => 0,
    writeBatch() {
      const rows = [];
      return {
        set: (_, value) => rows.push(value),
        async commit() {
          if (fake.offline) throw { code: "unavailable" };
          fake.batches.push(rows);
        },
      };
    },
    where: () => undefined,
    orderBy: () => undefined,
    limit: () => undefined,
    onSnapshot(key, next, error) {
      listeners.set(key, { next, error });
      return () => listeners.delete(key);
    },
  };
  export const firestore = async () => ({ sdk, db: {} });
  export const currentUser = async () => ({ uid: "sofia", email: "sofia@alumnos.ubiobio.cl" });
  export const isDevOrLocalEnvironment = () => false;
  export const emailOf = (user) => user.email;
  export const authorFields = () => ({});
  export const cloudStorage = () => undefined;
  export const cloudFunctions = () => undefined;
`;
const PROFILE = `
  export const syncProfile = async () => ({ uid: "sofia", email: "sofia@alumnos.ubiobio.cl" });
`;

registerHooks({
  load(url, context, nextLoad) {
    const source = url.endsWith("/lib/firebase/sdk.ts")
      ? TRANSPORT
      : url.endsWith("/lib/firebase/profile.ts")
        ? PROFILE
        : null;

    if (source === null) return nextLoad(url, context);
    return { format: "module", shortCircuit: true, source };
  },
});

const { savePersonalEvent, watchPersonalEvents } = await import("../lib/firebase/calendar.ts");
const { watchCommunications } = await import("../lib/firebase/communications.ts");
const { watchClassroom, watchCourseActivity } = await import("../lib/firebase/posts.ts");

const EMPTY: Snapshot = { docs: [], exists: () => false };

function listener(path: string): Listener {
  const found = listeners.get(path);
  assert.ok(found, `falta la suscripción a ${path}`);
  return found;
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test("la bandeja espera a todas las secciones y no oculta el fallo de una", async () => {
  let ready = false;
  let error = "";
  const stop = watchCommunications(
    [
      { sectionId: "one", role: "student" },
      { sectionId: "two", role: "student" },
    ],
    "student",
    (state) => {
      ready = Boolean(state.ready);
    },
    (message) => {
      error = message;
    }
  );
  await settle();
  const one = listener("courses/one/messageThreads/sofia");
  const two = listener("courses/two/messageThreads/sofia");

  listener("users/sofia/notificationReads").next(EMPTY);
  one.next(EMPTY);
  await settle();
  assert.equal(ready, false);

  two.error({ code: "permission-denied" });
  one.next(EMPTY);
  await settle();
  assert.equal(ready, false);
  assert.notEqual(error, "");

  two.next(EMPTY);
  await settle();
  assert.equal(ready, true);
  assert.equal(error, "");

  stop();
  assert.equal(listeners.size, 0);
});

test("los avisos conservan el error hasta que se recupera cada sección", async () => {
  let ready: boolean | undefined;
  let error = "";
  const stop = watchCourseActivity(
    ["one", "two"],
    (_, value) => {
      ready = value;
    },
    (message) => {
      error = message;
    }
  );
  await settle();
  const one = listener("courses/one/posts");
  const two = listener("courses/two/posts");

  one.next(EMPTY);
  await settle();
  assert.equal(ready, false);

  two.error({ code: "unavailable" });
  one.next(EMPTY);
  await settle();
  assert.equal(ready, false);
  assert.notEqual(error, "");

  two.next(EMPTY);
  await settle();
  assert.equal(ready, true);
  assert.equal(error, "");
  stop();
  assert.equal(listeners.size, 0);
});

test("un fallo al leer la pauta no se presenta como una pauta vacía", async () => {
  const state: { gradebookStatus?: string; gradebook?: unknown[] } = {};
  const stop = watchClassroom(
    "one",
    false,
    false,
    (patch) => Object.assign(state, patch),
    () => undefined
  );
  assert.equal(state.gradebookStatus, "loading");
  await settle();
  const gradebook = listener("courses/one/meta/gradebook");

  gradebook.error({ code: "unavailable" });
  await settle();
  assert.equal(state.gradebookStatus, "error");

  gradebook.next(EMPTY);
  await settle();
  assert.equal(state.gradebookStatus, "ready");
  assert.deepEqual(state.gradebook, []);
  stop();
});

const BLOCK = {
  title: "Estudio",
  detail: "",
  date: "2026-09-15",
  startTime: "14:00",
  endTime: "15:00",
  courseId: null,
  kind: "study" as const,
};

test("el calendario entrega sus páginas juntas cuando supera el límite de una consulta", async () => {
  const updates: number[] = [];
  const page = (first: number, size: number): Snapshot => ({
    docs: Array.from({ length: size }, (_, index) => ({
      id: `b${first + index}`,
      data: () => BLOCK,
    })),
    size,
    exists: () => true,
  });
  const stop = watchPersonalEvents(
    "2026-09-01",
    "2026-09-30",
    (items) => updates.push(items.length),
    assert.fail
  );
  await settle();
  const first = listener("users/sofia/calendar_events");

  first.next(page(0, 200));
  assert.deepEqual(updates, []);
  listener("users/sofia/calendar_events?after=b199").next(page(200, 5));
  assert.deepEqual(updates, [205]);

  first.next(page(0, 3));
  assert.deepEqual(updates, [205, 3]);
  assert.equal(listeners.size, 1);
  stop();
  assert.equal(listeners.size, 0);
});

test("un horario semanal se guarda completo o no se guarda", async () => {
  const weekly = { ...BLOCK, repeatUntil: "2026-09-29" };

  firestoreFake.offline = true;
  await assert.rejects(savePersonalEvent(weekly), /Sin conexión con el servidor/);
  assert.equal(batches.length, 0);

  firestoreFake.offline = false;
  await savePersonalEvent(weekly);
  assert.deepEqual(
    batches.map((rows) => rows.map((row) => row.date)),
    [["2026-09-15", "2026-09-22", "2026-09-29"]]
  );
});
