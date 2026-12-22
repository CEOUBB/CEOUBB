import { availableParallelism } from "node:os";
import { access, mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { QA_SCENARIOS, QA_AREAS, runsExclusively } from "../qa/catalog.ts";
import {
  QA_PROJECTS,
  changedFiles,
  parseArgs,
  selectProjects,
  selectScenarios,
} from "./qa/options.mjs";
import { startRuntime, exited } from "./qa/runtime.mjs";
import { writeReport } from "./qa/report.mjs";
import { writeGallery } from "./qa/gallery.mjs";

const help = `CEOUBB agent QA

pnpm qa --capture                        Screenshot every registered UI state into one gallery
pnpm qa --capture --area cuestionarios   Screenshot one area
pnpm qa --capture --compare PATH         Rebuild the gallery and show what changed since PATH
pnpm qa                                  Verify affected areas and critical journeys
pnpm qa --critical                       Verify only the critical journeys
pnpm qa --area cuestionarios             Verify a selected area
pnpm qa --scenario auth.session          Verify one reproducible state
pnpm qa --all                            Verify the complete catalog on every browser project
pnpm qa --explore --scenario grades.teacher  Keep the prepared browser open
pnpm qa --list [--json]                  Discover scenario IDs and states
pnpm qa --browser chromium-390           Select one browser/viewport project
pnpm qa --base origin/main               Choose the change-comparison base
pnpm qa --screenshots                    Attach screenshots to a verification run
pnpm qa --dev                            Serve next dev instead of a production build
pnpm qa --shard 1/4                      Run one shard of the selected scenarios
pnpm qa --staging                        Verify configured staging test integrations

Areas: ${QA_AREAS.join(", ")}
Projects: ${QA_PROJECTS.join(", ")}
Local prerequisites: pnpm install; pnpm --dir firebase/functions install --frozen-lockfile;
Java 21+; pnpm exec playwright install chromium firefox webkit.
`;

// Implements: REQ-QA-01, REQ-QA-02, REQ-QA-05, REQ-QA-09, REQ-QA-10
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(help);
    return;
  }
  const root = fileURLToPath(new URL("../", import.meta.url));
  process.chdir(root);
  const selection = selectScenarios(
    QA_SCENARIOS,
    options,
    options.all ||
      options.critical ||
      options.capture ||
      options.area ||
      options.scenario ||
      options.list
      ? []
      : changedFiles(options.base)
  );
  if (options.list) {
    console.log(
      options.json
        ? JSON.stringify(selection, null, 2)
        : selection.scenarios
            .map(
              (entry) =>
                `${entry.id.padEnd(38)} ${entry.role.padEnd(12)} ${entry.state.padEnd(10)} ${entry.critical ? "critical" : ""}`
            )
            .join("\n")
    );
    return;
  }
  if (options.browser?.endsWith("-critical")) {
    selection.scenarios = selection.scenarios.filter((scenario) => scenario.critical);
    selection.ids = selection.scenarios.map((scenario) => scenario.id);
    if (!selection.ids.length)
      throw new Error(
        "This project only runs critical journeys. Use a Chromium project for this scenario."
      );
  }
  if (options.explore && !options.scenario) {
    selection.scenarios = [selection.scenarios[0]];
    selection.ids = selection.scenarios.map((entry) => entry.id);
    selection.reason = "interactive-first-selected-scenario";
  }
  const projects = selectProjects(options);
  const mode = options.dev || options.explore ? "development" : "production";
  const compare = options.compare && resolve(options.compare);

  if (compare)
    await access(join(compare, "gallery.json")).catch(() => {
      throw new Error(`--compare needs a directory with gallery.json: ${compare}`);
    });
  const runId = `${new Date().toISOString().replace(/[^0-9TZ]/g, "")}-${randomUUID().slice(0, 8)}`;
  const output = resolve(root, "qa-results", runId);
  await mkdir(output, { recursive: true });
  const manifest = {
    runId,
    startedAt: new Date().toISOString(),
    environment: options.staging ? "staging" : "local-emulators",
    applicationMode: options.staging ? "staging" : mode,
    selection: selection.reason,
    changedFiles: selection.changed,
    scenarios: selection.scenarios,
    projects,
    screenshots: !!(options.screenshots || options.explore || options.capture),
    mode: options.capture ? "capture" : options.explore ? "explore" : "verify",
    shard: options.shard ?? null,
  };
  await writeFile(join(output, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(
    `[qa] ${selection.scenarios.length} scenarios selected (${selection.reason}). Evidence: ${output}`
  );
  if (!selection.scenarios.length) {
    console.log(`[qa] 0 scenarios selected for this shard. Nothing to run.`);
    return;
  }
  if (options.staging) {
    const { runStaging } = await import("./qa/staging.mjs");
    await runStaging(output, manifest);
    return;
  }
  let runtime;
  let failure;
  let exitCode = 1;
  const controller = new AbortController();
  const interrupted = () => {
    controller.abort(new Error("QA interrupted by the caller."));
    void runtime?.cleanup();
  };
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);
  try {
    runtime = await startRuntime(root, runId, output, controller.signal, mode);
    const environment = {
      QA_OUTPUT_DIR: output,
      QA_SCREENSHOTS: manifest.screenshots ? "1" : "0",
      QA_CAPTURE: options.capture ? "1" : "0",
      QA_EXPLORE: options.explore ? "1" : "0",
      QA_CDP_PORT: options.explore ? String(runtime.ports.inspect) : "",
    };
    const browsers = projects.filter((project) => project !== "api");
    const parallel =
      options.explore || !browsers.length ? [] : selection.ids.filter((id) => !runsExclusively(id));
    const serial = selection.ids.filter((id) => !parallel.includes(id));
    const phases = [
      {
        name: "parallel",
        ids: parallel,
        projects: browsers,
        args: ["--fully-parallel", "--workers", String(Math.min(availableParallelism(), 6))],
      },
      {
        name: "serial",
        ids: serial,
        projects: serial.length ? projects : projects.filter((project) => project === "api"),
        args: [],
      },
    ].filter((phase) => phase.projects.length && (phase.ids.length || phase.name === "serial"));
    console.log(`[qa] Application: ${runtime.environment.QA_BASE_URL}`);
    if (options.explore) {
      const endpoint = `http://127.0.0.1:${runtime.ports.inspect}`;
      await writeFile(
        join(output, "explore.json"),
        JSON.stringify(
          {
            scenario: selection.ids[0],
            application: runtime.environment.QA_BASE_URL,
            cdp: endpoint,
          },
          null,
          2
        )
      );
      console.log(
        `[qa] Agent browser attachment: ${endpoint} (available when the browser opens). Ctrl+C stops this run and its services.`
      );
    }
    exitCode = 0;

    for (const phase of phases) {
      console.log(`[qa] ${phase.name} phase: ${phase.ids.length} scenarios`);
      const code = await exited(
        runtime.startTest(
          [...phase.projects.flatMap((project) => ["--project", project]), ...phase.args],
          {
            ...environment,
            QA_PHASE: phase.name,
            QA_SCENARIOS: phase.ids.join(","),
          }
        )
      );
      exitCode ||= code;
    }
  } catch (error) {
    failure = error instanceof Error ? error : new Error(String(error));
  } finally {
    try {
      await runtime?.cleanup();
    } catch (error) {
      failure ??= error instanceof Error ? error : new Error(String(error));
    }
    process.removeListener("SIGINT", interrupted);
    process.removeListener("SIGTERM", interrupted);
    const summary = await writeReport(output, manifest, failure, exitCode);
    let captured = false;

    if (options.capture && !failure) {
      const gallery = await writeGallery(output, summary, compare);
      captured = gallery.captures.length > 0;
      console.log(
        `[qa] ${gallery.captures.length} captures, ${gallery.missing.length} missing. Agents: read ${join(output, "gallery.json")} and the sheets it lists. Gallery: ${join(output, "gallery.html")}`
      );
    }
    console.log(`[qa] ${summary.status}. Report: ${join(output, "index.html")}`);
    if (failure) console.error(failure.message);
    process.exitCode = captured || summary.status === "passed" ? 0 : 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
