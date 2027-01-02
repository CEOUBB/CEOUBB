import assert from "node:assert/strict";
import { beforeEach, test, type TestContext } from "node:test";
import { eq, sql } from "drizzle-orm";
import { createFakeAdecca, FAKE_ADECCA_FILE, FAKE_ADECCA_PASSWORD } from "../qa/fake-adecca.ts";
import { QA_USERS } from "../qa/fixtures.ts";
import { ADECCA_CONSENT_VERSION } from "../lib/adecca/live-contract.ts";
import { ORIGIN, apiRequest, openRouteDatabase } from "./helpers/route-harness.ts";

process.env.ADECCA_SESSION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.NEXT_PUBLIC_CEOUBB_ADECCA = "enabled";
const db = await openRouteDatabase();
const schema = await import("../db/schema.ts");
const { createSession } = await import("../lib/auth.ts");
const google = await import("../app/api/auth/firebase/route.ts");
const signIn = await import("../app/api/auth/adecca/route.ts");
const connection = await import("../app/api/adecca/connection/route.ts");
const courses = await import("../app/api/adecca/courses/route.ts");
const course = await import("../app/api/adecca/courses/[courseId]/route.ts");
const modules = await import("../app/api/adecca/courses/[courseId]/modules/[moduleId]/route.ts");
const files = await import("../app/api/adecca/files/[fileId]/route.ts");
const account = await import("../app/api/auth/me/route.ts");
const { purgeAdeccaSecrets } = await import("../lib/services/adecca-connection.ts");

const EXTERNAL_OWNER = {
  id: "firebase:externa",
  email: "propietaria.externa@example.test",
  name: "Propietaria externa",
  role: "owner",
} as const;
const NEW_STUDENT = "qa.nueva@alumnos.ubiobio.cl";
const { student, teacher, owner, assistant, outsider } = QA_USERS;

type Identity = { email: string; emailVerified: boolean; disabled?: boolean; displayName?: string };
type Person = Pick<typeof schema.users.$inferInsert, "id" | "email" | "name" | "role">;
type Handler = (request: never, context: never) => Promise<Response>;

beforeEach(async () => {
  await db.delete(schema.adeccaFiles);
  await db.delete(schema.adeccaCourses);
  await db.delete(schema.adeccaAccounts);
  await db.delete(schema.adeccaLoginAttempts);
  await db.delete(schema.sessions);
  await db.delete(schema.users);
  process.env.NEXT_PUBLIC_CEOUBB_ADECCA = "enabled";
  process.env.ADECCA_SESSION_KEY = Buffer.alloc(32, 7).toString("base64");
});

const jwt = (claims: object) =>
  `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.firma`;

function world(t: TestContext) {
  const adecca = createFakeAdecca();
  const identities = new Map<string, Identity>();
  const logs: string[] = [];
  let created = 0;
  t.mock.method(console, "error", (...values: unknown[]) => {
    logs.push(values.map(String).join(" "));
  });
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.origin === "https://adecca.ubiobio.cl") {
      if (!adecca.state.down) return adecca.handle(request);
      throw new TypeError("fetch failed", {
        cause: Object.assign(new Error(), { code: "ECONNRESET" }),
      });
    }

    if (url.hostname === "oauth2.googleapis.com")
      return Response.json({ access_token: "sintético", expires_in: 3600 });

    if (url.hostname === "firestore.googleapis.com")
      return url.pathname.includes("/authRevocations/")
        ? Response.json({}, { status: 404 })
        : Response.json({});
    assert.equal(url.hostname, "identitytoolkit.googleapis.com");
    const body = await request.json();

    if (url.pathname.endsWith("accounts:lookup")) {
      const uid = body.idToken
        ? JSON.parse(Buffer.from(body.idToken.split(".")[1], "base64url").toString()).sub
        : [...identities].find(([, { email }]) => email === body.email[0])?.[0];
      const identity = identities.get(uid);
      return Response.json(identity ? { users: [{ localId: uid, ...identity }] } : {});
    }

    if (url.pathname.endsWith("/accounts")) {
      if ([...identities.values()].some(({ email }) => email === body.email))
        return Response.json({ error: { message: "EMAIL_EXISTS" } }, { status: 400 });
      const { localId = `uid-${++created}`, ...identity } = body;
      identities.set(localId, identity);
      return Response.json({ localId });
    }

    if (url.pathname.endsWith("accounts:delete")) identities.delete(body.localId);
    return Response.json({});
  });
  return { adecca, identities, logs };
}

