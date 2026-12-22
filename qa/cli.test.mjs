import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { QA_PROJECTS, parseArgs, selectProjects, selectScenarios } from "../scripts/qa/options.mjs";
import { writeReport } from "../scripts/qa/report.mjs";
import { writeGallery } from "../scripts/qa/gallery.mjs";
import { chromiumExecutable } from "../scripts/qa/runtime.mjs";

const scenarios = [
  { id: "login-ready", area: "auth", critical: true, sources: ["app/Portal.tsx"] },
  {
    id: "quiz-ready",
    area: "quizzes",
    critical: false,
    sources: ["app/views/classroom/StudentQuizzes.tsx"],
  },
  { id: "calendar-ready", area: "calendar", critical: false, sources: ["app/views/calendar/"] },
];

test("explicit selection is discoverable and rejects typos and empty matches", () => {
  assert.equal(parseArgs(["--area", "cuestionarios", "--list"]).area, "quizzes");
  assert.equal(parseArgs(["--area", "publicacion"]).area, "publications");
  assert.equal(parseArgs([]).dev, undefined);
  assert.equal(parseArgs(["--dev"]).dev, true);
  assert.throws(() => parseArgs(["--staging", "--dev"]), /cannot be combined/);
  assert.throws(() => parseArgs(["--production"]), /Unknown option/);
  assert.throws(() => parseArgs(["--compare", "qa-results/earlier"]), /requires --capture/);
  assert.throws(() => parseArgs(["--capture", "--explore"]), /together/);
  assert.throws(() => parseArgs(["--capture", "--browser", "webkit-critical"]), /Chromium/);
  assert.throws(() => parseArgs(["--browser", "chromium-1024"]), /Unknown browser project/);
  assert.throws(() => parseArgs(["--critical", "--all"]), /together/);
  assert.throws(() => parseArgs(["--explore", "--browser", "api"]), /browser project/);
  assert.throws(() => parseArgs(["--unknown"]), /Unknown option/);
  assert.throws(() => parseArgs(["--scenario"]), /value/);
  assert.throws(() => parseArgs(["--all", "--area", "quizzes"]), /together/);
  assert.equal(parseArgs(["--shard", "1/4"]).shard, "1/4");
  assert.throws(() => parseArgs(["--shard", "invalid"]), /format/);
  assert.throws(() => parseArgs(["--shard", "5/4"]), /greater than total/);
  assert.throws(() => parseArgs(["--staging", "--shard", "1/4"]), /Staging cannot/);
  assert.throws(() => parseArgs(["--shard", "1/9007199254740992"]), /safe integers/);
  assert.throws(() => selectScenarios(scenarios, { scenario: "typo" }, []), /No scenarios/);
  assert.throws(
    () => selectScenarios(scenarios, { scenario: "typo", shard: "1/4" }, []),
    /No scenarios/
  );
});

test("shard partitioning divides scenarios deterministically", () => {
  assert.deepEqual(selectScenarios(scenarios, { shard: "1/2", list: true }, []).ids, [
    "login-ready",
    "calendar-ready",
  ]);
  assert.deepEqual(selectScenarios(scenarios, { shard: "2/2", list: true }, []).ids, [
    "quiz-ready",
  ]);
  assert.equal(selectScenarios(scenarios, { shard: "4/4", list: true }, []).ids.length, 0);
});

test("critical selection and projects keep pull requests bounded and captures complete", () => {
  assert.deepEqual(selectScenarios(scenarios, { critical: true }, []).ids, ["login-ready"]);
  assert.deepEqual(selectScenarios(scenarios, { capture: true }, []).ids.length, 3);
  assert.deepEqual(selectProjects({ critical: true, shard: "1/3" }), ["chromium-1440", "api"]);
  assert.deepEqual(selectProjects({ critical: true, shard: "2/3" }), ["chromium-1440"]);
  assert.deepEqual(selectProjects({ area: "quizzes" }), ["chromium-1440"]);
  assert.deepEqual(selectProjects({ capture: true }), ["chromium-390", "chromium-1440"]);
  assert.equal(selectProjects({ capture: true, all: true }).length, 4);
  assert.deepEqual(selectProjects({ all: true }).slice(-3), [
    "firefox-critical",
    "webkit-critical",
    "api",
  ]);
});

