import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, mock, test } from "node:test";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, setDoc, Timestamp } from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

const projectId = "demo-ceoubb-rules";
process.env.FIREBASE_PROJECT_ID = projectId;
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
const { googleKeySet, memoryNamespace, serviceAccountKey, signedIdToken } =
  await import("../../tests/helpers/cloudflare-backend.ts");
process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "service@example.test";
process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = serviceAccountKey;
const { handleBackend, publishScheduledCourseContent } =
  await import("../../cloudflare/backend.ts");

const bucket = `gs://${projectId}.appspot.com`;
const sectionId = "worker-section";
const now = Math.floor(Date.now() / 1000);
const student = "@alumnos.ubiobio.cl";
const teacher = "@ubiobio.cl";
const people = {
  owner: { domain: "@example.test", role: "owner" },
  teacher: { domain: teacher, role: "teacher", section: "teacher" },
  coordinator: { domain: teacher, role: "teacher", section: "coordinator" },
  outsideTeacher: { domain: teacher, role: "teacher" },
  assistant: { domain: student, role: "student", section: "assistant" },
  author: { domain: student, role: "student", section: "student" },
  teammate: { domain: student, role: "student", section: "student" },
  classmate: { domain: student, role: "student", section: "student" },
  outsider: { domain: student, role: "student" },
  external: { domain: "@example.test", role: "student", section: "student" },
  mismatched: { domain: student, role: "teacher", section: "teacher" },
  unverified: { domain: teacher, role: "teacher", section: "teacher", verified: false },
  revoked: { domain: teacher, role: "teacher", section: "teacher", revokedAt: now + 60 },
  renewed: { domain: teacher, role: "teacher", section: "teacher", revokedAt: now - 600 },
  disabled: {
    domain: teacher,
    role: "teacher",
    section: "teacher",
    revokedAt: now - 600,
    blocked: true,
  },
};
const submission = (uid, name) => `courses/${sectionId}/submissions/team/${uid}/${name}`;
const paths = {
  material: `courses/${sectionId}/teacher/guide.pdf`,
  cited: submission("author", "cited.pdf"),
  uncited: submission("author", "draft.pdf"),
};
const files = memoryNamespace();
const env = { FILES: files, CRON_SECRET: "synthetic" };
const pending = [];
const context = { waitUntil: (promise) => pending.push(promise) };
const network = globalThis.fetch;
const delivered = [];
let environment;

function claims(name) {
  const { domain, verified = true } = people[name];
  return { email: name + domain, email_verified: verified, auth_time: now - 10 };
}

function send(name, method, target, { body, headers = {} } = {}) {
  return handleBackend(
    new Request(`https://ceoubb.com${target}`, {
      method,
      body,
      headers: {
        Authorization: `Bearer ${signedIdToken(projectId, { sub: name, ...claims(name) })}`,
        ...headers,
      },
    }),
    env,
    context
  );
}

async function call(name, operation, data) {
  const response = await send(name, "POST", `/api/functions/${operation}`, {
    body: JSON.stringify({ data }),
  });
  return { status: response.status, ...(await response.json()) };
}

function put(name, path, type = "application/pdf") {
  return send(name, "PUT", `/api/files/${path}`, {
    body: new Uint8Array(4),
    headers: { "Content-Type": type, "Content-Length": "4" },
  });
}

async function seed(status = "abierto") {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (admin) => {
    const database = admin.firestore();
    const write = (path, value) => setDoc(doc(database, path), value);
    await Promise.all([
      write(`academicSections/${sectionId}`, { periodoId: "worker-period" }),
      write("academicPeriods/worker-period", { status }),
      ...Object.entries(people).flatMap(([uid, person]) => [
        write(`users/${uid}`, { role: person.role, fcmToken: `token-${uid}` }),
        ...(person.section
          ? [
              write(`enrollments/${uid}/sections/${sectionId}`, {
                role: person.section,
                seccionId: sectionId,
              }),
            ]
          : []),
        ...(person.revokedAt
          ? [
              write(`authRevocations/${uid}`, {
                revokedAt: person.revokedAt,
                ...(person.blocked ? { disabled: true } : {}),
              }),
            ]
          : []),
      ]),
      ...["author", "teammate"].map((uid) =>
        write(`courses/${sectionId}/submissions/team_${uid}`, {
          uid,
          submittedBy: "author",
          storagePath: paths.cited,
        })
      ),
    ]);
  });
}