async function call(
  handler: unknown,
  options: {
    cookie?: string;
    json?: unknown;
    method?: string;
    params?: Record<string, string>;
    address?: string;
    origin?: string;
  } = {}
) {
  const request = apiRequest("/api/adecca", {
    method: options.method ?? "POST",
    cookie: options.cookie,
    origin: options.origin ?? ORIGIN,
    json: options.json,
    headers: { "cf-connecting-ip": options.address ?? "203.0.113.5" },
  });
  return (handler as Handler)(
    request as never,
    { params: Promise.resolve(options.params ?? {}) } as never
  );
}

const credentials = (identifier: string, password = FAKE_ADECCA_PASSWORD) => ({
  identifier,
  password,
  consentVersion: ADECCA_CONSENT_VERSION,
});
const adeccaLogin = (identifier: string, password?: string, address?: string) =>
  call(signIn.POST, { json: credentials(identifier, password), address });
const connect = (cookie: string, identifier: string, password?: string) =>
  call(connection.POST, { cookie, json: credentials(identifier, password) });
const disconnect = (cookie: string) => call(connection.DELETE, { cookie, method: "DELETE" });
const status = async (cookie: string) =>
  (await call(connection.GET, { cookie, method: "GET" })).json();
const syncCourses = (cookie: string) => call(courses.POST, { cookie });
const readCourse = (cookie: string | undefined, courseId: string) =>
  call(course.GET, { cookie, method: "GET", params: { courseId } });
const syncCourse = (cookie: string, courseId: string) =>
  call(course.POST, { cookie, params: { courseId } });
const openModule = (cookie: string, courseId: string, moduleId: string) =>
  call(modules.POST, { cookie, params: { courseId, moduleId } });
const download = (cookie: string, fileId: string) =>
  call(files.GET, { cookie, method: "GET", params: { fileId } });
const googleLogin = (uid: string) =>
  call(google.POST, {
    json: { idToken: jwt({ sub: uid, auth_time: Math.floor(Date.now() / 1000) }) },
  });
const sessionCookie = (response: Response) => response.headers.get("set-cookie")!.split(";")[0]!;

async function existing({ id, email, name, role }: Person) {
  await db
    .insert(schema.users)
    .values({ id, email, name, role, createdAt: "2026-03-01T00:00:00.000Z" });
  return (await createSession(id)).split(";")[0]!;
}

async function rejected(response: Response, code: string, httpStatus: number) {
  const body = await response.json();
  assert.equal(body.code, code);
  assert.equal(response.status, httpStatus);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
}

async function tokenClaims(response: Response) {
  assert.equal(response.status, 200);
  const { customToken } = await response.json();
  return JSON.parse(Buffer.from(customToken.split(".")[1], "base64url").toString());
}

const accounts = () => db.select().from(schema.adeccaAccounts).limit(10);
const people = () => db.select().from(schema.users).limit(20);
const storedCourses = () => db.select().from(schema.adeccaCourses).limit(1);
const storedFiles = () => db.select().from(schema.adeccaFiles).limit(1);

async function openFirstFile(cookie: string) {
  const { courses: list } = await status(cookie);
  const courseId = list[0].id as string;
  assert.equal((await syncCourse(cookie, courseId)).status, 200);
  const content = await openModule(cookie, courseId, "601");
  assert.equal(content.status, 200);
  const body = await content.json();
  return { courseId, fileId: body.files["601"][0].id as string, body: JSON.stringify(body) };
}

