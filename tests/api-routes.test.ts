import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { eq } from "drizzle-orm";
import {
  interopResources,
  matriculas,
  periodos,
  secciones,
  sectionProfiles,
  sessions,
  users,
} from "../db/schema.ts";
import { defaultPreferences } from "../lib/user-profile-contract.ts";
import {
  ACTORS,
  ORIGIN,
  PERIOD_ID,
  SECTION_ID,
  apiRequest,
  mockFirebase,
  openRouteDatabase,
  seedCampus,
  type FirebaseCall,
} from "./helpers/route-harness.ts";

const adminUsers = await import("../app/api/admin/users/route.ts");
const periods = await import("../app/api/admin/periods/route.ts");
const archive = await import("../app/api/admin/periods/[periodId]/archive/route.ts");
const sync = await import("../app/api/admin/periods/[periodId]/sync/route.ts");
const participants = await import("../app/api/sections/[sectionId]/participants/route.ts");
const reconcile = await import("../app/api/sections/[sectionId]/projections/reconcile/route.ts");
const teacherCourses = await import("../app/api/teacher/courses/route.ts");
const teacherCourse = await import("../app/api/teacher/courses/[courseId]/route.ts");
const photo = await import("../app/api/profile/photo/route.ts");
const preferences = await import("../app/api/profile/preferences/route.ts");
const profileSessions = await import("../app/api/profile/sessions/route.ts");
const quizExport = await import("../app/api/courses/[sectionId]/quizzes/[quizId]/qti/route.ts");
const interopResource =
  await import("../app/api/courses/[sectionId]/interop/[resourceId]/route.ts");

const PRIVATE = /^(?:private, )?no-store/;
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16),
]);
let db: Awaited<ReturnType<typeof openRouteDatabase>>;
let cookies: Awaited<ReturnType<typeof seedCampus>>;

before(async () => {
  db = await openRouteDatabase();
  cookies = await seedCampus();
});

after(() => db.$client.close());

async function roleOf(userId: string) {
  const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return row?.role;
}

function patchRole(json: unknown) {
  return adminUsers.PATCH(
    apiRequest("/api/admin/users", { method: "PATCH", cookie: cookies.owner, origin: ORIGIN, json })
  );
}

function listUsers(query: string) {
  return adminUsers.GET(apiRequest(`/api/admin/users${query}`, { cookie: cookies.owner }));
}

