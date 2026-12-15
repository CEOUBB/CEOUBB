import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { NextRequest } from "next/server.js";
import { z } from "zod";
import { GET as interopContentGet } from "../app/api/interop/content/[grant]/[...path]/route.ts";
import { isTeacherPreviewEnabled } from "../app/preview/docente/teacher-preview-environment.ts";
import { roleForEmail } from "../lib/access-policy.ts";
import { PRODUCTION_FIREBASE_CONFIG, resolveFirebaseConfig } from "../lib/firebase-config.ts";
import { projectUserRoleToFirestore } from "../lib/services/enrollment-projection.ts";
import { firebaseCredentialIsActive } from "../lib/services/firebase-revocation.ts";
import { storageBucket } from "../lib/services/interop-storage.ts";

const require = createRequire(import.meta.url);
const generatedPolicySchema = z.object({
  roleForEmail: z.function({ input: [z.string()], output: z.string().nullable() }),
});
const generatedPolicy = generatedPolicySchema.parse(
  require("../firebase/functions/generated/access-policy.js")
);

function restoreEnv(snapshot: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
}

async function loadProxy(): Promise<{ proxy: (request: NextRequest) => Response }> {
  const source = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");
  const stripped = stripTypeScriptTypes(source);
  const nextServerUrl = pathToFileURL(require.resolve("next/server")).href;
  const qaRuntimeUrl = pathToFileURL(resolve("lib/qa-runtime.ts")).href;
  const sessionCookieUrl = pathToFileURL(resolve("lib/session-cookie.ts")).href;
  const rewritten = stripped
    .replace(/from\s+"next\/server"/g, `from "${nextServerUrl}"`)
    .replace(/from\s+"\.\/lib\/qa-runtime"/g, `from "${qaRuntimeUrl}"`)
    .replace(/from\s+"\.\/lib\/session-cookie"/g, `from "${sessionCookieUrl}"`);
  const loaded: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(rewritten, "utf8").toString("base64")}`
  );
  const proxySchema = z.object({
    proxy: z.function({
      input: [z.instanceof(NextRequest)],
      output: z.instanceof(Response),
    }),
  });
  return proxySchema.parse(loaded);
}

test("REQ-SEC-01: roleForEmail exige parte local no vacía sin @ ni espacios y coincide con política compilada", () => {
  const invalid = [
    "@alumnos.ubiobio.cl",
    "@ubiobio.cl",
    "  @alumnos.ubiobio.cl  ",
    "a@b@ubiobio.cl",
    "a@b@alumnos.ubiobio.cl",
    "user name@ubiobio.cl",
    "user\tname@alumnos.ubiobio.cl",
  ];
  for (const email of invalid) {
    assert.equal(roleForEmail(email), null, `${email} debe rechazarse`);
    assert.equal(
      generatedPolicy.roleForEmail(email),
      null,
      `${email} debe rechazarse en Functions`
    );
  }

  assert.equal(roleForEmail("estudiante@alumnos.ubiobio.cl"), "student");
  assert.equal(roleForEmail("  Docente.Prueba@Ubiobio.cl  "), "teacher");
  assert.equal(generatedPolicy.roleForEmail("estudiante@alumnos.ubiobio.cl"), "student");
  assert.equal(generatedPolicy.roleForEmail("  Docente.Prueba@Ubiobio.cl  "), "teacher");
});

test("REQ-SEC-10: firebaseCredentialIsActive y projectUserRoleToFirestore fallan cerrados en producción sin credenciales", async (t) => {
  const snapshot = {
    CEOUBB_ENVIRONMENT: process.env.CEOUBB_ENVIRONMENT,
    NEXT_PUBLIC_CEOUBB_ENVIRONMENT: process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT,
    FIREBASE_SERVICE_ACCOUNT_EMAIL: process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL,
    FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY,
    CEOUBB_QA: process.env.CEOUBB_QA,
    NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
  };
  t.after(() => restoreEnv(snapshot));

  process.env.CEOUBB_ENVIRONMENT = "production";
  process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT = "production";
  process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "";
  process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = "";
  delete process.env.CEOUBB_QA;
  delete process.env.NEXT_PUBLIC_CEOUBB_QA;

  const syntheticJwt = `header.${Buffer.from(
    JSON.stringify({ sub: "student-1", auth_time: 1000 })
  ).toString("base64url")}.signature`;

  await assert.rejects(
    () => firebaseCredentialIsActive(syntheticJwt, "student-1"),
    /FIREBASE_SERVICE_ACCOUNT_MISSING/
  );
  await assert.rejects(
    () => projectUserRoleToFirestore("firebase:student-1", "teacher"),
    /FIREBASE_SERVICE_ACCOUNT_MISSING/
  );

  // En preview local sin cuenta de servicio mantiene degradación controlada para smoke tests.
  process.env.CEOUBB_ENVIRONMENT = "preview";
  process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT = "preview";
  assert.equal(await firebaseCredentialIsActive(syntheticJwt, "student-1"), true);
  await assert.doesNotReject(() => projectUserRoleToFirestore("firebase:student-1", "teacher"));
});

test("REQ-DOC-01: isTeacherPreviewEnabled falla cerrado cuando NODE_ENV=production y CEOUBB_ENVIRONMENT está vacío", (t) => {
  const snapshot = {
    NODE_ENV: process.env.NODE_ENV,
    CEOUBB_ENVIRONMENT: process.env.CEOUBB_ENVIRONMENT,
    NEXT_PUBLIC_CEOUBB_ENVIRONMENT: process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  t.after(() => restoreEnv(snapshot));

  Object.assign(process.env, { NODE_ENV: "production" });
  delete process.env.CEOUBB_ENVIRONMENT;
  delete process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT;
  delete process.env.VERCEL_ENV;

  assert.equal(isTeacherPreviewEnabled(), false);
  assert.equal(isTeacherPreviewEnabled("development"), false);
  assert.equal(isTeacherPreviewEnabled("production"), false);
  assert.equal(isTeacherPreviewEnabled("preview"), true);
  assert.equal(isTeacherPreviewEnabled("staging"), true);
});

test("REQ-STG-01: storageBucket resuelve dinámicamente el bucket de staging/preview sin filtrar a producción", (t) => {
  const snapshot = {
    FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    CEOUBB_QA: process.env.CEOUBB_QA,
    NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
  };
  t.after(() => restoreEnv(snapshot));

  delete process.env.CEOUBB_QA;
  delete process.env.NEXT_PUBLIC_CEOUBB_QA;
  delete process.env.FIREBASE_STORAGE_BUCKET;
  delete process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  process.env.FIREBASE_PROJECT_ID = "centro-de-estudio-ubb-staging";
  assert.equal(storageBucket(), "centro-de-estudio-ubb-staging.firebasestorage.app");

  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = "custom-staging.firebasestorage.app";
  assert.equal(storageBucket(), "custom-staging.firebasestorage.app");

  process.env.FIREBASE_STORAGE_BUCKET = "explicit-bucket.firebasestorage.app";
  assert.equal(storageBucket(), "explicit-bucket.firebasestorage.app");
});

test("REQ-STG-04: resolveFirebaseConfig rechaza preview parcial o apuntando explícitamente a producción", () => {
  assert.throws(
    () =>
      resolveFirebaseConfig({
        NEXT_PUBLIC_CEOUBB_ENVIRONMENT: "preview",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "centro-de-estudio-ubb-staging",
      }),
    /STAGING_CONFIG_INCOMPLETE/
  );
  assert.throws(
    () =>
      resolveFirebaseConfig({
        NEXT_PUBLIC_CEOUBB_ENVIRONMENT: "preview",
        NEXT_PUBLIC_FIREBASE_API_KEY: "preview-key",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "centro-de-estudio-ubb.firebaseapp.com",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "centro-de-estudio-ubb",
        NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "centro-de-estudio-ubb.firebasestorage.app",
        NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456789",
        NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:preview",
      }),
    /PRODUCTION_TARGET_REJECTED/
  );
  // Smoke local preview con 0 variables de Firebase no debe romper next start.
  assert.deepEqual(
    resolveFirebaseConfig({ NEXT_PUBLIC_CEOUBB_ENVIRONMENT: "preview" }),
    PRODUCTION_FIREBASE_CONFIG
  );
});

test("REQ-QMD-05: ruta de contenido interop ignora X-Forwarded-Host falsificado desde el host del portal", async (t) => {
  const snapshot = {
    INTEROP_PLATFORM_ORIGIN: process.env.INTEROP_PLATFORM_ORIGIN,
    INTEROP_CONTENT_ORIGIN: process.env.INTEROP_CONTENT_ORIGIN,
    CEOUBB_QA: process.env.CEOUBB_QA,
    NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
  };
  t.after(() => restoreEnv(snapshot));

  process.env.INTEROP_PLATFORM_ORIGIN = "https://ceoubb.com";
  process.env.INTEROP_CONTENT_ORIGIN = "https://contenido.ceoubb.com";
  delete process.env.CEOUBB_QA;
  delete process.env.NEXT_PUBLIC_CEOUBB_QA;

  const forgedRequest = new Request("https://ceoubb.com/api/interop/content/invalid-token/player", {
    headers: {
      "x-forwarded-host": "contenido.ceoubb.com",
      "x-forwarded-proto": "https",
      host: "contenido.ceoubb.com",
    },
  });
  const forgedResponse = await interopContentGet(forgedRequest, {
    params: Promise.resolve({ grant: "invalid-token", path: ["player"] }),
  });
  assert.equal(forgedResponse.status, 403);

  const isolatedRequest = new Request(
    "https://contenido.ceoubb.com/api/interop/content/invalid-token/player"
  );
  const isolatedResponse = await interopContentGet(isolatedRequest, {
    params: Promise.resolve({ grant: "invalid-token", path: ["player"] }),
  });
  assert.equal(isolatedResponse.status, 401);
});

test("REQ-QMD-05: proxy.ts devuelve 404 con no-store para /api/interop/content/ en el host principal", async (t) => {
  const snapshot = {
    INTEROP_CONTENT_ORIGIN: process.env.INTEROP_CONTENT_ORIGIN,
    CEOUBB_QA: process.env.CEOUBB_QA,
    NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
  };
  t.after(() => restoreEnv(snapshot));

  process.env.INTEROP_CONTENT_ORIGIN = "https://contenido.ceoubb.com";
  delete process.env.CEOUBB_QA;
  delete process.env.NEXT_PUBLIC_CEOUBB_QA;

  const { proxy } = await loadProxy();

  const blockedOnPlatform = proxy(
    new NextRequest("https://ceoubb.com/api/interop/content/some-grant/player")
  );
  assert.equal(blockedOnPlatform.status, 404);
  assert.equal(blockedOnPlatform.headers.get("cache-control"), "no-store");

  const allowedOnContentHost = proxy(
    new NextRequest("https://contenido.ceoubb.com/api/interop/content/some-grant/player")
  );
  assert.equal(allowedOnContentHost.status, 200);

  const blockedNonContentOnContentHost = proxy(
    new NextRequest("https://contenido.ceoubb.com/campus")
  );
  assert.equal(blockedNonContentOnContentHost.status, 404);
});

test("REQ-SEC-11: /sentry-example-page bloquea producción con notFound(), declara noindex y evita emojis", async (t) => {
  const pageSource = await readFile(
    new URL("../app/sentry-example-page/page.tsx", import.meta.url),
    "utf8"
  );
  const clientSource = await readFile(
    new URL("../app/sentry-example-page/SentryExampleClient.tsx", import.meta.url),
    "utf8"
  );

  assert.doesNotMatch(pageSource, /^["']use client["']/m);
  assert.match(pageSource, /export const dynamic = "force-dynamic";/);
  assert.match(pageSource, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  assert.match(pageSource, /notFound\(\)/);

  assert.doesNotMatch(clientSource, /[⚡🔥❌✅]/u);
  assert.match(clientSource, /@phosphor-icons\/react/);

  // Comprobación conductual de la guarda de servidor en producción vs desarrollo.
  const withoutJsx = pageSource.replace(/<SentryExampleClient\s*\/>/, '"SENTRY_CLIENT_RENDERED"');
  const stripped = stripTypeScriptTypes(withoutJsx)
    .replace(/import\s+\{\s*notFound\s*\}\s+from\s+"next\/navigation";/, "")
    .replace(/import\s+\{\s*SentryExampleClient\s*\}\s+from\s+"\.\/SentryExampleClient";/, "");
  const runnable = `
    function notFound() { throw new Error("NEXT_NOT_FOUND"); }
    ${stripped}
  `;
  const mod: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(runnable, "utf8").toString("base64")}`
  );
  const pageModule = z
    .object({
      default: z.function({ input: [], output: z.unknown() }),
      dynamic: z.string(),
      metadata: z.object({
        robots: z.object({ index: z.boolean(), follow: z.boolean() }),
      }),
    })
    .parse(mod);
  assert.equal(pageModule.dynamic, "force-dynamic");
  assert.deepEqual(pageModule.metadata.robots, { index: false, follow: false });

  const previousNodeEnv = process.env.NODE_ENV;
  t.after(() => restoreEnv({ NODE_ENV: previousNodeEnv }));

  Object.assign(process.env, { NODE_ENV: "production" });
  assert.throws(() => pageModule.default(), /NEXT_NOT_FOUND/);

  Object.assign(process.env, { NODE_ENV: "development" });
  assert.equal(pageModule.default(), "SENTRY_CLIENT_RENDERED");
});