test("affected selection includes critical journeys and falls back for unknown/shared source", () => {
  assert.deepEqual(selectScenarios(scenarios, {}, ["app/views/calendar/CalendarView.tsx"]).ids, [
    "login-ready",
    "calendar-ready",
  ]);
  assert.equal(selectScenarios(scenarios, {}, ["app/new-feature.tsx"]).ids.length, 3);
  assert.equal(selectScenarios(scenarios, {}, ["lib/auth.ts"]).ids.length, 3);
  assert.equal(selectScenarios(scenarios, {}, ["docs/example.md"]).ids.length, 1);
  assert.equal(selectScenarios(scenarios, {}, [".agents/.test-hashes.json"]).ids.length, 1);
  assert.equal(selectScenarios(scenarios, {}, ["tests/grades.test.ts"]).ids.length, 1);
  assert.equal(selectScenarios(scenarios, {}, [".github/workflows/ci.yml"]).ids.length, 1);
  assert.equal(selectScenarios(scenarios, {}, [".jules/bolt.md"]).ids.length, 1);
  assert.equal(selectScenarios(scenarios, {}, null).ids.length, 3);
});

test("an explicit catalog request lists everything without requiring runtime prerequisites", () => {
  assert.equal(selectScenarios(scenarios, { list: true }, []).ids.length, 3);
  assert.deepEqual(selectScenarios(scenarios, { area: "quizzes" }, []).ids, ["quiz-ready"]);
  assert.equal(parseArgs(["--explore", "--scenario", "quiz-ready"]).explore, true);
});

test("reports require evidence per viewport and never turn empty, failed or skipped runs green", async () => {
  const output = await mkdtemp(join(tmpdir(), "ceoubb-qa-report-"));
  const manifest = {
    runId: "report-check",
    projects: QA_PROJECTS,
    scenarios: [{ id: "auth.session", critical: true, checkpoints: ["ready"] }],
  };
  const result = (projectName, status = "passed") => ({
    projectName,
    annotations: [],
    results: [
      {
        status,
        attachments: [
          {
            name: "checkpoint:auth.session:ready",
            contentType: "application/json",
            body: Buffer.from("{}").toString("base64"),
          },
        ],
      },
    ],
  });
  const writeResults = (tests) =>
    writeFile(
      join(output, "playwright.json"),
      JSON.stringify({ suites: [{ specs: [{ title: "auth.session @critical", tests }] }] })
    );
  try {
    assert.equal((await writeReport(output, manifest, undefined, 0)).status, "environment-error");
    await writeResults([result("chromium-1440")]);
    const partial = await writeReport(output, manifest, undefined, 0);
    assert.equal(partial.status, "incomplete");
    assert.equal(partial.totals.uncoveredScenarios, 5);
    assert.deepEqual(partial.coverage.find((entry) => entry.project === "chromium-320").missing, [
      "ready",
    ]);
    const single = { ...manifest, projects: ["chromium-1440"] };
    assert.equal((await writeReport(output, single, undefined, 0)).status, "passed");
    const production = await writeReport(
      output,
      { ...single, applicationMode: "production" },
      undefined,
      0
    );
    assert.equal(production.applicationMode, "production");
    assert.equal(
      production.tests[0].reproduce,
      "pnpm qa --scenario auth.session --browser chromium-1440 --screenshots"
    );
    const development = await writeReport(
      output,
      { ...single, applicationMode: "development" },
      undefined,
      0
    );
    assert.match(development.tests[0].reproduce, / --dev$/);
    await writeResults([result("chromium-1440", "failed")]);
    assert.equal((await writeReport(output, single, undefined, 0)).status, "failed");
    await writeResults([result("api", "skipped")]);
    assert.equal(
      (await writeReport(output, { ...manifest, projects: ["api"] }, undefined, 0)).status,
      "incomplete"
    );
    assert.match(await readFile(join(output, "index.html"), "utf8"), /incomplete/);
    await writeFile(
      join(output, "playwright.json"),
      JSON.stringify({
        suites: [{ specs: [{ title: "api.performance.isolation", tests: [result("api")] }] }],
      })
    );
    const productionApi = await writeReport(
      output,
      { ...manifest, projects: ["api"], applicationMode: "production" },
      undefined,
      0
    );
    assert.equal(productionApi.tests[0].reproduce, "pnpm qa --all --browser api");
  } finally {
    // mkdtemp returns the exact absolute directory created exclusively by this test.
    await rm(output, { recursive: true, force: true });
  }
});