// Implements: REQ-SEC-01, REQ-SEC-10
test("cambiar un rango actualiza Turso y lo proyecta a Firestore", async (t) => {
  const firebase = mockFirebase(t);
  const response = await patchRole({ userId: ` ${ACTORS.outsider.id} `, role: "teacher" });
  assert.equal(response.status, 200);
  assert.equal(await roleOf(ACTORS.outsider.id), "teacher");
  const commit = firebase.find(({ url }) => url.endsWith(":commit"));
  assert.match(commit?.body ?? "", /users\/outsider"/);
  assert.match(commit?.body ?? "", /"stringValue":"teacher"/);
  await patchRole({ userId: ACTORS.outsider.id, role: "student" });
});

// Implements: REQ-SEC-01, REQ-SEC-15
test("ningún propietario puede degradarse ni degradar a otro, y el rango no se concede", async (t) => {
  const firebase = mockFirebase(t);
  const secondOwner = { id: "firebase:owner-2", email: "dti@ubiobio.cl", name: "DTI" };
  await db.insert(users).values({ ...secondOwner, role: "owner", createdAt: "2026-03-01" });

  for (const userId of [ACTORS.owner.id, secondOwner.id]) {
    assert.equal((await patchRole({ userId, role: "student" })).status, 400);
    assert.equal(await roleOf(userId), "owner");
  }

  for (const role of ["owner", "admin", "", undefined, null]) {
    assert.equal((await patchRole({ userId: ACTORS.student.id, role })).status, 400);
  }

  for (const payload of [null, [], { role: "teacher" }, { userId: 7, role: "teacher" }]) {
    assert.equal((await patchRole(payload)).status, 400);
  }
  assert.equal((await patchRole({ userId: "firebase:nadie", role: "teacher" })).status, 404);
  assert.equal(await roleOf(ACTORS.student.id), "student");
  assert.equal(firebase.length, 0);
  await db.delete(users).where(eq(users.id, secondOwner.id));
});

// Implements: REQ-SEC-10
test("si Firestore rechaza el rango, Turso vuelve al valor anterior", async (t) => {
  mockFirebase(t, () => new Response("fallo", { status: 500 }));
  const response = await patchRole({ userId: ACTORS.student.id, role: "teacher" });
  assert.equal(response.status, 502);
  assert.equal(await roleOf(ACTORS.student.id), "student");
});

// Implements: REQ-PERF-03, REQ-PERF-04, REQ-SEC-06
test("el listado de cuentas pagina, acota y trata los comodines como texto", async () => {
  const first = await listUsers("?limit=3&page=2");
  assert.match(first.headers.get("cache-control") ?? "", PRIVATE);
  const page = await first.json();
  assert.deepEqual([page.total, page.page, page.totalPages, page.users.length], [4, 2, 2, 1]);
  assert.deepEqual(Object.keys(page.users[0]).sort(), ["createdAt", "email", "id", "name", "role"]);

  for (const [query, count] of [
    ["?limit=0", 1],
    ["?limit=9999&page=-4", 4],
    ["?limit=abc&page=abc", 4],
  ] as const) {
    assert.equal((await (await listUsers(query)).json()).users.length, count, query);
  }

  for (const [search, ids] of [
    ["SOF", [ACTORS.student.id]],
    ["docente@", [ACTORS.teacher.id]],
    ["_", [ACTORS.outsider.id]],
    ["%", []],
    ["\\", []],
  ] as const) {
    const result = await (await listUsers(`?q=${encodeURIComponent(search)}`)).json();
    assert.deepEqual(
      result.users.map(({ id }: { id: string }) => id),
      ids,
      `búsqueda «${search}»`
    );
  }
  const longName = { id: "firebase:largo", email: "largo@ubiobio.cl", name: "n".repeat(100) };
  await db.insert(users).values({ ...longName, role: "teacher", createdAt: "2026-03-01" });
  const truncated = await (await listUsers(`?q=${"n".repeat(500)}`)).json();
  assert.equal(truncated.total, 1);
  await db.delete(users).where(eq(users.id, longName.id));
});

// Implements: REQ-PERF-03
test("las páginas de cuentas siguen el orden del correo y no repiten ni omiten cuentas", async () => {
  const emails = [
    "orden-c@ubiobio.cl",
    "orden-a@ubiobio.cl",
    "orden-d@ubiobio.cl",
    "orden-b@ubiobio.cl",
  ];
  const accounts = emails.map((email, index) => ({
    id: `firebase:orden-${index}`,
    email,
    name: `Cuenta ${index}`,
    role: "teacher" as const,
    createdAt: "2026-03-01",
  }));
  await db.insert(users).values(accounts);

  const listed: string[] = [];

  for (const page of [1, 2]) {
    const result = await (await listUsers(`?q=orden-&limit=2&page=${page}`)).json();
    listed.push(...result.users.map(({ email }: { email: string }) => email));
  }
  assert.deepEqual(listed, emails.toSorted());

  for (const { id } of accounts) {
    await db.delete(users).where(eq(users.id, id));
  }
});

// Implements: REQ-SEC-15, REQ-SEC-17, REQ-SEC-19
test("los cuerpos excesivos responden 413 aunque no declaren su tamaño", async (t) => {
  const firebase = mockFirebase(t);
  const course = { params: Promise.resolve({ courseId: SECTION_ID }) };
  const send = (method: string, cookie: string, size: number) =>
    apiRequest("/api/prueba", { method, cookie, origin: ORIGIN, body: `"${"á".repeat(size)}"` });
  const responses = await Promise.all([
    adminUsers.PATCH(send("PATCH", cookies.owner, 8_192)),
    preferences.PUT(send("PUT", cookies.student, 8_192)),
    profileSessions.DELETE(send("DELETE", cookies.student, 8_192)),
    teacherCourses.POST(send("POST", cookies.teacher, 32_768)),
    teacherCourse.PATCH(send("PATCH", cookies.teacher, 32_768), course),
    reconcile.POST(
      apiRequest("/api/prueba", {
        method: "POST",
        cookie: cookies.teacher,
        origin: ORIGIN,
        headers: { "content-length": "16385" },
      }),
      { params: Promise.resolve({ sectionId: SECTION_ID }) }
    ),
  ]);
  assert.deepEqual(
    responses.map(({ status }) => status),
    responses.map(() => 413)
  );
  assert.equal(firebase.length, 0);
});

// Implements: REQ-PART-01, REQ-PART-02, REQ-SEC-16
test("el directorio entrega la nómina a la sección con búsqueda literal", async () => {
  const context = { params: Promise.resolve({ sectionId: SECTION_ID }) };
  const read = (query: string, cookie: string) =>
    participants.GET(
      apiRequest(`/api/sections/${SECTION_ID}/participants${query}`, { cookie }),
      context
    );
  const response = await read("", cookies.student);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", PRIVATE);
  const directory = await response.json();
  assert.deepEqual(
    directory.items.map(({ id, role }: { id: string; role: string }) => [id, role]),
    [
      [ACTORS.student.id, "student"],
      [ACTORS.teacher.id, "teacher"],
    ]
  );
  assert.equal(directory.counts.student, 1);

  for (const search of ["%", "_"]) {
    const result = await read(`?q=${encodeURIComponent(search)}`, cookies.owner);
    assert.deepEqual((await result.json()).items, [], `búsqueda «${search}»`);
  }
  assert.equal((await read("", cookies.outsider)).status, 403);
  assert.equal((await read("?role=owner", cookies.student)).status, 400);
});

// Implements: REQ-SEC-17
test("sólo el equipo docente de la sección edita la ficha del ramo", async () => {
  const context = { params: Promise.resolve({ courseId: SECTION_ID }) };
  const edit = (cookie: string, json: unknown) =>
    teacherCourse.PATCH(
      apiRequest(`/api/teacher/courses/${SECTION_ID}`, {
        method: "PATCH",
        cookie,
        origin: ORIGIN,
        json,
      }),
      context
    );
  const colleague = { id: "firebase:colega", email: "colega@ubiobio.cl", name: "Colega" };
  await db.insert(users).values({ ...colleague, role: "teacher", createdAt: "2026-03-01" });
  const { createSession } = await import("../lib/auth.ts");
  const colleagueCookie = (await createSession(colleague.id)).split(";")[0];

  assert.ok([403, 404].includes((await edit(colleagueCookie, { room: "Z-9" })).status));
  assert.deepEqual(await db.select().from(sectionProfiles), []);
  const response = await edit(cookies.teacher, { room: "AB-12" });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).course.room, "AB-12");
  await db.delete(users).where(eq(users.id, colleague.id));
});