test("REQ-ADECCA-22: ADECCA primero y Google después abren la misma cuenta", async (t) => {
  const { identities } = world(t);
  const claims = await tokenClaims(await adeccaLogin("qa.nueva"));
  assert.ok(claims.exp - claims.iat <= 300);
  assert.equal(claims.iss, claims.sub);
  assert.deepEqual(identities.get(claims.uid), {
    email: NEW_STUDENT,
    emailVerified: true,
    displayName: "Estudiante nueva QA",
  });
  const response = await googleLogin(claims.uid);
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.id, `firebase:${claims.uid}`);
  assert.equal(user.role, "student");
  assert.equal((await people()).length, 1);
  assert.equal(identities.size, 1);
  assert.equal((await status(sessionCookie(response))).state, "connected");
});

test("REQ-ADECCA-22: Google primero y ADECCA después abren la misma cuenta", async (t) => {
  const { identities } = world(t);
  identities.set("google-uid", { email: NEW_STUDENT, emailVerified: true });
  assert.equal((await googleLogin("google-uid")).status, 200);
  assert.equal((await tokenClaims(await adeccaLogin("qa.nueva"))).uid, "google-uid");
  assert.deepEqual(
    (await people()).map(({ id }) => id),
    ["firebase:google-uid"]
  );
  assert.equal(identities.size, 1);
});

test("REQ-ADECCA-22: recrea la identidad Firebase con el uid de la cuenta existente", async (t) => {
  const { identities } = world(t);
  await existing(student);
  assert.equal((await tokenClaims(await adeccaLogin("qa.estudiante"))).uid, student.uid);
  assert.ok(identities.has(student.uid));
});

test("REQ-ADECCA-22: dos primeros ingresos simultáneos no duplican la cuenta", async (t) => {
  const { identities } = world(t);
  const responses = await Promise.all([adeccaLogin("qa.nueva"), adeccaLogin("qa.nueva")]);
  const [first, second] = await Promise.all(responses.map(tokenClaims));
  assert.equal(first.uid, second.uid);
  const sessions = await Promise.all([googleLogin(first.uid), googleLogin(first.uid)]);
  assert.deepEqual(
    sessions.map((response) => response.status),
    [200, 200]
  );
  assert.equal((await people()).length, 1);
  assert.equal((await accounts()).length, 1);
  assert.equal(identities.size, 1);
});

test("REQ-ADECCA-22: dos primeros ingresos simultáneos con Google abren una cuenta", async (t) => {
  const { identities } = world(t);
  identities.set("google-uid", { email: NEW_STUDENT, emailVerified: true });
  const responses = await Promise.all([googleLogin("google-uid"), googleLogin("google-uid")]);
  assert.deepEqual(
    responses.map((response) => response.status),
    [200, 200]
  );
  assert.equal((await people()).length, 1);
});

test("REQ-ADECCA-22: el ingreso rechaza docentes, administración y correos ausentes", async (t) => {
  const { adecca, identities } = world(t);
  await rejected(await adeccaLogin("qa.docente"), "email-not-student", 403);
  await rejected(await adeccaLogin("qa.admin"), "email-not-student", 403);
  await rejected(await adeccaLogin("qa.sincorreo"), "email-missing", 409);
  await existing({ ...student, role: "owner" });
  await rejected(await adeccaLogin("qa.estudiante"), "account-not-allowed", 403);
  assert.equal(identities.size, 0);
  assert.equal((await accounts()).length, 0);
  const logouts = adecca.state.requests.filter((route) => route === "GET /session/logout");
  assert.equal(logouts.length, 4);
});

test("REQ-ADECCA-22: una identidad sin verificar o deshabilitada no se abre", async (t) => {
  const { identities } = world(t);
  identities.set("previa", { email: NEW_STUDENT, emailVerified: false });
  await rejected(await adeccaLogin("qa.nueva"), "account-unverified", 409);
  identities.set("previa", { email: NEW_STUDENT, emailVerified: true, disabled: true });
  await rejected(await adeccaLogin("qa.nueva"), "account-not-allowed", 403);
  assert.equal((await people()).length, 0);
});

