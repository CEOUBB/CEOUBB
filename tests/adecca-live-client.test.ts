import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  createFakeAdecca,
  FAKE_ADECCA_FILE,
  FAKE_ADECCA_PASSWORD,
  FAKE_ADECCA_PEOPLE,
} from "../qa/fake-adecca.ts";
import {
  AdeccaClient,
  AdeccaError,
  adeccaOrigin,
  formatRut,
  limitBytes,
  parseCourses,
  parseFiles,
  parsePageRequest,
  parseProfile,
  parseTree,
  parseUserId,
} from "../lib/adecca/live-client.ts";
import type { AdeccaFailure } from "../lib/adecca/live-contract.ts";
import { adeccaConfigured, keyedHash, seal, unseal } from "../lib/adecca/vault.ts";
import { redactAdeccaLinks } from "../lib/sentry-data-collection.ts";

const ORIGIN = "https://adecca.ubiobio.cl";
const LOGIN_PAGE = '<form id="login_adecca"></form>';
const originalFetch = globalThis.fetch;
const keyA = Buffer.alloc(32, 1).toString("base64");
const keyB = Buffer.alloc(32, 2).toString("base64");

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.ADECCA_SESSION_KEY;
  delete process.env.NEXT_PUBLIC_CEOUBB_ADECCA;
});

function serve(respond: (request: Request) => Response | Promise<Response>) {
  const requests: Request[] = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    return respond(request);
  };
  return requests;
}

const failsWith = (reason: AdeccaFailure) => (error: unknown) =>
  error instanceof AdeccaError && error.reason === reason;
const session = () => ({ cookies: { a: "b" }, expiresAt: Date.now() + 60_000 });
const client = (authenticated = true) =>
  new AdeccaClient({ retryDelayMs: 0, ...(authenticated ? { session: session() } : {}) });

test("REQ-ADECCA-24: recorre ingreso, perfil, ramos, árbol, archivos, descarga y salida", async () => {
  const fake = createFakeAdecca();
  serve(fake.handle);
  const adecca = client(false);
  await adecca.login("qa.estudiante", FAKE_ADECCA_PASSWORD);
  const { adeccaUserId, courses } = await adecca.courses();
  assert.equal(adeccaUserId, FAKE_ADECCA_PEOPLE["qa.estudiante"].id);
  assert.deepEqual(courses[0], {
    adeccaCourseId: "100",
    name: "Cálculo & Álgebra",
    coordinator: "Coordinación sintética",
    period: "2026 - 2",
    campus: "Concepción",
  });
  assert.deepEqual(await adecca.profile(), {
    email: FAKE_ADECCA_PEOPLE["qa.estudiante"].email,
    name: "Estudiante QA",
  });
  const tree = await adecca.courseTree("100");
  assert.equal(tree[0]!.children[1]!.name, "Control de lectura 'A'");
  const [file] = await adecca.moduleFiles("100", "601");
  assert.equal(file!.name, "Apunte & ejercicios.pdf");
  const response = await adecca.download(file!.link);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), FAKE_ADECCA_FILE);
  await adecca.logout();
  assert.deepEqual(adecca.session.cookies, {});
  assert.ok(!fake.state.requests.some((route) => /cuestionario|602/.test(route)));
});

test("REQ-ADECCA-24: el ingreso imita el formulario y conserva la cookie renovada", async () => {
  const requests = serve(async (request) => {
    const { pathname } = new URL(request.url);

    if (pathname === "/session/login")
      return new Response(LOGIN_PAGE, { headers: { "set-cookie": "ubb=uno; Max-Age=14400" } });

    if (pathname === "/session/do_login")
      return new Response(null, {
        status: 302,
        headers: { location: "/cursos", "set-cookie": "ubb=dos; Max-Age=600" },
      });
    return new Response('<a href="/session/logout">');
  });
  const adecca = client(false);
  await adecca.login("111111111", "señal");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(await requests[1]!.text())), {
    username: "11.111.111-1",
    "real-password": "señal",
    password: Buffer.from("señal", "latin1").toString("base64"),
  });
  assert.equal(requests[1]!.headers.get("cookie"), "ubb=uno");
  assert.equal(requests[2]!.method, "GET");
  assert.equal(requests[2]!.headers.get("cookie"), "ubb=dos");
  assert.deepEqual(adecca.session.cookies, { ubb: "dos" });
  assert.ok(adecca.session.expiresAt <= Date.now() + 600_000);
});