// Implements: REQ-ARCH-01, REQ-ARCH-06, REQ-ARCH-07
test("archivar un período exige que Firestore lo confirme y puede repetirse", async (t) => {
  let available = false;
  mockFirebase(t, () => (available ? Response.json({}) : new Response("fallo", { status: 500 })));
  const run = (handler: typeof archive.POST, periodId: string) =>
    handler(
      apiRequest(`/api/admin/periods/${encodeURIComponent(periodId)}`, {
        method: "POST",
        cookie: cookies.owner,
        origin: ORIGIN,
      }),
      { params: Promise.resolve({ periodId }) }
    );
  const status = async (id: string = PERIOD_ID) =>
    (await db.select().from(periodos).where(eq(periodos.id, id)))[0].estado;

  assert.equal((await run(archive.POST, PERIOD_ID)).status, 503);
  assert.equal(await status(), "abierto");
  assert.equal((await run(archive.POST, "   ")).status, 400);
  assert.equal((await run(archive.POST, "../2026-1")).status, 400);
  assert.equal((await run(archive.POST, "2099-1")).status, 404);

  available = true;
  assert.equal((await run(sync.POST, PERIOD_ID)).status, 200);
  assert.equal(await status(), "abierto");

  for (const alreadyArchived of [false, true]) {
    const response = await run(archive.POST, ` ${PERIOD_ID} `);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).alreadyArchived, alreadyArchived);
    assert.equal(await status(), "archivado");
  }
  assert.equal(await status("2026-2"), "abierto");
  assert.equal(await db.$count(secciones), 1);
  assert.equal(await db.$count(matriculas), 2);
  const list = await periods.GET(
    apiRequest("/api/admin/periods?limit=0", { cookie: cookies.owner })
  );
  assert.match(list.headers.get("cache-control") ?? "", PRIVATE);
  assert.equal((await list.json()).items.length, 1);
  await db.update(periodos).set({ estado: "abierto" }).where(eq(periodos.id, PERIOD_ID));
});