async function read(path) {
  let snapshot;
  await environment.withSecurityRulesDisabled(async (admin) => {
    snapshot = await getDoc(doc(admin.firestore(), path));
  });
  return snapshot;
}

async function write(path, value) {
  await environment.withSecurityRulesDisabled((admin) =>
    setDoc(doc(admin.firestore(), path), value)
  );
}

async function restoreObjects() {
  await environment.withSecurityRulesDisabled(async (admin) => {
    const storage = admin.storage(bucket);
    await Promise.all(
      Object.values(paths).map((path) =>
        uploadBytes(ref(storage, path), new Uint8Array(4), { contentType: "application/pdf" })
      )
    );
  });
  const metadata = { contentType: "application/pdf", size: 4 };
  await Promise.all(
    Object.values(paths).map((path) => files.put(path, new ArrayBuffer(4), { metadata }))
  );
}

function allowed(operation) {
  return operation.then(
    () => true,
    (cause) => {
      assert.equal(cause.code, "storage/unauthorized", String(cause));
      return false;
    }
  );
}

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: await readFile("firebase/firestore.rules", "utf8"),
    },
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: await readFile("firebase/storage.rules", "utf8"),
    },
  });
  mock.method(globalThis, "fetch", async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);

    if (url.includes("securetoken@system")) return googleKeySet();

    if (url.startsWith("https://oauth2.googleapis.com/")) {
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    }

    if (url.startsWith("https://fcm.googleapis.com/")) {
      const { token } = JSON.parse(init.body).message;
      delivered.push(token);
      return token === "token-classmate"
        ? Response.json(
            { error: { message: "gone", details: [{ errorCode: "UNREGISTERED" }] } },
            { status: 404 }
          )
        : Response.json({ name: "ok" });
    }
    return network(input, init);
  });
});

beforeEach(async () => {
  await seed();
  files.entries.clear();
});

after(async () => {
  mock.restoreAll();
  await environment.cleanup();
});

// Implements: REQ-CF-03, REQ-SEC-02
test("REQ-CF-03 el Worker decide lo mismo que storage.rules", { timeout: 300_000 }, async () => {
  let granted = 0;

  for (const status of ["abierto", "archivado"]) {
    await seed(status);

    for (const name of Object.keys(people)) {
      const storage = environment.authenticatedContext(name, claims(name)).storage(bucket);

      for (const [label, path] of Object.entries(paths)) {
        const isMaterial = label === "material";
        const fresh = isMaterial
          ? `courses/${sectionId}/${name}/new.pdf`
          : submission(label === "cited" ? "author" : name, `new-${label}.pdf`);
        await restoreObjects();
        files.entries.delete(fresh);
        await environment.withSecurityRulesDisabled((admin) =>
          deleteObject(ref(admin.storage(bucket), fresh)).catch(() => undefined)
        );
        const expected = {
          read: await allowed(getBytes(ref(storage, path))),
          write: await allowed(
            uploadBytes(ref(storage, fresh), new Uint8Array(4), { contentType: "application/pdf" })
          ),
          delete: await allowed(deleteObject(ref(storage, path))),
        };
        const statuses = {
          read: (await send(name, "GET", `/api/files/${path}`)).status,
          write: (await put(name, fresh)).status,
          delete: (await send(name, "DELETE", `/api/files/${path}`)).status,
        };

        for (const [action, permitted] of Object.entries(expected)) {
          granted += permitted ? 1 : 0;
          assert.equal(
            statuses[action],
            permitted ? (action === "read" ? 200 : 204) : 403,
            `${name} ${action} ${label} ${status}`
          );
        }
      }
    }
  }
  assert.ok(granted > 20, "La matriz debe ejercitar permisos concedidos.");
});

