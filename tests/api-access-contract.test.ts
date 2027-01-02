import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import test, { after, before } from "node:test";
import {
  ACTORS,
  ORIGIN,
  PERIOD_ID,
  SECTION_ID,
  apiRequest,
  mockFirebase,
  openRouteDatabase,
  seedCampus,
} from "./helpers/route-harness.ts";

/*
  Recorre todas las rutas de `app/api` y ejecuta sus controladores reales. Una
  ruta nueva queda cubierta al crearla: si responde a un anónimo o acepta una
  mutación desde otro origen, esta batería falla hasta que se corrija o se
  declare aquí, con su motivo, como excepción.
*/
type RouteContext = { params: Promise<Record<string, string | string[]>> };
type Handler = (request: Request, context: RouteContext) => Promise<Response>;
type Endpoint = { id: string; method: string; path: string; handler: Handler };

const ANONYMOUS_ALLOWED = new Map([
  ["POST /api/auth/dev-login", "no existe fuera de desarrollo"],
  ["POST /api/auth/adecca", "abre la sesión con credenciales de ADECCA; cerrada sin interruptor"],
  ["POST /api/auth/firebase", "crea la sesión a partir de un token verificado"],
  ["POST /api/auth/logout", "sólo cierra la sesión de quien llama"],
  ["GET /api/auth/me", "informa que no hay sesión"],
  ["POST /api/soporte", "formulario público protegido por Turnstile"],
  ["GET /api/interop/lti/configuration", "metadatos públicos LTI"],
  ["GET /api/interop/lti/jwks", "claves públicas LTI"],
  ["POST /api/interop/lti/authorize", "autenticación por formulario entre sitios, con sesión"],
  ["GET /api/interop/content/[grant]/[...path]", "autoriza con concesión, no con sesión"],
  ["POST /api/interop/content/[grant]/[...path]", "autoriza con concesión, no con sesión"],
  ["PUT /api/interop/content/[grant]/[...path]", "autoriza con concesión, no con sesión"],
]);

const CROSS_ORIGIN_ALLOWED = new Set([
  "POST /api/auth/dev-login",
  "POST /api/interop/lti/authorize",
  "POST /api/interop/content/[grant]/[...path]",
  "PUT /api/interop/content/[grant]/[...path]",
]);

const API_ROOT = new URL("../app/api/", import.meta.url);
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const endpoints: Endpoint[] = [];
let cookies: Awaited<ReturnType<typeof seedCampus>>;
let database: Awaited<ReturnType<typeof openRouteDatabase>>;

before(async () => {
  database = await openRouteDatabase();
  cookies = await seedCampus();
  const files = (await readdir(API_ROOT, { recursive: true }))
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith("route.ts"))
    .sort();

  for (const file of files) {
    const route: Record<string, unknown> = await import(new URL(file, API_ROOT).href);
    const path = `/api/${file.replace("/route.ts", "")}`;

    for (const method of METHODS) {
      const handler = route[method];

      if (typeof handler === "function") {
        endpoints.push({ id: `${method} ${path}`, method, path, handler: handler as Handler });
      }
    }
  }
});

after(() => database.$client.close());

function call(
  { method, path, handler }: Endpoint,
  options: { cookie?: string; origin?: string; sectionId?: string }
) {
  const sectionId = options.sectionId ?? SECTION_ID;
  return handler(
    apiRequest(`${path}?studentId=student&gradeItemId=eval-1`, {
      method,
      cookie: options.cookie,
      origin: options.origin,
      json: method === "GET" ? undefined : {},
    }),
    {
      params: Promise.resolve({
        sectionId,
        courseId: sectionId,
        periodId: PERIOD_ID,
        quizId: "quiz-1",
        resourceId: "resource-1",
        grant: "invalid",
        path: ["player"],
      }),
    }
  );
}