function sendPhoto(bytes: Uint8Array<ArrayBuffer>, type: string) {
  const body = new FormData();
  body.set("photo", new File([bytes], "foto", { type }));
  return photo.POST(
    apiRequest("/api/profile/photo", {
      method: "POST",
      cookie: cookies.student,
      origin: ORIGIN,
      body,
    })
  );
}

async function storedPhoto() {
  const [row] = await db
    .select({ photoUrl: users.photoUrl })
    .from(users)
    .where(eq(users.id, ACTORS.student.id));
  return row.photoUrl;
}

// Implements: REQ-CFG-02, REQ-SEC-12
test("una foto inválida no llega al almacenamiento ni a la base", async (t) => {
  const firebase = mockFirebase(t);
  const oversized = new Uint8Array(2 * 1024 * 1024 + 1);
  oversized.set(PNG);

  for (const [label, bytes, type] of [
    ["tipo no admitido", new Uint8Array(PNG), "image/gif"],
    ["contenido que no es imagen", new TextEncoder().encode("<script></script>"), "image/png"],
    ["tipo distinto del contenido", new Uint8Array(PNG), "image/webp"],
    ["tamaño excesivo", oversized, "image/png"],
  ] as const) {
    assert.equal((await sendPhoto(bytes, type)).status, 422, label);
  }
  assert.equal(await storedPhoto(), null);
  assert.equal(firebase.length, 0);
});

// Implements: REQ-CFG-02, REQ-CFG-03
test("la foto se guarda bajo el usuario propio y restablecerla limpia los tres registros", async (t) => {
  const firebase = mockFirebase(t);
  const uploaded = await sendPhoto(new Uint8Array(PNG), "image/png");
  assert.equal(uploaded.status, 200);
  assert.match((await storedPhoto()) ?? "", /avatars%2Fstudent%2Fprofile\.png/);
  assert.match(firebase[0].url, /name=avatars%2Fstudent%2Fprofile\.png$/);

  firebase.length = 0;
  const reset = await photo.DELETE(
    apiRequest("/api/profile/photo", { method: "DELETE", cookie: cookies.student, origin: ORIGIN })
  );
  assert.deepEqual(await reset.json(), { photoUrl: null });
  assert.equal(await storedPhoto(), null);
  assert.deepEqual(
    firebase
      .filter(({ method }) => method === "DELETE")
      .map(({ url }) => decodeURIComponent(url.split("/").at(-1) ?? ""))
      .sort(),
    ["jpg", "png", "webp"].map((extension) => `avatars/student/profile.${extension}`)
  );
  assert.match(firebase.at(-1)?.body ?? "", /"photoUrl":\{"nullValue":null\}/);
});

// Implements: REQ-CFG-04, REQ-CFG-05
test("las preferencias inválidas no se guardan y las válidas viajan en un solo commit", async (t) => {
  const firebase = mockFirebase(t);
  const save = (json: unknown) =>
    preferences.PUT(
      apiRequest("/api/profile/preferences", {
        method: "PUT",
        cookie: cookies.student,
        origin: ORIGIN,
        json,
      })
    );
  const valid = defaultPreferences();
  assert.equal((await save({ ...valid, reducedMotion: "sí" })).status, 422);
  assert.equal((await save({ ...valid, role: "owner" })).status, 422);
  assert.equal(firebase.length, 0);

  valid.channels.gradeChanges.push = false;
  const response = await save(valid);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", PRIVATE);
  assert.equal(firebase.length, 1);
  const { writes } = JSON.parse(firebase[0].body);
  assert.deepEqual(
    writes.map(({ update }: { update: { name: string } }) => update.name.split("/documents/")[1]),
    ["users/student/settings/preferences", "users/student"]
  );
  assert.deepEqual(writes[1].updateMask, { fieldPaths: ["pushChannels"] });
  assert.equal(
    writes[1].update.fields.pushChannels.mapValue.fields.gradeChanges.booleanValue,
    false
  );
});