// Implements: REQ-CF-03
test("REQ-CF-03 acota tipo, tamaño y reemplazo, y descarga sin ejecutar", async () => {
  const path = `courses/${sectionId}/teacher/guide.pdf`;
  assert.equal((await put("teacher", path, "text/html")).status, 400);
  assert.equal((await put("teacher", path, "image/svg+xml")).status, 400);

  for (const length of ["0", "-1", "x", String(25 * 1024 * 1024 + 1)]) {
    const response = await send("teacher", "PUT", `/api/files/${path}`, {
      body: new Uint8Array(4),
      headers: { "Content-Type": "application/pdf", "Content-Length": length },
    });
    assert.equal(response.status, 400, length);
  }
  const custom = encodeURIComponent(JSON.stringify({ sourceSystem: "adecca" }));
  const stored = await send("teacher", "PUT", `/api/files/${path}`, {
    body: new Uint8Array(4),
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": "4",
      "x-file-metadata": custom,
    },
  });
  assert.equal(stored.status, 204);
  const head = await send("author", "HEAD", `/api/files/${path}`);
  assert.deepEqual(JSON.parse(decodeURIComponent(head.headers.get("x-file-metadata"))), {
    size: 4,
    custom: { sourceSystem: "adecca" },
  });
  const download = await send("author", "GET", `/api/files/${path}`);
  assert.equal((await download.arrayBuffer()).byteLength, 4);
  assert.equal(download.headers.get("content-disposition"), "attachment");
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.match(download.headers.get("cache-control"), /private, no-store/);
  assert.equal((await send("author", "GET", `/api/files/${path}x`)).status, 404);

  const work = submission("classmate", "work.pdf");
  assert.equal((await put("classmate", work)).status, 204);
  assert.equal((await put("classmate", work)).status, 403);
});

// Implements: REQ-CF-01, REQ-AUDIT-02
test("REQ-CF-01 guarda libro, notas y auditoría en transacciones REST", async () => {
  const items = [{ id: "ev1", name: "Certamen", weight: 100, date: "" }];
  const gradebook = { courseId: sectionId, items, exemption: null };
  assert.deepEqual(await call("teacher", "saveAuditedGradebook", gradebook), {
    status: 200,
    result: { changedCount: 1 },
  });
  assert.equal((await call("teacher", "saveAuditedGradebook", gradebook)).result.changedCount, 0);
  assert.equal((await call("author", "saveAuditedGradebook", gradebook)).status, 403);
  assert.equal((await call("revoked", "saveAuditedGradebook", gradebook)).status, 401);
  const scores = (score) => ({
    courseId: sectionId,
    rows: ["author", "teammate", "classmate"].map((userId) => ({
      userId,
      scores: { ev1: score },
    })),
  });
  const concurrent = await Promise.all([
    call("teacher", "saveAuditedStudentScores", scores(5.5)),
    call("coordinator", "saveAuditedStudentScores", scores(6.1)),
  ]);
  assert.deepEqual(
    concurrent.map(({ status }) => status),
    [200, 200]
  );
  const grade = await read(`courses/${sectionId}/grades/author`);
  assert.ok([5.5, 6.1].includes(grade.get("scores").ev1));
  assert.ok(grade.get("updatedAt") instanceof Timestamp);
  await environment.withSecurityRulesDisabled(async (admin) => {
    const audit = await getDocs(collection(admin.firestore(), `courses/${sectionId}/gradeAudit`));
    assert.equal(audit.docs.filter((entry) => entry.get("targetType") === "score").length, 6);
  });
  await write("academicPeriods/worker-period", { status: "archivado" });
  assert.equal((await call("teacher", "saveAuditedStudentScores", scores(4))).status, 400);
});