test("las excepciones declaradas corresponden a rutas vigentes", () => {
  const ids = new Set(endpoints.map(({ id }) => id));

  for (const id of [...ANONYMOUS_ALLOWED.keys(), ...CROSS_ORIGIN_ALLOWED]) {
    assert.ok(ids.has(id), `${id} ya no existe: retira la excepción`);
  }
});

// Implements: REQ-SEC-19, REQ-SEC-20
test("toda ruta privada responde 401 sin sesión y no toca Firebase", async (t) => {
  const firebase = mockFirebase(t);

  for (const endpoint of endpoints) {
    if (ANONYMOUS_ALLOWED.has(endpoint.id)) continue;
    const response = await call(endpoint, { origin: ORIGIN });
    assert.equal(response.status, 401, endpoint.id);
  }
  assert.deepEqual(firebase, []);
});

// Implements: REQ-SEC-14, REQ-SEC-17, REQ-SEC-22, REQ-SEC-23
test("toda mutación rechaza un origen ajeno aun con sesión de propietario", async (t) => {
  const firebase = mockFirebase(t);

  for (const endpoint of endpoints) {
    if (endpoint.method === "GET" || CROSS_ORIGIN_ALLOWED.has(endpoint.id)) continue;
    const response = await call(endpoint, {
      cookie: cookies.owner,
      origin: "https://ceoubb.com.example.test",
    });
    assert.equal(response.status, 403, endpoint.id);
  }
  assert.deepEqual(firebase, []);
});

// Implements: REQ-SEC-01, REQ-SEC-11
test("administración es sólo del propietario y docencia nunca del estudiante", async (t) => {
  const firebase = mockFirebase(t);
  const ownerOnly = endpoints.filter(({ path }) => /^\/api\/(?:admin\/|sentry-test)/.test(path));
  const teachingOnly = endpoints.filter(
    ({ path }) => path.startsWith("/api/teacher/") || path.endsWith("/projections/reconcile")
  );
  assert.ok(ownerOnly.length > 0 && teachingOnly.length > 0);

  for (const endpoint of ownerOnly) {
    const response = await call(endpoint, { cookie: cookies.teacher, origin: ORIGIN });
    assert.equal(response.status, 403, `${endpoint.id} como docente`);
  }

  for (const endpoint of [...ownerOnly, ...teachingOnly]) {
    const response = await call(endpoint, { cookie: cookies.student, origin: ORIGIN });
    assert.equal(response.status, 403, `${endpoint.id} como estudiante`);
  }
  assert.deepEqual(firebase, []);
});

// Implements: REQ-SEC-16, REQ-SEC-17, REQ-SEC-21, REQ-SEC-22, REQ-SEC-23
test("toda ruta de sección rechaza identificadores malformados antes de consultar", async (t) => {
  const firebase = mockFirebase(t);
  const scoped = endpoints.filter(({ path }) => /\[(?:sectionId|courseId)\]/.test(path));
  assert.ok(scoped.length > 0);

  for (const endpoint of scoped) {
    for (const sectionId of ["", "../otra", "MAT 101", "a".repeat(101)]) {
      const response = await call(endpoint, { cookie: cookies.owner, origin: ORIGIN, sectionId });
      assert.equal(response.status, 400, `${endpoint.id} con «${sectionId.slice(0, 12)}»`);
    }
  }
  assert.deepEqual(firebase, []);
});

test("una cuenta ajena a la sección no obtiene ninguno de sus datos", async (t) => {
  mockFirebase(t);
  const reads = endpoints.filter(
    ({ method, path }) => method === "GET" && /^\/api\/(?:sections|courses)\/\[/.test(path)
  );
  assert.ok(reads.length > 0);

  for (const endpoint of reads) {
    const response = await call(endpoint, { cookie: cookies.outsider, origin: ORIGIN });
    assert.ok([403, 404].includes(response.status), `${endpoint.id} respondió ${response.status}`);
    assert.doesNotMatch(await response.text(), new RegExp(ACTORS.student.email), endpoint.id);
  }
});