test("the gallery lists captures, explains gaps and compares with an earlier run", async () => {
  const root = await mkdtemp(join(tmpdir(), "ceoubb-qa-gallery-"));
  const scenario = {
    id: "page.dialogs",
    area: "page",
    role: "teacher",
    state: "dialog",
    sources: ["app/views/classroom/CoursePageEditor.tsx"],
    checkpoints: ["menu", "trash"],
  };
  const run = async (name, images) => {
    const output = join(root, name);
    await mkdir(output, { recursive: true });
    for (const [checkpoint, color] of Object.entries(images))
      await writeFile(join(output, `${checkpoint}.png`), await sample(color));
    return {
      output,
      summary: {
        runId: name,
        scenarios: [scenario],
        coverage: [
          {
            id: scenario.id,
            project: "chromium-390",
            missing: scenario.checkpoints.filter((id) => !(id in images)),
          },
        ],
        tests: [
          {
            scenario: scenario.id,
            project: "chromium-390",
            errors: ["Timeout\ndetail"],
            annotations: [{ type: "accessibility", description: "menu: contrast" }],
            attachments: Object.keys(images).map((checkpoint) => ({
              name: `${scenario.id}--${checkpoint}.png`,
              path: `${checkpoint}.png`,
            })),
          },
        ],
      },
    };
  };
  const browser = await chromium.launch({ executablePath: chromiumExecutable() });
  const sample = async (color) => {
    const page = await browser.newPage({ viewport: { width: 40, height: 60 } });
    await page.setContent(`<body style="background:${color}">`);
    const bytes = await page.screenshot();
    await page.close();
    return bytes;
  };

  try {
    const before = await run("before", { menu: "red" });
    const first = await writeGallery(before.output, before.summary);
    assert.deepEqual(first.sheets, ["sheets/page-390-1.png"]);
    assert.deepEqual(first.missing, [
      { id: "page.dialogs", checkpoint: "trash", viewport: 390, reason: "Timeout" },
    ]);
    assert.deepEqual(first.captures[0].notes, ["menu: contrast"]);
    assert.equal(first.captures[0].width, 40);

    const same = await run("same", { menu: "red" });
    const unchanged = await writeGallery(same.output, same.summary, before.output);
    assert.equal(unchanged.captures[0].change, "unchanged");
    assert.deepEqual(unchanged.sheets, []);

    const after = await run("after", { menu: "blue", trash: "green" });
    const compared = await writeGallery(after.output, after.summary, before.output);
    assert.deepEqual(
      compared.captures.map(({ checkpoint, change, before: earlier }) => [
        checkpoint,
        change,
        earlier,
      ]),
      [
        ["menu", "changed", "../before/menu.png"],
        ["trash", "added", undefined],
      ]
    );
    const removed = await writeGallery(same.output, same.summary, after.output);
    assert.deepEqual(removed.removed, [{ id: "page.dialogs", checkpoint: "trash", viewport: 390 }]);
  } finally {
    await browser.close();
    await rm(root, { recursive: true, force: true });
  }
});