test("REQ-ADECCA-25: una cookie renovada nunca extiende el vencimiento original", async () => {
  serve(
    () =>
      new Response('<a href="/session/logout"></a>"/perfil/img/1/thumb"', {
        headers: { "set-cookie": "a=c; Max-Age=86400" },
      })
  );
  const original = session();
  const adecca = new AdeccaClient({ session: original });
  await adecca.courses();
  assert.deepEqual(adecca.session, { cookies: { a: "c" }, expiresAt: original.expiresAt });
});

test("REQ-ADECCA-24: un ingreso rechazado no deja sesión ni repite la clave en el error", async () => {
  serve(createFakeAdecca().handle);
  const adecca = client(false);
  await assert.rejects(adecca.login("qa.estudiante", "clave-secreta"), (error: unknown) => {
    assert.ok(failsWith("credentials")(error));
    assert.ok(!JSON.stringify(error).includes("clave-secreta"));
    assert.ok(!String((error as Error).stack).includes("clave-secreta"));
    return true;
  });
  assert.deepEqual(adecca.session.cookies, {});
});

test("REQ-ADECCA-25: la sesión vencida se reconoce por 401, redirección y formulario", async () => {
  serve(() => new Response("session expired", { status: 401 }));
  await assert.rejects(client().courses(), failsWith("expired"));
  serve((request) =>
    request.url.endsWith("/cursos")
      ? new Response(null, { status: 302, headers: { location: "/session/login" } })
      : new Response(LOGIN_PAGE)
  );
  await assert.rejects(client().courses(), failsWith("expired"));
  serve(() => new Response(LOGIN_PAGE, { headers: { "content-type": "text/html" } }));
  await assert.rejects(client().download("/file/download/a"), failsWith("expired"));
});

test("REQ-ADECCA-23: una redirección a otro origen se corta antes de enviar cookies", async () => {
  for (const location of [
    "https://otro.example/x",
    "http://adecca.ubiobio.cl/x",
    "http://[",
    "//x.y/",
  ]) {
    const requests = serve(() => new Response(null, { status: 302, headers: { location } }));
    await assert.rejects(client().courses(), failsWith("unexpected"));
    assert.equal(requests.length, 1);
  }
});

test("REQ-ADECCA-23: el origen sólo cambia en el QA desechable y en loopback", () => {
  assert.equal(adeccaOrigin({}), ORIGIN);
  assert.throws(() => adeccaOrigin({ ADECCA_ORIGIN: "http://127.0.0.1:4000" }));
  assert.throws(() =>
    adeccaOrigin({ ADECCA_ORIGIN: "http://127.0.0.1:4000", NODE_ENV: "production" })
  );
  const qa = {
    CEOUBB_QA: "1",
    NEXT_PUBLIC_CEOUBB_QA: "1",
    FIREBASE_PROJECT_ID: "demo-ceoubb-qa",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-ceoubb-qa",
    FIREBASE_STORAGE_BUCKET: "demo-ceoubb-qa.firebasestorage.app",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-ceoubb-qa.firebasestorage.app",
    TURSO_DATABASE_URL: "file:/tmp/qa.db",
    ...Object.fromEntries(
      ["FIREBASE_AUTH", "FIRESTORE", "FIREBASE_STORAGE", "FUNCTIONS"].flatMap((name) => [
        [`${name}_EMULATOR_HOST`, "127.0.0.1:5000"],
        [`NEXT_PUBLIC_${name}_EMULATOR_HOST`, "127.0.0.1:5000"],
      ])
    ),
  };
  assert.equal(
    adeccaOrigin({ ...qa, ADECCA_ORIGIN: "http://127.0.0.1:4000" }),
    "http://127.0.0.1:4000"
  );

  for (const value of [
    "https://otro.example",
    "http://127.0.0.1:4000@otro.example",
    "http://10.0.0.1:80",
  ])
    assert.throws(() => adeccaOrigin({ ...qa, ADECCA_ORIGIN: value }));
});

