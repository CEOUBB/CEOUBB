import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import {
  googleKeySet,
  memoryNamespace,
  serviceAccountKey,
  signedIdToken,
} from "./helpers/cloudflare-backend.ts";

const PROJECT = "centro-de-estudio-ubb";
const { handleBackend } = await import("../cloudflare/backend.ts");
const { parseFileTarget } = await import("../cloudflare/files.ts");
const { getMessaging, MAX_TOKENS_PER_INVOCATION } = await import("../cloudflare/messaging.ts");
const { verifyRequest } = await import("../cloudflare/id-token.ts");
const { decodeValue, encodeValue, Timestamp } = await import("../cloudflare/firestore.ts");
const { bindRuntime } = await import("../cloudflare/runtime.ts");

const context = { waitUntil: () => undefined };
let fcm: (token: string) => Response = () => Response.json({ name: "ok" });

beforeEach(() => {
  process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL = "service@example.test";
  process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY = serviceAccountKey;
  mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);

    if (url.includes("securetoken@system")) return googleKeySet();

    if (url.startsWith("https://oauth2.googleapis.com/")) {
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    }

    if (url.startsWith("https://fcm.googleapis.com/")) {
      const body: unknown = JSON.parse(String(init?.body));
      assert.ok(body && typeof body === "object" && "message" in body);
      const message = body.message;
      assert.ok(message && typeof message === "object" && "token" in message);
      return fcm(String(message.token));
    }
    throw new Error(`Petición inesperada: ${url}`);
  });
});

afterEach(() => {
  mock.restoreAll();
  fcm = () => Response.json({ name: "ok" });
});

function bearer(token: string) {
  return new Request("https://ceoubb.com/api/files/x", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

// Implements: REQ-CF-02
test("REQ-CF-02 acepta sólo identidades firmadas por Google para este proyecto", async () => {
  const valid = signedIdToken(PROJECT, { sub: "uid-1", email: "a@ubiobio.cl" });
  assert.equal((await verifyRequest(bearer(valid)))?.uid, "uid-1");
  const [header, , signature] = valid.split(".");
  const [, forgedClaims] = signedIdToken(PROJECT, { sub: "uid-2" }).split(".");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = Buffer.from(JSON.stringify({ alg: "none", kid: "test-key" })).toString(
    "base64url"
  );

  for (const token of [
    `${header}.${forgedClaims}.${signature}`,
    `${unsigned}.${forgedClaims}.`,
    signedIdToken("otro-proyecto", { sub: "uid-1" }),
    signedIdToken(PROJECT, { sub: "uid-1", exp: now - 1 }),
    signedIdToken(PROJECT, { sub: "" }),
    "no.es.token",
  ]) {
    assert.equal(await verifyRequest(bearer(token)), null);
  }
});

// Implements: REQ-CF-01, REQ-CF-02
test("REQ-CF-01 responde con el protocolo de callables y no expone otras funciones", async () => {
  const token = signedIdToken(PROJECT, { sub: "uid-1", email: "a@ubiobio.cl" });
  const call = (name: string, headers: Record<string, string>) =>
    handleBackend(
      new Request(`https://ceoubb.com/api/functions/${name}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: {} }),
      }),
      { CRON_SECRET: "secreto" },
      context
    );
  const authorized = { Authorization: `Bearer ${token}` };
  assert.equal((await call("saveAuditedGradebook", {})).status, 401);
  assert.equal((await call("_deliver", authorized)).status, 401);

  for (const hidden of ["deleteMyAccount", "publishScheduledCourseContent", "constructor"]) {
    assert.equal((await call(hidden, authorized)).status, 404);
  }
  const rejected = await call("saveAuditedGradebook", authorized);
  assert.equal(rejected.status, 400);
  assert.match(rejected.headers.get("cache-control") ?? "", /private, no-store/);
  const payload: unknown = await rejected.json();
  assert.ok(payload && typeof payload === "object" && "error" in payload);
  assert.partialDeepStrictEqual(payload, { error: { status: "INVALID_ARGUMENT" } });
});

// Implements: REQ-CF-03
test("REQ-CF-03 sólo reconoce rutas canónicas de material y entregas", () => {
  assert.deepEqual(parseFileTarget("/api/files/courses/calculo-1/uid/1_gu%C3%ADa.pdf"), {
    key: "courses/calculo-1/uid/1_guía.pdf",
    courseId: "calculo-1",
    ownerUid: "uid",
    evalId: null,
  });
  assert.equal(
    parseFileTarget("/api/files/courses/calculo-1/submissions/ev/uid/a.pdf")?.evalId,
    "ev"
  );

  for (const path of [
    "avatars/uid/profile.png",
    "interop/calculo-1/id/original.zip",
    "courses/calculo-1/submissions/a.pdf",
    "courses/calculo-1/uid/%2E%2E",
    "courses/calculo-1/uid/a%2Fb.pdf",
    "courses/calculo-1/uid/a%5Cb.pdf",
    "courses/calculo-1/uid/a%00.pdf",
    "courses/calculo-1/uid/%E0%A4%A",
    "courses/calculo-1//a.pdf",
    "courses/Calculo/uid/a.pdf",
    `courses/calculo-1/uid/${"a".repeat(600)}`,
  ]) {
    assert.equal(parseFileTarget(`/api/files/${path}`), null, path);
  }
});

// Implements: REQ-CF-04
test("REQ-CF-04 reparte los envíos y sólo da de baja los dispositivos inexistentes", async () => {
  const delegated: number[] = [];
  const env = {
    FILES: memoryNamespace(),
    CRON_SECRET: "secreto",
    WORKER_SELF_REFERENCE: {
      async fetch(request: Request) {
        const body: unknown = await request.clone().json();
        assert.ok(body && typeof body === "object" && "tokens" in body);
        assert.ok(Array.isArray(body.tokens));
        delegated.push(body.tokens.length);
        return handleBackend(request, env, context);
      },
    },
  };
  bindRuntime(env);
  fcm = (token) => {
    if (token === "t0") {
      return Response.json(
        { error: { message: "gone", details: [{ errorCode: "UNREGISTERED" }] } },
        { status: 404 }
      );
    }

    if (token === "t1") {
      return Response.json(
        {
          error: { message: "Invalid JSON payload", details: [{ errorCode: "INVALID_ARGUMENT" }] },
        },
        { status: 400 }
      );
    }
    return Response.json({ name: "ok" });
  };
  const tokens = Array.from({ length: MAX_TOKENS_PER_INVOCATION * 2 + 1 }, (_, i) => `t${i}`);
  const result = await getMessaging().sendEachForMulticast({ android: {}, tokens });
  assert.deepEqual(delegated, [MAX_TOKENS_PER_INVOCATION, MAX_TOKENS_PER_INVOCATION, 1]);
  assert.equal(result.successCount, tokens.length - 2);
  assert.equal(result.responses[0].error?.code, "messaging/registration-token-not-registered");
  assert.equal(result.responses[1].error?.code, "messaging/unknown-error");
});

// Implements: REQ-CF-01
test("REQ-CF-01 conserva los valores de Firestore al ir y volver", () => {
  const value = {
    text: "ñ",
    whole: 7,
    decimal: 5.5,
    flag: false,
    empty: null,
    list: [1, { deep: "x" }],
    at: Timestamp.fromMillis(1_760_000_000_123),
  };
  assert.deepEqual(decodeValue(encodeValue(value)), value);
  assert.throws(() => encodeValue(undefined));
});