// Implements: REQ-CF-01, REQ-QUIZ-03
test("REQ-CF-01 publica, inicia y corrige un cuestionario sin exponer la pauta", async () => {
  await call("teacher", "saveAuditedGradebook", {
    courseId: sectionId,
    items: [{ id: "ev1", name: "Control", weight: 100, date: "" }],
    exemption: null,
  });
  const published = await call("teacher", "publishQuiz", {
    courseId: sectionId,
    title: "Control",
    description: "",
    durationMinutes: 20,
    gradeItemId: "ev1",
    questions: [
      {
        question: {
          id: "q1",
          title: "Suma",
          prompt: "¿Dos más dos?",
          kind: "single_choice",
          points: 1,
          options: [
            { id: "a", label: "4" },
            { id: "b", label: "5" },
          ],
        },
        answer: {
          questionId: "q1",
          kind: "single_choice",
          correctOptionId: "a",
          feedback: "Bien",
        },
      },
    ],
  });
  assert.equal(published.status, 200, JSON.stringify(published));
  const { quizId } = published.result;
  const catalog = await read(`courses/${sectionId}/meta/quizzes`);
  assert.ok(catalog.get("items")[quizId]);
  assert.ok(!JSON.stringify(catalog.data()).includes("correct"));
  const attempt = { courseId: sectionId, quizId };
  assert.equal((await call("author", "startQuizAttempt", attempt)).result.status, "active");
  assert.equal((await call("author", "startQuizAttempt", attempt)).result.status, "active");
  const draft = `courses/${sectionId}/quizzes/${quizId}/drafts/author`;
  await write(draft, { ...(await read(draft)).data(), answers: { q1: "a" } });
  const submitted = await call("author", "submitQuizAttempt", attempt);
  assert.equal(submitted.result.grade, 7, JSON.stringify(submitted));
  assert.deepEqual((await call("author", "submitQuizAttempt", attempt)).result, submitted.result);
  assert.equal((await read(`courses/${sectionId}/grades/author`)).get("scores").ev1, 7);
  assert.equal((await call("outsider", "startQuizAttempt", attempt)).status, 403);
});

// Implements: REQ-CF-04
test("REQ-CF-04 notifica una vez, sólo al autor del aviso reciente", async () => {
  const post = (createdAt) => ({
    authorId: "teacher",
    title: "Aviso",
    body: "Texto",
    kind: "notice",
    placement: "notice",
    notifyStudents: true,
    createdAt,
  });
  await write(`courses/${sectionId}/posts/recent`, post(Timestamp.now()));
  await write(
    `courses/${sectionId}/posts/old`,
    post(Timestamp.fromMillis(Date.now() - 11 * 60 * 1000))
  );
  const announce = (name, postId) =>
    call(name, "announceCoursePost", { courseId: sectionId, postId });
  assert.equal((await announce("coordinator", "recent")).status, 403);
  assert.equal((await announce("teacher", "old")).status, 403);
  assert.equal((await announce("teacher", "missing")).status, 403);
  assert.equal((await announce("teacher", "recent")).result.accepted, true);
  assert.equal((await announce("teacher", "recent")).result.accepted, false);
  await Promise.all(pending);
  assert.deepEqual(delivered.toSorted(), [
    "token-author",
    "token-classmate",
    "token-external",
    "token-teammate",
  ]);
  assert.equal((await read("users/classmate")).get("fcmToken"), undefined);
  assert.equal((await read("users/author")).get("fcmToken"), "token-author");
});

// Implements: REQ-CF-05, REQ-PAGE-05, REQ-PAGE-06
test("REQ-CF-05 publica lo programado y purga archivos vencidos sin referencias", async () => {
  const due = Timestamp.fromMillis(Date.now() - 1000);
  const expired = Timestamp.fromMillis(Date.now() - 31 * 86_400_000);
  const orphan = `courses/${sectionId}/teacher/orphan.pdf`;
  const shared = `courses/${sectionId}/teacher/shared.pdf`;
  const metadata = { contentType: "application/pdf", size: 4 };
  await files.put(orphan, new ArrayBuffer(4), { metadata });
  await files.put(shared, new ArrayBuffer(4), { metadata });
  await write(`courses/${sectionId}/hiddenItems/item`, {
    title: "Guía",
    hidden: true,
    publishAt: due,
    sectionId: "",
    attachmentPaths: [shared],
  });
  await write(`courses/${sectionId}/trash/entry`, {
    deletedAt: expired,
    attachments: [{ storagePath: orphan }, { storagePath: shared }],
    attachmentPaths: [orphan, shared],
  });
  await publishScheduledCourseContent(env);
  const published = await read(`courses/${sectionId}/posts/item`);
  assert.equal(published.get("hidden"), false);
  assert.equal(published.get("notifyStudents"), false);
  assert.equal((await read(`courses/${sectionId}/hiddenItems/item`)).exists(), false);
  assert.equal((await read(`courses/${sectionId}/trash/entry`)).exists(), false);
  assert.deepEqual([...files.entries.keys()], [shared]);
});