test("REQ-ADECCA-27: reintenta lecturas y repite la clave sólo si la conexión no se abrió", async () => {
  const attempt = async (path: string, fail: () => Response) => {
    let failures = 0;
    const requests = serve((request) => {
      const { pathname } = new URL(request.url);

      if (pathname === path && failures++ === 0) return fail();
      return new Response(
        pathname === "/session/login" ? LOGIN_PAGE : '<a href="/session/logout">'
      );
    });
    await client(false).login("alias", "x");
    return requests.length;
  };
  const broken = (code: string) => () => {
    throw new TypeError("fetch failed", { cause: Object.assign(new Error(), { code }) });
  };
  const timeout = () => {
    throw new DOMException("", "TimeoutError");
  };
  assert.equal(await attempt("/session/login", timeout), 3);
  assert.equal(await attempt("/session/do_login", broken("UND_ERR_CONNECT_TIMEOUT")), 3);
  assert.equal(await attempt("/session/do_login", () => new Response(null, { status: 521 })), 3);
  await assert.rejects(attempt("/session/do_login", timeout), failsWith("unavailable"));
  await assert.rejects(
    attempt("/session/do_login", () => new Response(null, { status: 522 })),
    failsWith("unavailable")
  );
  await assert.rejects(
    attempt("/session/do_login", broken("ECONNRESET")),
    failsWith("unavailable")
  );
});

test("REQ-ADECCA-27: una instancia no supera su presupuesto de solicitudes", async () => {
  const requests = serve(() => new Response('<a href="/session/logout"></a>"/perfil/img/1/thumb"'));
  const adecca = client();

  for (let index = 0; index < 20; index++) await adecca.courses();
  await assert.rejects(adecca.courses(), failsWith("unavailable"));
  assert.equal(requests.length, 20);
});

test("REQ-ADECCA-22: la identidad exige un único id y un único correo no editable", () => {
  assert.equal(
    parseUserId('<img src="/perfil/img/12/thumb"><img src="/perfil/img/12/thumb">'),
    "12"
  );
  assert.throws(() => parseUserId('"/perfil/img/12/thumb""/perfil/img/13/thumb"'), AdeccaError);
  assert.throws(() => parseUserId(""), AdeccaError);
  const span = (classes = "onlyadmin", value = "a@alumnos.ubiobio.cl") =>
    `<span data-type="email" data-name="correo_oficial" class="${classes}">${value}</span>`;
  assert.equal(parseProfile(span()).email, "a@alumnos.ubiobio.cl");
  assert.equal(parseProfile("<span>x</span>").email, "");
  assert.equal(parseProfile(span("onlyadmin", " ")).email, "");
  assert.throws(() => parseProfile(span("editable")), AdeccaError);
  assert.throws(() => parseProfile(span() + span("onlyadmin", "b@ubiobio.cl")), AdeccaError);
  assert.throws(() => parseProfile(`${span()}<b data-name='correo_oficial'>x</b>`), AdeccaError);
});

