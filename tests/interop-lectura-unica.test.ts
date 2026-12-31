import assert from "node:assert/strict";
import { resolve } from "node:path";
import test, { after, before } from "node:test";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import type { PublicUser } from "../lib/auth.ts";
import { InteropError } from "../lib/interop/errors.ts";
import { createZip, type ZipEntry } from "../lib/interop/zip.ts";
import { MoodleImportError } from "../lib/moodle/errors.ts";
import type { FileNamespace } from "../lib/services/file-store.ts";

const envSnapshot = {
  TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
  CEOUBB_QA: process.env.CEOUBB_QA,
  NEXT_PUBLIC_CEOUBB_QA: process.env.NEXT_PUBLIC_CEOUBB_QA,
};

process.env.TURSO_DATABASE_URL = "file::memory:?cache=shared";
delete process.env.CEOUBB_QA;
delete process.env.NEXT_PUBLIC_CEOUBB_QA;

const { getDb } = await import("../db/index.ts");
const { asignaturas, departamentos, facultades, interopResources, periodos, secciones, users } =
  await import("../db/schema.ts");
const { importLearningPackage } = await import("../lib/services/interop-storage.ts");

const owner: PublicUser = {
  id: "io-owner",
  role: "owner",
  email: "owner.io@ubiobio.cl",
  name: "Administración IO",
};
const sectionId = "calculo-2026-2-1";
const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-context__");

const encode = (value: string) => new TextEncoder().encode(value);

const stored = new Map<string, Uint8Array>();
const putKeys: string[] = [];
const deleteKeys: string[] = [];

const FILES: FileNamespace = {
  async put(key, value) {
    putKeys.push(key);
    stored.set(key, new Uint8Array(await new Response(value).arrayBuffer()));
  },
  async getWithMetadata() {
    return { value: null, metadata: null };
  },
  async delete(key) {
    deleteKeys.push(key);
    stored.delete(key);
  },
};

function resetStorage() {
  stored.clear();
  putKeys.length = 0;
  deleteKeys.length = 0;
}

function scormEntries(extraAssetCount: number, tag: string): ZipEntry[] {
  const fileTags = Array.from(
    { length: extraAssetCount },
    (_, index) => `<file href="assets/item-${String(index).padStart(3, "0")}.txt"/>`
  ).join("");
  const manifest =
    '<manifest xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2" identifier="m">' +
    "<metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>" +
    `<organizations default="o"><organization identifier="o"><title>Paquete ${tag}</title>` +
    '<item identifier="i" identifierref="s"/></organization></organizations>' +
    '<resources><resource identifier="s" type="webcontent" adlcp:scormtype="sco" href="index.html">' +
    '<file href="index.html"/>' +
    fileTags +
    "</resource></resources></manifest>";

  return [
    { name: "imsmanifest.xml", bytes: encode(manifest) },
    { name: "index.html", bytes: encode(`<h1>${tag}</h1>`) },
    ...Array.from({ length: extraAssetCount }, (_, index) => ({
      name: `assets/item-${String(index).padStart(3, "0")}.txt`,
      bytes: encode(`${tag}-asset-${index}`),
    })),
  ];
}

function makeScormZip(extraAssetCount: number, tag: string): Uint8Array {
  return createZip(scormEntries(extraAssetCount, tag));
}

function corruptLastAsset(zip: Uint8Array, extraAssetCount: number, tag: string): Uint8Array {
  const marker = `${tag}-asset-${extraAssetCount - 1}`;
  const offset = Buffer.from(zip).indexOf(marker);
  assert.notEqual(offset, -1);
  const corrupted = zip.slice();
  corrupted[offset] ^= 0xff;
  return corrupted;
}

async function resourceRows() {
  return getDb()
    .select({ id: interopResources.id, storagePrefix: interopResources.storagePrefix })
    .from(interopResources)
    .where(eq(interopResources.sectionId, sectionId))
    .limit(10);
}

