import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { QA_SCENARIOS } from "./catalog.ts";

test("every shipped App Router page has an explicit QA catalog source mapping", () => {
  const mapped = new Set(QA_SCENARIOS.flatMap((scenario) => scenario.sources));
  const pages = readdirSync("app", { recursive: true })
    .map((path) => String(path).replaceAll("\\", "/"))
    .filter((path) => /(?:^|\/)page\.[jt]sx?$/.test(path));
  assert.ok(pages.length > 0);
  for (const path of pages) {
    assert.ok(mapped.has(`app/${path}`), `Shipped route missing from QA inventory: app/${path}`);
  }
});

const UNMOUNTED = ["app/components/AcademicProse.tsx", "components/AnimatedUnderlineLink.tsx"];

// Implements: REQ-QA-14
test("every interface file belongs to at least one QA scenario", () => {
  const mapped = new Set(QA_SCENARIOS.flatMap((scenario) => scenario.sources));
  const missing = ["app", "components"]
    .flatMap((root) =>
      readdirSync(root, { recursive: true }).map(
        (path) => `${root}/${String(path).replaceAll("\\", "/")}`
      )
    )
    .filter((path) => path.endsWith(".tsx") && !mapped.has(path) && !UNMOUNTED.includes(path));
  assert.deepEqual(missing, [], "Register these files in the QA catalog with their states");
});
