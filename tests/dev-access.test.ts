import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { TestContext } from "node:test";
import test from "node:test";
import { z } from "zod";
import { requestDevAccess } from "../lib/dev-access.ts";

type FetchCall = {
  method: string | undefined;
  body: unknown;
  headers: Headers;
};

function mockFetch(t: TestContext, respond: (callNumber: number) => number): FetchCall[] {
  const calls: FetchCall[] = [];
  t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      method: init?.method,
      body: init?.body,
      headers: new Headers(init?.headers),
    });
    return new Response(null, { status: respond(calls.length) });
  });
  return calls;
}

test("con 200 no pide clave y hace una sola peticion sin cabecera", async (t) => {
  const calls = mockFetch(t, () => 200);
  let asked = 0;
  const response = await requestDevAccess("student", () => {
    asked += 1;
    return "clave";
  });
  assert.equal(response.status, 200);
  assert.equal(asked, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.has("x-dev-auth-secret"), false);
});

test("con 404 y luego 200 pide clave una vez y repite la peticion con la cabecera recortada", async (t) => {
  const calls = mockFetch(t, (callNumber) => (callNumber === 1 ? 404 : 200));
  let asked = 0;
  const response = await requestDevAccess("teacher", () => {
    asked += 1;
    return "  secreta  ";
  });
  assert.equal(response.status, 200);
  assert.equal(asked, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].headers.get("x-dev-auth-secret"), "secreta");
  assert.equal(calls[1].method, calls[0].method);
  assert.equal(calls[1].body, calls[0].body);
  assert.equal(calls[1].headers.get("content-type"), calls[0].headers.get("content-type"));
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].headers.get("content-type"), "application/json");
});

test("con 404 y clave nula, vacia o solo espacios hace una sola peticion y devuelve el 404", async (t) => {
  for (const key of [null, "", "   ", "\t \n"]) {
    await t.test(`clave ${JSON.stringify(key)}`, async (subtest) => {
      const calls = mockFetch(subtest, () => 404);
      let asked = 0;
      const response = await requestDevAccess("student", () => {
        asked += 1;
        return key;
      });
      assert.equal(response.status, 404);
      assert.equal(asked, 1);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].headers.has("x-dev-auth-secret"), false);
    });
  }
});

test("con 404 dos veces hace exactamente dos peticiones y una pregunta", async (t) => {
  const calls = mockFetch(t, () => 404);
  let asked = 0;
  const response = await requestDevAccess("student", () => {
    asked += 1;
    return "reintento";
  });
  assert.equal(response.status, 404);
  assert.equal(asked, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].headers.get("x-dev-auth-secret"), "reintento");
});

test("con 403 no pide clave", async (t) => {
  const calls = mockFetch(t, () => 403);
  let asked = 0;
  const response = await requestDevAccess("teacher", () => {
    asked += 1;
    return "clave";
  });
  assert.equal(response.status, 403);
  assert.equal(asked, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.has("x-dev-auth-secret"), false);
});

test("wrangler.jsonc vacia los crons de preview y conserva los de primer nivel", async () => {
  const raw = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  const withoutComments = raw.replace(/^\s*\/\/.*$/gm, "");
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, "$1");
  const config = z
    .object({
      triggers: z.object({ crons: z.array(z.string()) }),
      env: z.object({
        preview: z.object({
          triggers: z.object({ crons: z.array(z.string()) }),
        }),
      }),
    })
    .parse(JSON.parse(withoutTrailingCommas));

  assert.deepEqual(config.env.preview.triggers.crons, []);
  assert.deepEqual(config.triggers.crons, ["30 5 * * *", "*/5 * * * *"]);
});
