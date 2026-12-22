import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { createClient } from "@libsql/client";

const PORT = 3123;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const SESSION_COOKIE = "centro_estudio_session";

const OWNER = {
  id: "firebase:test-owner",
  email: "coordinacion@ubiobio.cl",
  name: "Owner De Prueba",
  role: "owner",
};
const TEACHER = {
  id: "firebase:test-teacher",
  email: "docente@ubiobio.cl",
  name: "Docente De Prueba",
  role: "teacher",
};
const STUDENT = {
  id: "firebase:test-student",
  email: "estudiante@alumnos.ubiobio.cl",
  name: "Estudiante De Prueba",
  role: "student",
};

let server;
let workspace;
let db;

async function migrate(client) {
  const folder = new URL("../drizzle/", import.meta.url);
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, folder), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) {
      const trimmed = statement.trim().replace(/;$/, "");
      if (trimmed) await client.execute(trimmed);
    }
  }
}

async function seedUser(user) {
  await db.execute({
    sql: "INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)",
    args: [user.id, user.email, user.name, user.role, new Date().toISOString()],
  });
}

async function signIn(user, { expiresAt } = {}) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await db.execute({
    sql: "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    args: [
      createHash("sha256").update(token).digest("hex"),
      user.id,
      expiresAt ?? new Date(now.getTime() + 60_000).toISOString(),
      now.toISOString(),
    ],
  });
  return `${SESSION_COOKIE}=${token}`;
}

function request(path, { cookie, ...init } = {}) {
  return fetch(`${ORIGIN}${path}`, {
    ...init,
    headers: { accept: "text/html", ...(cookie ? { cookie } : {}), ...init.headers },
  });
}

before(async () => {
  workspace = await mkdtemp(join(tmpdir(), "ceoubb-test-"));
  const url = `file:${join(workspace, "test.db").replace(/\\/g, "/")}`;
  db = createClient({ url });
  await migrate(db);
  for (const user of [OWNER, TEACHER, STUDENT]) await seedUser(user);

  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
    {
      cwd: new URL("..", import.meta.url),
      stdio: "ignore",
      env: {
        ...process.env,
        TURSO_DATABASE_URL: url,
        CEOUBB_ENVIRONMENT: "preview",
        NEXT_PUBLIC_CEOUBB_ENVIRONMENT: "preview",
        FIREBASE_SERVICE_ACCOUNT_EMAIL: "",
        FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: "",
      },
    }
  );
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      await fetch(ORIGIN, { method: "HEAD" });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("next start did not become reachable");
});

