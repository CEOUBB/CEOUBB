import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { QA_SCENARIOS } from "../../qa/catalog.ts";
import { chromiumExecutable } from "./runtime.mjs";

const require = createRequire(import.meta.url);
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const keyOf = (entry) => `${entry.id}:${entry.checkpoint}:${entry.viewport}`;
const labels = { changed: "cambió", added: "nueva", unchanged: "igual" };

async function collect(output, summary) {
  const captures = [];

  for (const test of summary.tests) {
    const scenario = summary.scenarios.find((entry) => entry.id === test.scenario);

    if (!scenario) continue;
    for (const checkpoint of scenario.checkpoints) {
      const image = test.attachments.find(
        ({ name }) => name === `${scenario.id}--${checkpoint}.png`
      );

      if (!image) continue;
      const bytes = await readFile(join(output, image.path));
      captures.push({
        id: scenario.id,
        checkpoint,
        area: scenario.area,
        role: scenario.role,
        state: scenario.state,
        viewport: Number(test.project.replace("chromium-", "")),
        width: bytes.readUInt32BE(16),
        height: bytes.readUInt32BE(20),
        sha256: createHash("sha256").update(bytes).digest("hex"),
        path: image.path,
        notes: test.annotations
          .filter(({ type }) => ["accessibility", "browser-error"].includes(type))
          .map(({ description }) => description),
        sources: scenario.sources,
      });
    }
  }
  return captures.toSorted(
    (left, right) =>
      left.area.localeCompare(right.area) ||
      left.id.localeCompare(right.id) ||
      left.viewport - right.viewport
  );
}

async function sameImage(left, right) {
  const [before, after] = await Promise.all(
    [left, right].map((file) =>
      sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    )
  );
  return (
    before.info.width === after.info.width &&
    before.info.height === after.info.height &&
    before.data.every((value, index) => Math.abs(value - after.data[index]) <= 24)
  );
}

async function markChanges(output, captures, summary, compare) {
  const { captures: earlier } = JSON.parse(await readFile(join(compare, "gallery.json"), "utf8"));
  const selected = new Set(summary.scenarios.map(({ id }) => id));
  const viewports = new Set(captures.map(({ viewport }) => viewport));
  const before = new Map(
    earlier
      .filter(
        ({ id, viewport }) =>
          viewports.has(viewport) &&
          (selected.has(id) || !QA_SCENARIOS.some((scenario) => scenario.id === id))
      )
      .map((entry) => [keyOf(entry), entry])
  );

  for (const capture of captures) {
    const previous = before.get(keyOf(capture));
    before.delete(keyOf(capture));
    capture.change = !previous
      ? "added"
      : previous.sha256 === capture.sha256 ||
          (await sameImage(join(compare, previous.path), join(output, capture.path)))
        ? "unchanged"
        : "changed";

    if (capture.change === "changed")
      capture.before = relative(output, resolve(compare, previous.path)).replaceAll("\\", "/");
  }
  return [...before.values()].map(({ id, checkpoint, viewport }) => ({ id, checkpoint, viewport }));
}

function figure(output, capture, image, note = "") {
  const label = `${capture.id} · ${capture.checkpoint} · ${capture.role} · ${capture.viewport} px${note}`;
  return `<figure><figcaption>${escape(label)}</figcaption><img src="${pathToFileURL(join(output, image)).href}"></figure>`;
}

