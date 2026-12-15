import { createRequire } from "node:module";
import { mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const sharp = createRequire(import.meta.resolve("next/package.json"))("sharp");
const output = new URL("../public/brand/access/", import.meta.url);

// Implements: REQ-PERF-LOAD-01
await mkdir(output, { recursive: true });

for (const [sourceName, targetName, width] of [
  ["app-store-badge-es", "app-store-badge-es", 270],
  ["google-play-badge-es", "google-play-badge-es", 270],
  ["google-g", "google-g", 72],
  ["ubb-shield", "ubb-shield-header", 84],
]) {
  const source = new URL(`../public/brand/${sourceName}.webp`, import.meta.url);
  const destination = new URL(`${targetName}.webp`, output);
  const result = await sharp(fileURLToPath(source))
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 90 })
    .toFile(fileURLToPath(destination));
  console.log(
    JSON.stringify({
      name: targetName,
      originalBytes: (await stat(source)).size,
      bytes: result.size,
      width: result.width,
      height: result.height,
    })
  );
}
