import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AccessError, accessErrorMessage } from "../lib/access-errors.ts";
import { ACCESS_REJECTION_MESSAGE } from "../lib/access-policy.ts";

function coded(code: string, message = `Firebase: Error (${code}).`) {
  return Object.assign(new Error(message), { code });
}

test("native Google failures without a code reach the user in Spanish", () => {
  const cases: [string, RegExp][] = [
    ["[16] Account reauth failed.", /no pudo validar esta instalación/],
    ["[28444] Developer console is not set up correctly.", /no pudo validar esta instalación/],
    ["activity is cancelled by the user.", /Cancelaste/],
    ["Authorization canceled.", /Cancelaste/],
    ["No credentials available", /Agrega tu correo institucional/],
    ["A network error (such as timeout) has occurred.", /Revisa tu internet/],
    ["Failed to fetch", /Revisa tu internet/],
  ];
  for (const [message, expected] of cases) {
    assert.match(accessErrorMessage(new Error(message)), expected, message);
  }
});

test("Firebase codes never expose the SDK text", () => {
  for (const code of [
    "auth/popup-closed-by-user",
    "auth/cancelled-popup-request",
    "auth/popup-blocked",
    "auth/network-request-failed",
    "auth/user-disabled",
    "auth/too-many-requests",
    "auth/unmapped-code",
  ]) {
    assert.doesNotMatch(accessErrorMessage(coded(code)), /Firebase|auth\//, code);
  }
});

test("portal messages survive untouched, including text that resembles a native failure", () => {
  assert.equal(accessErrorMessage(new Error(ACCESS_REJECTION_MESSAGE)), ACCESS_REJECTION_MESSAGE);
  assert.equal(
    accessErrorMessage(new AccessError("Vuelve a autenticarte con Google.")),
    "Vuelve a autenticarte con Google."
  );
});

test("empty and unknown causes always produce a visible message", () => {
  for (const cause of [new Error(""), new AccessError(""), undefined, null, "x", { code: 7 }]) {
    assert.equal(accessErrorMessage(cause), "No fue posible continuar. Intenta nuevamente.");
  }
});

test("the access screen translates failures and closes a session the server refused", async () => {
  const source = await readFile(new URL("../app/access-screen.tsx", import.meta.url), "utf8");
  assert.match(source, /setError\(accessErrorMessage\(cause\)\)/);
  assert.match(source, /signOutOfFirebase\(\)/);
});
