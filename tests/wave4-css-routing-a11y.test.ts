import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildCampusUrl, parseCampusUrl, screenAllowed } from "../app/portal-url.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://ceoubb.com";

function readRepoFile(relativePath: string): Promise<string> {
  return readFile(path.join(REPO_ROOT, relativePath), "utf8");
}

// Implements: REQ-NAV-URL-01
test("parseCampusUrl accepts every campus screen and rejects unknown views", () => {
  for (const screen of [
    "courses",
    "notifications",
    "calendar",
    "resources",
    "teacher",
    "admin",
    "settings",
  ] as const) {
    assert.deepEqual(parseCampusUrl(`?vista=${screen}`), { screen, courseId: null });
  }
  assert.deepEqual(parseCampusUrl("?vista=course&curso=sec-1"), {
    screen: "course",
    courseId: "sec-1",
  });
  assert.deepEqual(parseCampusUrl(""), { screen: "courses", courseId: null });
  assert.deepEqual(parseCampusUrl("?vista=hack"), { screen: "courses", courseId: null });
  assert.deepEqual(parseCampusUrl("?vista=course"), { screen: "courses", courseId: null });
  assert.deepEqual(parseCampusUrl("?vista=calendar&curso=sec-1"), {
    screen: "calendar",
    courseId: null,
  });
});

// Implements: REQ-NAV-URL-01
test("buildCampusUrl keeps /campus clean and drops params scoped to the previous screen", () => {
  assert.equal(
    buildCampusUrl(`${ORIGIN}/campus?vista=calendar`, { screen: "courses", courseId: null }),
    "/campus"
  );
  assert.equal(
    buildCampusUrl(`${ORIGIN}/campus?busqueda=algebra`, { screen: "course", courseId: "sec-1" }),
    "/campus?vista=course&curso=sec-1"
  );
  assert.equal(
    buildCampusUrl(`${ORIGIN}/campus?vista=admin&q=ana&page=3&utm=x`, {
      screen: "teacher",
      courseId: null,
    }),
    "/campus?vista=teacher&utm=x"
  );
  assert.equal(
    buildCampusUrl(`${ORIGIN}/campus?vista=admin&q=ana&page=3`, {
      screen: "admin",
      courseId: null,
    }),
    "/campus?vista=admin&q=ana&page=3"
  );
});

test("screenAllowed keeps teacher and admin views behind their roles", () => {
  assert.equal(screenAllowed("admin", "teacher"), false);
  assert.equal(screenAllowed("admin", "owner"), true);
  assert.equal(screenAllowed("teacher", "student"), false);
  assert.equal(screenAllowed("teacher", "teacher"), true);
  assert.equal(screenAllowed("calendar", "student"), true);
});

test("base resets live in @layer base and the classroom has no nested main landmark", async () => {
  const [globals, classroom, core] = await Promise.all([
    readRepoFile("app/globals.css"),
    readRepoFile("app/views/classroom/ClassroomView.tsx"),
    readRepoFile("app/usePortalCore.tsx"),
  ]);

  const layer = globals.slice(globals.indexOf("@layer base {"));
  assert.ok(globals.includes("@layer base {"));
  assert.match(layer.slice(0, layer.indexOf("\n}\n")), /:focus-visible \{/);
  assert.doesNotMatch(classroom, /<main\b/);
  assert.match(core, /window\.addEventListener\("popstate", syncFromUrl\)/);
  assert.match(core, /window\.history\.pushState\(/);
});