test("REQ-ADECCA-22: el vínculo es único en ambos sentidos", async (t) => {
  world(t);
  const studentCookie = await existing(student);
  const outsiderCookie = await existing(outsider);
  assert.equal((await connect(studentCookie, "qa.estudiante")).status, 200);
  const before = await accounts();
  await rejected(await connect(outsiderCookie, "qa.repetida"), "already-linked", 409);
  await rejected(await adeccaLogin("qa.repetida"), "already-linked", 409);
  assert.deepEqual(await accounts(), before);
  await db.update(schema.adeccaAccounts).set({ adeccaUserId: "4242" });
  await rejected(await connect(studentCookie, "qa.estudiante"), "different-account", 409);
  const [after] = await accounts();
  assert.equal(after!.adeccaUserId, "4242");
  assert.equal(after!.sessionCipher, before[0]!.sessionCipher);
});

test("REQ-ADECCA-22: conectar exige el mismo correo institucional", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await rejected(await connect(cookie, "qa.otro"), "email-mismatch", 409);
  await rejected(await connect(cookie, "qa.sincorreo"), "email-missing", 409);
  const externalCookie = await existing(EXTERNAL_OWNER);
  adecca.state.requests.length = 0;
  await rejected(await connect(externalCookie, "qa.estudiante"), "email-not-eligible", 403);
  assert.deepEqual(adecca.state.requests, []);
  assert.deepEqual(await status(externalCookie), { state: "disconnected", eligible: false });
  assert.equal((await accounts()).length, 0);
  assert.equal((await connect(await existing(teacher), "qa.docente")).status, 200);
});

test("REQ-ADECCA-22: la propietaria externa entra con Google y otra externa no", async (t) => {
  const { identities } = world(t);
  await existing(EXTERNAL_OWNER);
  identities.set("externa", { email: EXTERNAL_OWNER.email, emailVerified: true });
  identities.set("ajena", { email: "ajena@example.test", emailVerified: true });
  const response = await googleLogin("externa");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.role, "owner");
  assert.equal((await googleLogin("ajena")).status, 403);
  assert.equal((await people()).length, 1);
});

test("REQ-ADECCA-21: sin la autorización vigente no se contacta a ADECCA", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);

  for (const consentVersion of [undefined, "2020-01-01"]) {
    const json = { ...credentials("qa.estudiante"), consentVersion };
    assert.equal((await call(connection.POST, { cookie, json })).status, 400);
    assert.equal((await call(signIn.POST, { json })).status, 400);
  }
  assert.deepEqual(adecca.state.requests, []);
  await connect(cookie, "qa.estudiante");
  const [row] = await accounts();
  assert.equal(row!.consentVersion, ADECCA_CONSENT_VERSION);
  assert.ok(Date.now() - Date.parse(row!.consentedAt) < 60_000);
});