// Implements: REQ-AUTH-08
test("las sesiones se listan sin exponer su hash y una ajena no puede cerrarse", async (t) => {
  const firebase = mockFirebase(t);
  const list = async (cookie: string) => {
    const response = await profileSessions.GET(apiRequest("/api/profile/sessions", { cookie }));
    return (await response.json()).sessions as { id: string; current: boolean }[];
  };
  const close = (id: string) =>
    profileSessions.DELETE(
      apiRequest("/api/profile/sessions", {
        method: "DELETE",
        cookie: cookies.student,
        origin: ORIGIN,
        json: { id },
      })
    );
  const count = async (userId: string) =>
    (await db.select().from(sessions).where(eq(sessions.userId, userId))).length;
  await db.insert(sessions).values({
    tokenHash: "vencida",
    userId: ACTORS.student.id,
    createdAt: "2020-01-01T00:00:00.000Z",
    expiresAt: "2020-01-02T00:00:00.000Z",
  });

  const own = await list(cookies.student);
  assert.deepEqual(
    own.map(({ current }) => current),
    [true]
  );
  const [stored] = await db.select().from(sessions).where(eq(sessions.userId, ACTORS.teacher.id));
  const [foreign] = await list(cookies.teacher);
  assert.notEqual(foreign.id, stored.tokenHash);

  assert.equal((await close("no-es-un-id")).status, 422);
  assert.equal((await close(foreign.id)).status, 403);
  assert.equal(await count(ACTORS.teacher.id), 1);
  assert.equal(firebase.length, 0);

  const closed = await close(own[0].id);
  assert.equal(closed.status, 200);
  assert.match(closed.headers.get("set-cookie") ?? "", /Max-Age=0/);
  assert.equal(await count(ACTORS.student.id), 0);
  assert.ok(firebase.some(({ body }) => body.includes("authRevocations/student")));
  const { createSession } = await import("../lib/auth.ts");
  cookies.student = (await createSession(ACTORS.student.id)).split(";")[0];
});

function firestoreQuiz({ url }: FirebaseCall) {
  const text = (value: string) => ({ stringValue: value });
  const list = (...values: unknown[]) => ({ arrayValue: { values } });
  const map = (fields: Record<string, unknown>) => ({ mapValue: { fields } });
  const question = map({
    id: text("q1"),
    title: text("Suma"),
    prompt: text("2 + 2 = 4"),
    kind: text("true_false"),
    options: list(
      map({ id: text("true"), label: text("Verdadero") }),
      map({ id: text("false"), label: text("Falso") })
    ),
    points: { integerValue: "1" },
  });
  const answer = map({
    questionId: text("q1"),
    kind: text("true_false"),
    acceptedAnswers: list(),
    correctOptionId: text("true"),
    numericalAnswer: { nullValue: null },
    tolerance: { integerValue: "0" },
    feedback: text(""),
  });
  return Response.json({
    fields: url.includes("/quizKeys/") ? { answers: list(answer) } : { questions: list(question) },
  });
}

// Implements: REQ-SEC-18
test("la pauta QTI sale sólo para el equipo docente y con un nombre de archivo seguro", async (t) => {
  const firebase = mockFirebase(t, firestoreQuiz);
  const download = (cookie: string, quizId: string) =>
    quizExport.GET(apiRequest("/api/courses/seccion/quizzes/control/qti", { cookie }), {
      params: Promise.resolve({ sectionId: SECTION_ID, quizId }),
    });
  assert.equal((await download(cookies.student, "control-1")).status, 403);

  for (const quizId of ['x"\r\nSet-Cookie: a=b', "../../grades/student"]) {
    const response = await download(cookies.teacher, quizId);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("content-disposition"), null);
  }
  assert.equal(firebase.length, 0);

  const response = await download(cookies.teacher, "control-1");
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("content-disposition"),
    'attachment; filename="banco-qti-control-1.zip"'
  );
});

// Implements: REQ-SEC-18
test("un identificador hostil guardado no altera la cabecera de descarga del recurso", async (t) => {
  mockFirebase(t, () => new Response("zip"));
  const id = '../r1"; filename="otro.exe\r\nX-Falsa: 1';
  await db.insert(interopResources).values({
    id,
    sectionId: SECTION_ID,
    title: "Objeto",
    kind: "scorm12",
    storagePrefix: "interop/objeto/",
    fingerprint: "f".repeat(64),
    createdAt: "2026-03-01T00:00:00.000Z",
  });
  const response = await interopResource.GET(
    apiRequest("/api/courses/seccion/interop/recurso", { cookie: cookies.student }),
    { params: Promise.resolve({ sectionId: SECTION_ID, resourceId: id }) }
  );
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("content-disposition"),
    'attachment; filename="objeto-r1filenameotroexeX-Falsa1.zip"'
  );
});
