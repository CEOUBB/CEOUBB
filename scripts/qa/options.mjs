import { parseArgs as parseNodeArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { runsExclusively } from "../../qa/catalog.ts";

const aliases = {
  cuestionarios: "quizzes",
  calendario: "calendar",
  comunicaciones: "communications",
  cursos: "courses",
  notas: "grades",
  entregas: "submissions",
  configuracion: "settings",
  administracion: "admin",
  acceso: "auth",
  participantes: "people",
  recursos: "resources",
  importaciones: "imports",
  interoperabilidad: "interop",
  publicacion: "publications",
};

const widths = ["chromium-320", "chromium-390", "chromium-768", "chromium-1440"];
export const QA_PROJECTS = [...widths, "firefox-critical", "webkit-critical", "api"];

// Implements: REQ-QA-08, REQ-QA-13
export function selectProjects(options) {
  if (options.browser) return [options.browser];
  if (options.explore) return ["chromium-1440"];
  if (options.capture) return options.all ? widths : ["chromium-390", "chromium-1440"];
  const projects = options.all ? QA_PROJECTS : ["chromium-1440", "api"];
  const skipApi = options.area || options.scenario || !/^1\//.test(options.shard ?? "1/1");
  return skipApi ? projects.filter((project) => project !== "api") : projects;
}

// Implements: REQ-QA-01, REQ-QA-10
export function parseArgs(args) {
  const { values, positionals } = parseNodeArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      list: { type: "boolean" },
      json: { type: "boolean" },
      all: { type: "boolean" },
      critical: { type: "boolean" },
      capture: { type: "boolean" },
      screenshots: { type: "boolean" },
      explore: { type: "boolean" },
      dev: { type: "boolean" },
      staging: { type: "boolean" },
      area: { type: "string" },
      scenario: { type: "string" },
      base: { type: "string" },
      browser: { type: "string" },
      compare: { type: "string" },
      shard: { type: "string" },
    },
  });
  if (positionals.length) throw new Error(`Unexpected arguments: ${positionals.join(" ")}`);
  if (values.shard) {
    const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(values.shard);
    if (!match) throw new Error("--shard must be formatted as index/total, e.g. 1/4");
    const [_, currentStr, totalStr] = match;
    const current = Number(currentStr);
    const total = Number(totalStr);
    if (!Number.isSafeInteger(current) || !Number.isSafeInteger(total))
      throw new Error("--shard index and total must be safe integers");
    if (current > total) throw new Error("--shard index cannot be greater than total");
  }
  if ([values.all, values.critical, values.area, values.scenario].filter(Boolean).length > 1)
    throw new Error("--all, --critical, --area and --scenario cannot be used together.");
  if ([values.capture, values.explore, values.staging].filter(Boolean).length > 1)
    throw new Error("--capture, --explore and --staging cannot be used together.");
  if (values.staging && values.shard) throw new Error("Staging cannot be split into shards.");
  if (values.staging && values.dev)
    throw new Error("--dev serves the local application and cannot be combined with --staging.");
  if (values.compare && !values.capture)
    throw new Error("--compare requires --capture and the directory of an earlier capture.");
  if (values.browser && !QA_PROJECTS.includes(values.browser))
    throw new Error(`Unknown browser project. Use one of: ${QA_PROJECTS.join(", ")}.`);
  if (
    (values.explore || values.capture) &&
    values.browser &&
    !values.browser.startsWith("chromium-")
  )
    throw new Error("--explore and --capture require a Chromium browser project.");
  return { ...values, area: aliases[values.area] ?? values.area };
}

// Implements: REQ-QA-10
export function changedFiles(base) {
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
  try {
    let anchor = base;
    if (!anchor) {
      try {
        git("rev-parse", "--verify", "origin/main");
        anchor = "origin/main";
      } catch {
        anchor = "HEAD";
      }
    }
    const mergeBase = git("merge-base", "HEAD", anchor).trim();
    return [
      ...new Set(
        [
          ...git("diff", "--name-only", "-z", mergeBase).split("\0"),
          ...git("ls-files", "--others", "--exclude-standard", "-z").split("\0"),
        ].filter(Boolean)
      ),
    ];
  } catch {
    return null;
  }
}

// Implements: REQ-QA-01, REQ-QA-10
export function selectScenarios(catalog, options, changed) {
  let selected;
  let reason;
  if (options.scenario) {
    selected = catalog.filter((entry) => entry.id === options.scenario);
    reason = `scenario:${options.scenario}`;
  } else if (options.area) {
    selected = catalog.filter((entry) => entry.area === options.area);
    reason = `area:${options.area}`;
  } else if (options.critical) {
    selected = catalog.filter((entry) => entry.critical);
    reason = "critical-journeys";
  } else if (options.all || options.capture || options.list || changed === null) {
    selected = catalog;
    reason =
      changed === null && !options.all && !options.capture && !options.list
        ? "git-unavailable-full-fallback"
        : "complete-catalog";
  } else {
    const code = changed.filter(
      (file) =>
        !/^(docs\/|openspec\/|\.agents\/|\.github\/|\.jules\/|tests\/|android\/|capacitor\/)/.test(
          file
        ) && !/\.(md|mdc)$/.test(file)
    );
    const matches = (entry, file) =>
      entry.sources.some((source) =>
        source.endsWith("/") ? file.startsWith(source) : source === file
      );
    const shared =
      /^(lib\/(auth|access-policy|firebase|services\/enrollment-projection)|db\/|firebase\/|components\/|app\/(Portal|portal-|campus\.css|globals\.css)|qa\/|scripts\/qa|.*config\.|package\.json|pnpm-lock\.yaml)/;
    const fallback = code.some(
      (file) => shared.test(file) || !catalog.some((entry) => matches(entry, file))
    );
    selected = fallback
      ? catalog
      : catalog.filter((entry) => entry.critical || code.some((file) => matches(entry, file)));
    reason = fallback ? "shared-or-unmapped-change-full-fallback" : "affected-plus-critical";
  }
  if (!selected.length) throw new Error("No scenarios match the selection. Use pnpm qa --list.");
  if (options.shard) {
    const [currentStr, totalStr] = options.shard.split("/");
    const current = Number(currentStr);
    const total = Number(totalStr);
    selected = [
      ...selected.filter((entry) => !runsExclusively(entry.id)),
      ...selected.filter((entry) => runsExclusively(entry.id)),
    ].filter((_, idx) => idx % total === current - 1);
    reason += ` (shard ${current}/${total})`;
  }
  return { ids: selected.map((entry) => entry.id), scenarios: selected, reason, changed };
}