test("REQ-ADECCA-24: la contraseña no llega a la base, registros ni respuestas", async (t) => {
  const { logs } = world(t);
  const cookie = await existing(student);
  const secret = "Secreta-única-9081";
  const bodies = [
    await (await connect(cookie, "qa.estudiante", secret)).text(),
    await (await adeccaLogin("qa.estudiante", secret)).text(),
    await (await connect(cookie, "qa.estudiante")).text(),
    await (await adeccaLogin("qa.estudiante")).text(),
  ];
  const tables = await db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 100`
  );
  const dump = await Promise.all(
    tables.map(({ name }) => db.all(sql`SELECT * FROM ${sql.identifier(name)} LIMIT 500`))
  );
  assert.equal((await accounts()).length, 1);
  const everything = JSON.stringify([bodies, dump, logs]);

  for (const password of [secret, FAKE_ADECCA_PASSWORD]) {
    for (const form of [
      password,
      Buffer.from(password, "latin1").toString("base64"),
      Buffer.from(password).toString("base64"),
      encodeURIComponent(password),
    ])
      assert.ok(!everything.includes(form));
  }
  assert.ok(!JSON.stringify([bodies, dump]).includes("sesion-"));
  assert.ok(!JSON.stringify(dump).includes('"qa.estudiante"'));
});

test("REQ-ADECCA-24: un ingreso fallido no revela si la cuenta existe", async (t) => {
  world(t);
  const wrong = await adeccaLogin("qa.estudiante", "mala");
  const unknown = await adeccaLogin("no.existe", "mala");
  assert.equal(wrong.status, unknown.status);
  assert.deepEqual(await wrong.json(), await unknown.json());
});

test("REQ-ADECCA-26: limita intentos por identificador, cuenta y origen de red", async (t) => {
  const { adecca } = world(t);

  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await adeccaLogin("qa.estudiante", "mala", `10.0.0.${attempt}`);
    await rejected(response, "credentials", 422);
  }
  adecca.state.requests.length = 0;
  const limited = await adeccaLogin(" QA.Estudiante ", FAKE_ADECCA_PASSWORD, "10.0.0.9");
  assert.equal(limited.headers.get("retry-after"), "900");
  await rejected(limited, "rate-limited", 429);
  assert.deepEqual(adecca.state.requests, []);
  const cookie = await existing(student);

  for (let attempt = 0; attempt < 5; attempt++)
    await rejected(await connect(cookie, `alias-${attempt}`, "mala"), "credentials", 422);
  await rejected(await connect(cookie, "alias-nuevo", "mala"), "rate-limited", 429);
  await db.delete(schema.adeccaLoginAttempts);
  const burst = await Promise.all(
    Array.from({ length: 32 }, (_, index) => adeccaLogin(`persona-${index}`, "mala", "10.9.9.9"))
  );
  assert.equal(burst.filter((response) => response.status === 429).length, 2);
  await db
    .update(schema.adeccaLoginAttempts)
    .set({ createdAt: new Date(Date.now() - 16 * 60_000).toISOString() });
  assert.equal((await adeccaLogin("qa.estudiante", undefined, "10.9.9.9")).status, 200);
});

test("REQ-ADECCA-26: los ingresos correctos no consumen el cupo del campus", async (t) => {
  world(t);
  await adeccaLogin("qa.estudiante");
  await adeccaLogin("qa.nueva");
  const rows = await db.select().from(schema.adeccaLoginAttempts).limit(10);
  assert.equal(rows.length, 2);
  assert.ok(rows.every(({ keyHash }) => /^[\w-]{43}$/.test(keyHash)));
});

test("REQ-ADECCA-28, REQ-ADECCA-29: sincroniza y descarga sin exponer enlaces", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  const { courseId, fileId, body } = await openFirstFile(cookie);
  assert.ok(!body.includes("/file/download/"));
  const response = await download(cookie, fileId);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), FAKE_ADECCA_FILE);
  const disposition = response.headers.get("content-disposition")!;
  assert.match(disposition, /^attachment;/);
  assert.match(disposition, /Apunte%20%26%20ejercicios\.pdf$/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("cache-control")!, /private, no-store/);
  const again = await (await openModule(cookie, courseId, "601")).json();
  assert.equal(again.files["601"][0].id, fileId);
  const before = adecca.state.requests.length;
  await rejected(await openModule(cookie, courseId, "602"), "not-available", 403);
  await rejected(await openModule(cookie, courseId, "999"), "not-found", 404);
  assert.equal(adecca.state.requests.length, before);
  assert.ok(!(await storedFiles())[0]!.linkCipher.includes("enlace"));
  const official = await Promise.all([
    db.select().from(schema.secciones).limit(1),
    db.select().from(schema.matriculas).limit(1),
  ]);
  assert.deepEqual(official, [[], []]);
});

test("REQ-ADECCA-28: nadie más lee lo sincronizado, tampoco la administración", async (t) => {
  world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  const { courseId, fileId } = await openFirstFile(cookie);

  for (const [person, alias] of [
    [assistant, "qa.otro"],
    [teacher, "qa.docente"],
    [owner, "qa.admin"],
  ] as const) {
    const other = await existing(person);
    assert.equal((await connect(other, alias)).status, 200);
    await rejected(await readCourse(other, courseId), "not-found", 404);
    await rejected(await syncCourse(other, courseId), "not-found", 404);
    await rejected(await openModule(other, courseId, "601"), "not-found", 404);
    await rejected(await download(other, fileId), "not-found", 404);
  }
  assert.equal((await readCourse(undefined, courseId)).status, 401);
});

test("REQ-ADECCA-25, REQ-ADECCA-28: al vencer la sesión se conserva lo sincronizado", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  const { courseId } = await openFirstFile(cookie);
  adecca.expireSessions();
  await rejected(await syncCourses(cookie), "expired", 409);
  assert.equal((await accounts())[0]!.sessionCipher, null);
  const after = await status(cookie);
  assert.equal(after.state, "expired");
  assert.equal(after.courses.length, 2);
  const cached = await (await readCourse(cookie, courseId)).json();
  assert.equal(cached.files["601"].length, 1);
  assert.equal((await connect(cookie, "qa.estudiante")).status, 200);
  const renewed = await status(cookie);
  assert.equal(renewed.state, "connected");
  assert.equal(renewed.courses[0].id, courseId);
});

test("REQ-ADECCA-25: el vencimiento original corta la sesión sin consultar a ADECCA", async (t) => {
  const { adecca } = world(t);
  adecca.state.sessionSeconds = 2;
  const cookie = await existing(student);
  assert.equal((await connect(cookie, "qa.estudiante")).status, 200);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  adecca.state.requests.length = 0;
  assert.equal((await status(cookie)).state, "expired");
  await rejected(await syncCourses(cookie), "expired", 409);
  assert.deepEqual(adecca.state.requests, []);
});

test("REQ-ADECCA-25: una sesión de otra persona o de otra clave se descarta", async (t) => {
  world(t);
  const cookie = await existing(student);
  const other = await existing(assistant);
  await connect(cookie, "qa.estudiante");
  await connect(other, "qa.otro");
  const foreign = (await accounts()).find(({ userId }) => userId === assistant.id)!;
  await db
    .update(schema.adeccaAccounts)
    .set({ sessionCipher: foreign.sessionCipher })
    .where(eq(schema.adeccaAccounts.userId, student.id));
  assert.equal((await status(cookie)).state, "expired");
  process.env.ADECCA_SESSION_KEY = Buffer.alloc(32, 8).toString("base64");
  await rejected(await syncCourses(other), "expired", 409);
});

test("REQ-ADECCA-28: una falla parcial no borra datos y un ramo ausente queda anterior", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  const { courseId } = await openFirstFile(cookie);
  adecca.state.courseFailure = true;
  await rejected(await syncCourse(cookie, courseId), "unexpected", 502);
  const content = await (await readCourse(cookie, courseId)).json();
  assert.equal(content.tree.length, 3);
  assert.equal(content.files["601"].length, 1);
  await db.insert(schema.adeccaCourses).values({
    id: "anterior",
    userId: student.id,
    adeccaCourseId: "77",
    name: "Ramo anterior",
    coordinator: "",
    period: "2026 - 1",
    campus: "",
    position: 0,
    current: true,
    updatedAt: "2026-06-01T00:00:00.000Z",
  });
  const synced = await (await syncCourses(cookie)).json();
  assert.deepEqual(
    synced.courses.map((entry: { current: boolean }) => entry.current),
    [true, true, false]
  );
});

test("REQ-ADECCA-25: desconectar borra todo con ADECCA caído y Google abre la cuenta", async (t) => {
  const { adecca, identities } = world(t);
  const { uid } = await tokenClaims(await adeccaLogin("qa.nueva"));
  const cookie = sessionCookie(await googleLogin(uid));
  await openFirstFile(cookie);
  adecca.state.down = true;
  const response = await disconnect(cookie);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { state: "disconnected", eligible: true });
  const remaining = await Promise.all([accounts(), storedCourses(), storedFiles()]);
  assert.deepEqual(remaining, [[], [], []]);
  assert.equal(identities.size, 1);
  assert.equal((await googleLogin(uid)).status, 200);
  assert.equal((await people()).length, 1);
});

test("REQ-ADECCA-25: desconectar cierra la sesión remota", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  await disconnect(cookie);
  assert.ok(adecca.state.requests.includes("GET /session/logout"));
});

test("REQ-ADECCA-25: eliminar la cuenta borra la conexión y sus datos", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  await openFirstFile(cookie);
  assert.equal((await call(account.DELETE, { cookie, method: "DELETE" })).status, 200);
  assert.ok(adecca.state.requests.includes("GET /session/logout"));
  const rows = await Promise.all([people(), accounts(), storedCourses(), storedFiles()]);
  assert.deepEqual(rows, [[], [], [], []]);
});

test("REQ-ADECCA-25: la base borra en cascada con el interruptor apagado", async (t) => {
  world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  await openFirstFile(cookie);
  await db.delete(schema.users).where(eq(schema.users.id, student.id));
  const rows = await Promise.all([accounts(), storedCourses(), storedFiles()]);
  assert.deepEqual(rows, [[], [], []]);
});

test("REQ-ADECCA-25: la purga retira sesiones vencidas e intentos antiguos", async (t) => {
  world(t);
  const cookie = await existing(student);
  const other = await existing(assistant);
  await connect(cookie, "qa.estudiante");
  await connect(other, "qa.otro");
  await db
    .update(schema.adeccaAccounts)
    .set({ sessionExpiresAt: "2026-01-01T00:00:00.000Z" })
    .where(eq(schema.adeccaAccounts.userId, student.id));
  await db.update(schema.adeccaLoginAttempts).set({ createdAt: "2026-01-01T00:00:00.000Z" });
  await purgeAdeccaSecrets();
  const rows = await accounts();
  assert.equal(rows.find(({ userId }) => userId === student.id)!.sessionCipher, null);
  assert.ok(rows.find(({ userId }) => userId === assistant.id)!.sessionCipher);
  assert.equal((await db.select().from(schema.adeccaLoginAttempts).limit(1)).length, 0);
});

test("REQ-ADECCA-20: apagado o sin secreto no consulta tablas ni ADECCA", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  const routes = [
    () => adeccaLogin("qa.estudiante"),
    () => connect(cookie, "qa.estudiante"),
    () => disconnect(cookie),
    () => syncCourses(cookie),
    () => readCourse(cookie, "a"),
    () => openModule(cookie, "a", "1"),
    () => download(cookie, "a"),
  ];
  await db.run(sql`ALTER TABLE adecca_accounts RENAME TO adecca_accounts_oculta`);

  try {
    delete process.env.ADECCA_SESSION_KEY;

    for (const route of routes) await rejected(await route(), "unavailable", 503);
    assert.deepEqual(await status(cookie), { state: "unavailable" });
    process.env.NEXT_PUBLIC_CEOUBB_ADECCA = "disabled";

    for (const route of routes) await rejected(await route(), "disabled", 404);
    await rejected(await call(connection.GET, { cookie, method: "GET" }), "disabled", 404);
    assert.deepEqual(adecca.state.requests, []);
  } finally {
    await db.run(sql`ALTER TABLE adecca_accounts_oculta RENAME TO adecca_accounts`);
  }
});

test("REQ-ADECCA-24: exige origen propio, sesión, JSON y tamaño acotado", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  const json = credentials("qa.estudiante");
  const foreign = { origin: "https://otro.example", json, cookie };
  assert.equal((await call(connection.POST, foreign)).status, 403);
  assert.equal((await call(signIn.POST, foreign)).status, 403);
  assert.equal((await call(connection.DELETE, { ...foreign, method: "DELETE" })).status, 403);
  assert.equal((await call(connection.POST, { json })).status, 401);
  assert.equal((await call(connection.POST, { cookie })).status, 415);
  const huge = { ...json, turnstileToken: "x".repeat(9000) };
  assert.equal((await call(signIn.POST, { json: huge })).status, 413);
  process.env.TURNSTILE_SECRET_KEY = "secreto";

  try {
    await rejected(await call(signIn.POST, { json }), "verification", 403);
  } finally {
    delete process.env.TURNSTILE_SECRET_KEY;
  }
  assert.deepEqual(adecca.state.requests, []);
});

test("REQ-ADECCA-27: ADECCA caído responde 503 sin alterar la conexión", async (t) => {
  const { adecca } = world(t);
  const cookie = await existing(student);
  await connect(cookie, "qa.estudiante");
  const before = await accounts();
  adecca.state.down = true;
  await rejected(await syncCourses(cookie), "unavailable", 503);
  await rejected(await connect(cookie, "qa.estudiante"), "unavailable", 503);
  assert.deepEqual(await accounts(), before);
});