after(async () => {
  db?.close();
  if (server && server.exitCode === null) {
    const stopped = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
  if (workspace)
    await rm(workspace, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test("renders Centro de Estudio UBB", async () => {
  const response = await request("/");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /Centro de Estudio UBB/i);
  assert.match(html, /Aula Virtual UBB/i);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/i);
});

// Implements: REQ-DOC-01, REQ-DOC-02, REQ-DOC-03, REQ-DOC-07, REQ-DOC-11, REQ-DOC-14
test("renders the isolated teacher preview with noindex and a bounded DOM", async () => {
  const response = await request("/preview/docente");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Vista previa/i);
  assert.match(html, /Datos de ejemplo/i);
  assert.match(html, /Buenos días, docente/i);
  assert.match(html, /Vista estudiante/i);
  assert.match(html, /name="robots" content="noindex/i);
  assert.doesNotMatch(html, /type="file"|Entregar actividad|Adjuntar entrega/i);
  assert.ok(
    (html.match(/<[a-z][\w-]*\b/gi) ?? []).length < 1500,
    "the initial preview DOM must remain below 1500 elements"
  );
});

// Implements: REQ-DOC-02, REQ-DOC-14
test("keeps Firebase, Storage and Turso out of the teacher preview bundle", async () => {
  const html = await (await request("/preview/docente")).text();
  const chunks = [
    ...new Set([...html.matchAll(/\/_next\/static\/chunks\/[^"]+?\.js/g)].map((match) => match[0])),
  ];
  assert.ok(chunks.length > 0, "the teacher preview must reference at least one client chunk");
  for (const chunk of chunks) {
    const source = await (await request(chunk)).text();
    assert.ok(
      !/(?:^|[^a-z0-9.-])firestore\.googleapis\.com(?:[^a-z0-9.-]|$)/i.test(source),
      `${chunk} ships Firestore into the isolated preview`
    );
    assert.ok(
      !/(?:^|[^a-z0-9.-])firebasestorage\.googleapis\.com(?:[^a-z0-9.-]|$)/i.test(source),
      `${chunk} ships Storage into the isolated preview`
    );
    assert.ok(
      !source.includes("TURSO_DATABASE_URL"),
      `${chunk} ships Turso configuration into the isolated preview`
    );
  }
});

test("serves hardening response headers", async () => {
  const response = await request("/");
  assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(response.headers.get("permissions-policy") ?? "", /camera=\(\)/);
  assert.match(response.headers.get("permissions-policy") ?? "", /payment=\(\)/);
  assert.match(response.headers.get("permissions-policy") ?? "", /usb=\(\)/);
});

// REQ-CAP-14 — el bridge de Capacitor vive en capacitor://localhost y https://localhost.
test("admits the Capacitor bridge origins without relaxing any other directive", async () => {
  const response = await request("/");
  const directives = new Map(
    (response.headers.get("content-security-policy") ?? "")
      .split(";")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => [entry.split(/\s+/)[0], entry])
  );
  for (const name of ["default-src", "script-src", "connect-src"]) {
    assert.match(
      directives.get(name) ?? "",
      /capacitor:\/\/localhost/,
      `${name} must admit the Android bridge origin`
    );
    assert.match(
      directives.get(name) ?? "",
      /https:\/\/localhost/,
      `${name} must admit the iOS bridge origin`
    );
  }
  const untouched = {
    "style-src": "style-src 'self' 'unsafe-inline'",
    "img-src":
      "img-src 'self' data: blob: https://*.firebasestorage.app https://*.googleusercontent.com https://accounts.google.com https://lh3.googleusercontent.com https://*.googleapis.com",
    "font-src": "font-src 'self' data:",
    "worker-src": "worker-src 'self' blob:",
    "manifest-src": "manifest-src 'self'",
    "object-src": "object-src 'none'",
    "base-uri": "base-uri 'self'",
    "form-action": "form-action 'self'",
    "frame-ancestors": "frame-ancestors 'none'",
  };
  for (const [name, value] of Object.entries(untouched)) {
    assert.equal(
      directives.get(name),
      value,
      `${name} must not differ from the pre-migration policy`
    );
  }
  assert.equal(
    directives.get("frame-src"),
    "frame-src https://*.firebaseapp.com https://apis.google.com https://accounts.google.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/ https://challenges.cloudflare.com"
  );
  assert.equal(directives.get("upgrade-insecure-requests"), "upgrade-insecure-requests");
  assert.match(directives.get("script-src") ?? "", /https:\/\/www\.google\.com\/recaptcha\//);
  assert.match(directives.get("script-src") ?? "", /https:\/\/www\.gstatic\.com\/recaptcha\//);
  assert.match(directives.get("script-src") ?? "", /https:\/\/challenges\.cloudflare\.com/);
  assert.match(directives.get("connect-src") ?? "", /https:\/\/www\.google\.com\/recaptcha\//);
});

test("serves a sitemap", async () => {
  const response = await request("/sitemap.xml");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<urlset/);
});

test("serves the public account deletion page without a session", async () => {
  const response = await request("/eliminar-cuenta");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<h1>Eliminar tu cuenta<\/h1>/);
  assert.match(html, /mailto:contacto@ceoubb\.com/);
  assert.match(html, /Qué se elimina/);
  assert.match(html, /Qué se conserva y por cuánto tiempo/);
});

test("refuses to delete an account without a session or from another origin", async () => {
  assert.equal((await request("/api/auth/me", { method: "DELETE" })).status, 401);
  const cookie = await signIn(STUDENT);
  const response = await request("/api/auth/me", {
    method: "DELETE",
    cookie,
    headers: { Origin: "https://example.com" },
  });
  assert.equal(response.status, 403);
  const { user } = await (await request("/api/auth/me", { cookie })).json();
  assert.equal(user.id, STUDENT.id);
});

test("treats a missing session as an anonymous visitor", async () => {
  const response = await request("/api/auth/me");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: null });
});

test("returns the signed-in account without RUT or credential fields", async () => {
  const response = await request("/api/auth/me", { cookie: await signIn(STUDENT) });
  assert.equal(response.status, 200);
  const { user } = await response.json();
  // La foto propia sí viaja al cliente: el avatar la necesita. Nada más entra.
  assert.deepEqual(user, {
    id: STUDENT.id,
    email: STUDENT.email,
    name: STUDENT.name,
    role: STUDENT.role,
    photoUrl: null,
  });
  assert.deepEqual(Object.keys(user).sort(), ["email", "id", "name", "photoUrl", "role"]);
});

test("ignores an expired session", async () => {
  const cookie = await signIn(OWNER, { expiresAt: "2020-01-01T00:00:00.000Z" });
  assert.deepEqual(await (await request("/api/auth/me", { cookie })).json(), { user: null });
});

test("ignores a forged session token", async () => {
  const cookie = `${SESSION_COOKIE}=${randomBytes(32).toString("base64url")}`;
  assert.deepEqual(await (await request("/api/auth/me", { cookie })).json(), { user: null });
});

test("logout destroys the session server side", async () => {
  const cookie = await signIn(TEACHER);
  const response = await request("/api/auth/logout", { method: "POST", cookie });
  assert.equal(response.status, 200);
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /Max-Age=0/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(
    setCookie,
    /Secure/,
    "next start runs in production mode, so the cookie must be Secure"
  );
  assert.deepEqual(await (await request("/api/auth/me", { cookie })).json(), { user: null });
});

test("restricts account administration to the owner role", async () => {
  assert.equal((await request("/api/admin/users")).status, 401);
  assert.equal((await request("/api/admin/users", { cookie: await signIn(STUDENT) })).status, 403);
  assert.equal((await request("/api/admin/users", { cookie: await signIn(TEACHER) })).status, 403);

  const response = await request("/api/admin/users", { cookie: await signIn(OWNER) });
  assert.equal(response.status, 200);
  const { users } = await response.json();
  assert.ok(users.some((item) => item.email === STUDENT.email));
  assert.ok(users.every((item) => !("rut" in item)));
});

// Implements: REQ-SEC-01 — el rango protegido sale de `users.role`, no del correo.
test("refuses to change the rank of an account holding the owner rank", async () => {
  const cookie = await signIn(OWNER);
  const patch = (body) =>
    request("/api/admin/users", {
      method: "PATCH",
      cookie,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await patch({ userId: OWNER.id, role: "student" })).status, 400);
  assert.equal((await patch({ userId: STUDENT.id, role: "owner" })).status, 400);
  assert.equal((await patch({ userId: STUDENT.id, role: "teacher" })).status, 200);
  assert.equal((await patch({ userId: STUDENT.id, role: "student" })).status, 200);
});

test("password login and self-registration stay retired", async () => {
  assert.equal((await request("/api/auth/login", { method: "POST" })).status, 404);
  assert.equal((await request("/api/auth/register", { method: "POST" })).status, 404);
});

test("the notification bell is gone", async () => {
  assert.equal((await request("/api/notifications")).status, 404);
});

test("keeps the store badges as non-clickable placeholders", async () => {
  const source = await readFile(new URL("../app/access-screen.tsx", import.meta.url), "utf8");
  assert.match(source, /app-store-badge-es\.webp/i);
  assert.match(source, /google-play-badge-es\.webp/i);
  assert.doesNotMatch(source, /store-badge[^>]*href=/i);
});

test("uses the Google sign-in popup, never a redirect", async () => {
  const source = await readFile(new URL("../lib/firebase-client.ts", import.meta.url), "utf8");
  assert.match(source, /signInWithPopup/);
  assert.doesNotMatch(source, /signInWithRedirect|getRedirectResult/);
});

test("does not persist Firebase Storage download URLs", async () => {
  const source = await readFile(
    new URL("../lib/firebase-classroom-client.ts", import.meta.url),
    "utf8"
  );
  assert.doesNotMatch(source, /const fileUrl = await getDownloadURL/);
  assert.match(source, /export async function classroomFileUrl/);
});

test("keeps profile deletion and course paths locked down", async () => {
  const firestoreRules = await readFile(
    new URL("../firebase/firestore.rules", import.meta.url),
    "utf8"
  );
  const storageRules = await readFile(
    new URL("../firebase/storage.rules", import.meta.url),
    "utf8"
  );
  assert.match(firestoreRules, /allow delete: if isOwner\(\);/);
  assert.match(firestoreRules, /function validCourse\(courseId\) \{\s*return courseId\.matches/);
  assert.match(storageRules, /function validCourse\(courseId\) \{\s*return courseId\.matches/);
  /*
    Los conteos incluyen la definición de la función. CEO-7 retira `grades` de
    las escrituras cliente: Firestore conserva posts, progress, meta y submissions;
    Storage mantiene material docente y entregas. CEO-26 agrega el bloque acotado
    de mensajes privados por sección. REQ-PAGE agrega las secciones de la página;
    posts, contenido oculto y papelera comparten la guarda de validCourseContent.
  */
  assert.equal(
    firestoreRules.match(/validCourse\(courseId\)/g).length,
    8,
    "every course write path must be guarded by validCourse"
  );
  assert.equal(
    storageRules.match(/validCourse\(courseId\)/g).length,
    3,
    "every course upload path must be guarded by validCourse"
  );
  /*
    SPEC-010 endurece la escritura: ya no basta con ser docente, hay que dictar
    esa sección. CEO-7 endurece las notas otra vez: sólo la Function auditada las
    muta y ningún cliente puede escribir el estado ni la bitácora.
  */
  assert.match(
    firestoreRules,
    /match \/courses\/\{courseId\}\/grades\/\{userId\} \{[^}]*allow write: if false;/
  );
  assert.match(
    firestoreRules,
    /match \/courses\/\{courseId\}\/gradeAudit\/\{auditId\} \{[^}]*allow write: if false;/
  );
  assert.match(
    firestoreRules,
    /match \/courses\/\{courseId\}\/meta\/\{documentId\} \{[^}]*allow write: if teachesSection\(courseId\)[^;]*documentId != 'gradebook'/
  );
  assert.match(
    firestoreRules,
    /function teachesSection\(seccionId\) \{\s*return isOwner\(\) \|\| isTeacher\(\) && isEnrolled\(seccionId\);/
  );
});

test("serves the public pages as cacheable static responses", async () => {
  for (const path of ["/", "/privacidad"]) {
    const response = await request(path);
    assert.equal(response.status, 200);
    const cacheControl = response.headers.get("cache-control") ?? "";
    assert.doesNotMatch(cacheControl, /no-store/, `${path} must not be dynamically rendered`);
  }
  const html = await (await request("/")).text();
  assert.match(html, /https:\/\/ceoubb\.com\/opengraph-image\.jpg/);
});

test("caches the vendored assets and keeps the service worker fresh", async () => {
  const vendor = await request("/vendor/katex/katex.min.js");
  assert.equal(vendor.status, 200);
  assert.match(vendor.headers.get("cache-control") ?? "", /max-age=31536000/);
  assert.match(vendor.headers.get("cache-control") ?? "", /immutable/);

  const worker = await request("/sw.js");
  assert.match(worker.headers.get("cache-control") ?? "", /no-store/);

  assert.match(
    vendor.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/,
    "security headers must survive the cache rules"
  );
});

test("serves a non-blocking service worker", async () => {
  const response = await request("/sw.js");
  assert.equal(response.status, 200);
  const source = await response.text();
  assert.doesNotMatch(source, /await cache\.put/, "the cache write must not block the response");
  assert.match(source, /event\.waitUntil/);
  assert.match(source, /caches\.match\("\/"\)/, "the offline navigation fallback must survive");
});

// REQ-CAP-19 — cobertura offline mediante service worker sin duplicación nativa
test("covers the app offline from the service worker alone", async () => {
  const source = await (await request("/sw.js")).text();
  assert.match(
    source,
    /"\/manifest\.webmanifest"/,
    "the shell entry points must be precached on install"
  );
  assert.match(source, /vendor\\\//, "the immutable vendor assets must be served cache-first");

  const duplicated = new URL("../android/app/src/main/assets/www/", import.meta.url);
  await assert.rejects(
    access(duplicated),
    "the duplicated Android library tree must not come back"
  );
});

test("keeps the Firestore and Storage SDKs out of the initial page bundle", async () => {
  const html = await (await request("/")).text();
  const chunks = [
    ...new Set([...html.matchAll(/\/_next\/static\/chunks\/[^"]+?\.js/g)].map((match) => match[0])),
  ];
  assert.ok(chunks.length > 0, "the page must reference at least one client chunk");
  for (const chunk of chunks) {
    const source = await (await request(chunk)).text();
    assert.ok(
      !/(?:^|[^a-z0-9.-])firestore\.googleapis\.com(?:[^a-z0-9.-]|$)/i.test(source),
      `${chunk} still ships the Firestore SDK`
    );
    assert.ok(
      !/(?:^|[^a-z0-9.-])firebasestorage\.googleapis\.com(?:[^a-z0-9.-]|$)/i.test(source),
      `${chunk} still ships the Cloud Storage SDK`
    );
  }
});