before(async () => {
  Object.defineProperty(globalThis, CLOUDFLARE_CONTEXT, {
    configurable: true,
    value: { env: { FILES }, ctx: {}, cf: {} },
  });
  const db = getDb();
  await db.run(sql`PRAGMA foreign_keys = ON;`);
  await migrate(db, { migrationsFolder: resolve("drizzle") });

  const now = new Date().toISOString();
  await db.insert(users).values({ ...owner, createdAt: now });
  await db.insert(facultades).values({ id: "fac-io", nombre: "Ciencias", sede: "Concepcion" });
  await db
    .insert(departamentos)
    .values({ id: "dep-io", facultadId: "fac-io", nombre: "Matemática" });
  await db.insert(asignaturas).values({
    id: "asig-io",
    departamentoId: "dep-io",
    codigo: "MAT-IO01",
    nombre: "Cálculo",
    creditosSct: 6,
  });
  await db.insert(periodos).values({
    id: "per-io",
    nombre: "2026-2",
    fechaInicio: "2026-08-01",
    fechaFin: "2026-12-31",
    estado: "abierto",
  });
  await db.insert(secciones).values({
    id: sectionId,
    asignaturaId: "asig-io",
    periodoId: "per-io",
    docenteId: owner.id,
    createdAt: now,
  });
});

after(() => {
  Reflect.deleteProperty(globalThis, CLOUDFLARE_CONTEXT);
  getDb().$client.close();

  for (const [key, value] of Object.entries(envSnapshot)) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      process.env[key] = value;
    }
  }
});

test("REQ-IO-05 una entrada corrupta impide publicar y limpia lo subido", async () => {
  resetStorage();
  const zip = makeScormZip(20, "corrupto");
  const corrupted = corruptLastAsset(zip, 20, "corrupto");

  await assert.rejects(
    () => importLearningPackage(owner, sectionId, corrupted),
    (error: unknown) => {
      assert.ok(error instanceof MoodleImportError);
      assert.equal(error.code, "INVALID_ARCHIVE");
      assert.ok(error.message.includes("assets/item-019.txt"));
      assert.ok(error.message.includes("CRC"));
      return true;
    }
  );
  assert.ok(putKeys.some((key) => key.endsWith("/original.zip")));
  assert.ok(putKeys.some((key) => key.includes("/files/")));
  assert.ok(!putKeys.some((key) => key.endsWith("/files/assets/item-019.txt")));
  assert.deepEqual([...deleteKeys].sort(), [...putKeys].sort());
  assert.equal(stored.size, 0);
  assert.equal((await resourceRows()).length, 0);
});

test("REQ-IO-05 el exceso de archivos se rechaza antes de descomprimir las entradas", async () => {
  resetStorage();
  assert.equal(scormEntries(149, "limite").length, 151);
  const zip = makeScormZip(149, "limite");
  const corrupted = corruptLastAsset(zip, 149, "limite");

  await assert.rejects(
    () => importLearningPackage(owner, sectionId, corrupted),
    (error: unknown) => {
      assert.ok(error instanceof InteropError);
      assert.equal(error.status, 413);
      assert.match(error.message, /150 archivos/);
      return true;
    }
  );
  assert.equal(putKeys.length, 0);
  assert.equal(deleteKeys.length, 0);
  assert.equal(stored.size, 0);
  assert.equal((await resourceRows()).length, 0);
});

test("REQ-IO-05 un paquete válido se publica completo", async () => {
  resetStorage();
  const entries = scormEntries(20, "valido");
  const zip = createZip(entries);

  const saved = await importLearningPackage(owner, sectionId, zip);
  assert.equal(saved.reused, false);
  const prefix = "interop/" + sectionId + "/" + saved.id + "/";
  assert.deepEqual(await resourceRows(), [{ id: saved.id, storagePrefix: prefix }]);
  assert.equal(deleteKeys.length, 0);
  assert.equal(stored.size, entries.length + 1);
  assert.deepEqual(stored.get(prefix + "original.zip"), zip);

  for (const entry of entries) {
    assert.deepEqual(stored.get(prefix + "files/" + entry.name), entry.bytes);
  }
});