test("REQ-ADECCA-28: los analizadores validan y acotan lo que entrega ADECCA", () => {
  assert.throws(() => parseCourses("<html>mantenimiento</html>"), AdeccaError);
  assert.deepEqual(parseCourses('<a href="/session/logout">'), []);
  assert.throws(
    () => parseCourses('<div class="currentsCourses" data-courseid="1;x" data-coursename="A">'),
    AdeccaError
  );
  assert.equal(
    parseTree(
      String.raw`var arbol = JSON.parse('[{"id":1,"name":"Evaluación \'A\' <b>","type":"folder","folders":[]}]');`
    )[0]!.name,
    "Evaluación 'A' <b>"
  );
  let nested: object = { id: 1, name: "x", type: "item" };

  for (let depth = 0; depth < 11; depth++)
    nested = { id: 1, name: "x", type: "folder", folders: [nested] };
  assert.throws(() => parseTree(`arbol = JSON.parse('${JSON.stringify([nested])}')`), AdeccaError);
  assert.throws(() => parseTree("arbol = JSON.parse('{}')"), AdeccaError);
  assert.deepEqual(
    parsePageRequest(
      "$.ajax({ url: 'https://x/a/b',\ntype: 'post',\ndata: {\nid_modulo: 77,\nid_usuario: null\n}",
      "a/b"
    ),
    { method: "POST", parameters: { id_modulo: "77", id_usuario: "" } }
  );
  assert.throws(
    () => parsePageRequest("$.ajax({url:'a/b', data: { curso: variable }})", "a/b"),
    AdeccaError
  );
  assert.equal(formatRut("11111111-1"), "11.111.111-1");
  assert.equal(formatRut("11111111-2"), "11111111-2");
  assert.equal(formatRut("mi.alias"), "mi.alias");
});

test("REQ-ADECCA-29: los enlaces y nombres de archivo inseguros se rechazan o neutralizan", async () => {
  const file = (link: string) =>
    JSON.stringify([{ id: 1, description: null, link, size: 1, date: "" }]);

  for (const href of [
    "https://otro.example/file/download/a",
    "/file/download/../../perfil",
    "/perfil",
    "javascript:alert(1)",
    "//otro.example/file/download/a",
  ])
    assert.throws(() => parseFiles(file(`<a href="${href}">x</a>`)), AdeccaError);
  assert.equal(
    parseFiles(file('<a href="/file/download/a">../..&#47;a&#13;&#10;b.pdf</a>'))[0]!.name,
    "-..-a b.pdf"
  );
  const body = new Response(new Uint8Array(11)).body!;
  await assert.rejects(new Response(limitBytes(body, 10)).arrayBuffer(), failsWith("too-large"));
});

test("REQ-ADECCA-25: el cifrado autentica clave, persona y contenido", async () => {
  process.env.ADECCA_SESSION_KEY = keyA;
  const sealed = await seal("session:ana", "galleta");
  assert.ok(!sealed.includes("galleta"));
  assert.notEqual(sealed, await seal("session:ana", "galleta"));
  assert.equal(await unseal("session:ana", sealed), "galleta");
  await assert.rejects(unseal("session:berta", sealed));
  const bytes = Buffer.from(sealed, "base64url");
  bytes[bytes.length - 1]! ^= 1;
  await assert.rejects(unseal("session:ana", bytes.toString("base64url")));
  const hash = await keyedHash("qa");
  process.env.ADECCA_SESSION_KEY = keyB;
  await assert.rejects(unseal("session:ana", sealed));
  assert.notEqual(await keyedHash("qa"), hash);
});

test("REQ-ADECCA-20: sin interruptor o sin una clave de 32 bytes la conexión queda cerrada", async () => {
  process.env.ADECCA_SESSION_KEY = keyA;
  assert.equal(adeccaConfigured(), false);
  process.env.NEXT_PUBLIC_CEOUBB_ADECCA = "enabled";
  assert.equal(adeccaConfigured(), true);

  for (const key of ["", "corta", Buffer.alloc(16).toString("base64")]) {
    process.env.ADECCA_SESSION_KEY = key;
    assert.equal(adeccaConfigured(), false);
    await assert.rejects(seal("x", "y"), /ADECCA_SESSION_KEY/);
  }
});

test("REQ-ADECCA-24: la telemetría no conserva enlaces de descarga", () => {
  const contexts: Record<string, unknown> = {};
  contexts.self = contexts;
  const crumb = (url: string) => [{ category: "http", data: { url, status: 200 } }];
  const redacted = redactAdeccaLinks({
    contexts,
    breadcrumbs: crumb(`${ORIGIN}/file/download/secreto=?a=1`),
  });
  assert.deepEqual(redacted.breadcrumbs, crumb(`${ORIGIN}/file/download/[oculto]`));
  assert.equal(redacted.contexts, contexts);
});