test("REQ-STG-01: wrangler.jsonc aísla buckets, endurece staging y activa observabilidad acotada", async () => {
  const raw = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  const withoutComments = raw.replace(/^\s*\/\/.*$/gm, "");
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, "$1");
  const config = z
    .object({
      observability: z.object({
        enabled: z.boolean(),
        traces: z.object({
          enabled: z.boolean(),
          head_sampling_rate: z.number(),
        }),
      }),
      vars: z.record(z.string(), z.string()),
      env: z.object({
        staging: z.object({
          workers_dev: z.boolean(),
          preview_urls: z.boolean(),
          vars: z.record(z.string(), z.string()),
        }),
        preview: z.object({
          workers_dev: z.boolean(),
          preview_urls: z.boolean(),
          vars: z.record(z.string(), z.string()),
        }),
      }),
    })
    .parse(JSON.parse(withoutTrailingCommas));

  assert.equal(config.observability.enabled, true);
  assert.equal(config.observability.traces.enabled, true);
  assert.equal(config.observability.traces.head_sampling_rate, 0.1);
  assert.equal(config.vars.FIREBASE_STORAGE_BUCKET, "centro-de-estudio-ubb.firebasestorage.app");
  assert.equal(config.env.staging.workers_dev, false);
  assert.equal(config.env.staging.preview_urls, false);
  assert.equal(
    config.env.staging.vars.FIREBASE_STORAGE_BUCKET,
    "centro-de-estudio-ubb-staging.firebasestorage.app"
  );
  assert.equal(
    config.env.preview.vars.FIREBASE_STORAGE_BUCKET,
    "centro-de-estudio-ubb-staging.firebasestorage.app"
  );
});