async function writeSheets(output, captures) {
  if (!captures.length) return [];
  await mkdir(join(output, "sheets"), { recursive: true });
  const browser = await require("@playwright/test").chromium.launch({
    executablePath: chromiumExecutable(),
  });
  const sheets = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const groups = Map.groupBy(captures, ({ area, viewport }) => `${area}-${viewport}`);

    for (const [group, entries] of groups) {
      const narrow = entries[0].viewport < 768;
      const figures = entries.flatMap((entry) =>
        entry.before
          ? [
              figure(output, entry, entry.before, " · antes"),
              figure(output, entry, entry.path, " · después"),
            ]
          : [figure(output, entry, entry.path)]
      );
      const columns = narrow ? 6 : entries.some((entry) => entry.before) ? 2 : 3;
      const size = columns * (narrow ? 2 : 3);

      for (let start = 0; start < figures.length; start += size) {
        const html = join(output, "sheets", "sheet.html");
        const path = `sheets/${group}-${start / size + 1}.png`;
        await writeFile(
          html,
          `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#fff;font:14px system-ui;display:grid;grid-template-columns:repeat(${columns},1fr);gap:16px;align-items:start}figure{margin:0}figcaption{padding-block-end:6px;overflow-wrap:anywhere}img{display:block;width:100%;max-height:${narrow ? 640 : 760}px;object-fit:cover;object-position:top;outline:1px solid #ccc}</style>${figures.slice(start, start + size).join("")}`
        );
        await page.goto(pathToFileURL(html).href);
        await page.screenshot({ path: join(output, path), fullPage: true });
        sheets.push(path);
      }
    }
  } finally {
    await browser.close();
    await rm(join(output, "sheets", "sheet.html"), { force: true });
  }
  return sheets;
}

function galleryPage(gallery) {
  const image = (path, title) =>
    `<a href="${escape(path)}"><img loading="lazy" src="${escape(path)}" alt="${escape(title)}"></a>`;
  const cards = (entries) =>
    entries
      .map((entry) => {
        const title = `${entry.id} · ${entry.checkpoint}`;
        return `<figure><figcaption><strong>${escape(title)}</strong><br>${escape(entry.role)}, ${escape(entry.state)}, ${entry.viewport} px${entry.change ? `, ${labels[entry.change]}` : ""}${entry.notes.map((note) => `<br>${escape(note)}`).join("")}</figcaption><div>${entry.before ? image(entry.before, `${title}, antes`) : ""}${image(entry.path, title)}</div></figure>`;
      })
      .join("");
  const areas = [...Map.groupBy(gallery.captures, ({ area }) => area)]
    .map(
      ([area, entries]) =>
        `<details open><summary>${escape(area)} (${entries.length})</summary><section>${cards(entries)}</section></details>`
    )
    .join("");
  const list = (title, entries) =>
    entries.length
      ? `<h2>${title}</h2><ul>${entries.map((entry) => `<li>${escape(entry.id)} · ${escape(entry.checkpoint)} · ${entry.viewport} px${entry.reason ? `<br>${escape(entry.reason)}` : ""}</li>`).join("")}</ul>`
      : "";
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Estados de la interfaz de CEOUBB</title><style>body{font:16px system-ui;margin:32px;color:#26332d;background:#fafbf8}summary{font-size:22px;padding-block:16px;cursor:pointer}section{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:24px;align-items:start}figure{margin:0}figure div{display:flex;gap:8px;align-items:start}figure a{flex:1;min-width:0}img{width:100%;max-height:560px;object-fit:cover;object-position:top}figcaption{padding-block-end:8px;overflow-wrap:anywhere}</style><h1>Estados de la interfaz de CEOUBB</h1><p>${gallery.captures.length} capturas. ${gallery.missing.length} sin capturar.</p>${list("Sin capturar", gallery.missing)}${list("Ya no existen", gallery.removed)}${areas}</html>`;
}

// Implements: REQ-QA-13, REQ-QA-14
export async function writeGallery(output, summary, compare) {
  const captures = await collect(output, summary);
  const removed = compare ? await markChanges(output, captures, summary, compare) : [];
  const missing = summary.coverage.flatMap((entry) =>
    entry.missing.map((checkpoint) => ({
      id: entry.id,
      checkpoint,
      viewport: Number(entry.project.replace("chromium-", "")),
      reason: summary.tests
        .find((test) => test.scenario === entry.id && test.project === entry.project)
        ?.errors[0]?.split("\n")[0],
    }))
  );
  const visible = compare ? captures.filter(({ change }) => change !== "unchanged") : captures;
  const gallery = {
    runId: summary.runId,
    comparedWith: compare ?? null,
    sheets: await writeSheets(output, visible),
    missing,
    removed,
    captures,
  };
  await writeFile(join(output, "gallery.json"), JSON.stringify(gallery, null, 2));
  await writeFile(join(output, "gallery.html"), galleryPage(gallery));
  return gallery;
}
