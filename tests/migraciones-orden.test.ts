import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after } from "node:test";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

interface EntradaJournal {
  idx: number;
  version: string;
  when: number;
  tag: string;
  breakpoints: boolean;
}

const INDICES_PENDING_MATRICULAS = [
  "idx_pending_matriculas_section_email",
  "idx_pending_matriculas_email",
  "idx_pending_matriculas_expiry",
] as const;

const directorioTemporal = mkdtempSync(join(tmpdir(), "ceoubb-migraciones-orden-"));

after(() => {
  if (process.platform !== "win32") rmSync(directorioTemporal, { recursive: true, force: true });
});

function tagsFueraDeOrden(entradas: EntradaJournal[]): string[] {
  const fueraDeOrden: string[] = [];
  let maximoAnterior = Number.NEGATIVE_INFINITY;

  for (const entrada of entradas) {
    if (entrada.when <= maximoAnterior) {
      fueraDeOrden.push(entrada.tag);
    }

    maximoAnterior = Math.max(maximoAnterior, entrada.when);
  }

  return fueraDeOrden;
}

const historialHasta0016 = join(directorioTemporal, "drizzle-0016");
cpSync(resolve("drizzle"), historialHasta0016, { recursive: true });
const journal0016 = JSON.parse(await readFile(resolve("drizzle/meta/_journal.json"), "utf8")) as {
  entries: EntradaJournal[];
};
writeFileSync(
  join(historialHasta0016, "meta/_journal.json"),
  JSON.stringify({
    ...journal0016,
    entries: journal0016.entries.filter((entrada) => entrada.idx <= 16),
  })
);

async function crearBaseMigrada(
  nombreArchivo: string,
  migrationsFolder = resolve("drizzle")
): Promise<Client> {
  const url = `file:${join(directorioTemporal, nombreArchivo).replaceAll("\\", "/")}`;
  const client = createClient({ url });

  try {
    await migrate(drizzle(client), { migrationsFolder });
  } catch (error) {
    client.close();
    throw error;
  }

  return client;
}

async function instantaneaTabla(client: Client) {
  const columnas = await client.execute("PRAGMA table_info(pending_matriculas)");
  const claves = await client.execute("PRAGMA foreign_key_list(pending_matriculas)");

  return {
    columnas: columnas.rows.map((row) => [
      row.cid,
      row.name,
      row.type,
      row.notnull,
      row.dflt_value,
      row.pk,
    ]),
    claves: claves.rows.map((row) => [
      row.id,
      row.seq,
      row.table,
      row.from,
      row.to,
      row.on_update,
      row.on_delete,
      row.match,
    ]),
  };
}

async function instantaneaIndices(client: Client) {
  const resultado = await client.execute({
    sql: "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name IN (?, ?, ?) ORDER BY name",
    args: [...INDICES_PENDING_MATRICULAS],
  });

  return resultado.rows.map((row) => [String(row.name), String(row.sql)]);
}

test("el journal tiene indices consecutivos y detecta fechas fuera de orden", async () => {
  const contenido = await readFile(
    new URL("../drizzle/meta/_journal.json", import.meta.url),
    "utf8"
  );
  const journal = JSON.parse(contenido) as { entries: EntradaJournal[] };

  assert.deepEqual(
    journal.entries.map((entrada) => entrada.idx),
    journal.entries.map((_, indice) => indice)
  );
  assert.deepEqual(tagsFueraDeOrden(journal.entries), ["0007_purple_tyger"]);

  const base: EntradaJournal[] = [
    { idx: 0, version: "6", when: 100, tag: "0000_base", breakpoints: true },
    { idx: 1, version: "6", when: 200, tag: "0001_segunda", breakpoints: true },
  ];

  assert.deepEqual(
    tagsFueraDeOrden([
      ...base,
      { idx: 2, version: "6", when: 150, tag: "0002_anterior", breakpoints: true },
    ]),
    ["0002_anterior"]
  );
  assert.deepEqual(
    tagsFueraDeOrden([
      ...base,
      { idx: 2, version: "6", when: 200, tag: "0002_igual", breakpoints: true },
    ]),
    ["0002_igual"]
  );
  assert.deepEqual(
    tagsFueraDeOrden([
      ...base,
      { idx: 2, version: "6", when: 250, tag: "0002_valida", breakpoints: true },
      { idx: 3, version: "6", when: 220, tag: "0003_menor_al_maximo", breakpoints: true },
    ]),
    ["0003_menor_al_maximo"]
  );
});

test("una base nueva con todas las migraciones tiene pending_matriculas y sus tres indices", async () => {
  const client = await crearBaseMigrada("nueva.db");

  try {
    const tabla = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pending_matriculas'"
    );
    assert.equal(tabla.rows.length, 1);

    const indices = await instantaneaIndices(client);
    assert.deepEqual(
      indices.map(([nombre]) => nombre),
      [...INDICES_PENDING_MATRICULAS].sort()
    );
    assert.ok(indices.every(([, sql]) => sql.length > 0));
  } finally {
    client.close();
  }
});

test("reproduce el defecto y la 0016 restaura pending_matriculas sin perder filas testigo", async () => {
  const referencia = await crearBaseMigrada("referencia-reproduccion.db", historialHasta0016);
  const client = await crearBaseMigrada("reproduccion.db", historialHasta0016);

  try {
    await client.execute(
      "INSERT INTO facultades (id, nombre, sede) VALUES ('fac-testigo', 'Facultad Testigo', 'Concepción')"
    );
    await client.execute("DROP TABLE pending_matriculas");
    await client.execute("DELETE FROM __drizzle_migrations WHERE created_at = 1790000003000");
    await migrate(drizzle(client), { migrationsFolder: historialHasta0016 });

    const tablaReproduccion = await instantaneaTabla(client);
    const tablaReferencia = await instantaneaTabla(referencia);
    assert.deepEqual(tablaReproduccion, tablaReferencia);

    const indicesReproduccion = await instantaneaIndices(client);
    const indicesReferencia = await instantaneaIndices(referencia);
    assert.equal(indicesReproduccion.length, INDICES_PENDING_MATRICULAS.length);
    assert.deepEqual(indicesReproduccion, indicesReferencia);

    const testigo = await client.execute("SELECT nombre FROM facultades WHERE id = 'fac-testigo'");
    assert.deepEqual(
      testigo.rows.map((row) => String(row.nombre)),
      ["Facultad Testigo"]
    );
  } finally {
    client.close();
    referencia.close();
  }
});

test("aplicar la 0016 sobre una base que ya tiene la tabla conserva su fila", async () => {
  const client = await crearBaseMigrada("existente.db", historialHasta0016);

  try {
    await client.execute("PRAGMA foreign_keys = ON;");
    const sentencias = [
      "INSERT INTO facultades (id, nombre, sede) VALUES ('fac-4', 'Facultad Cuarta', 'Concepción')",
      "INSERT INTO departamentos (id, facultad_id, nombre) VALUES ('dep-4', 'fac-4', 'Departamento Cuarto')",
      "INSERT INTO asignaturas (id, codigo, nombre, creditos_sct, departamento_id) VALUES ('asig-4', 'ASIG-4', 'Asignatura Cuarta', 6, 'dep-4')",
      "INSERT INTO periodos (id, nombre, fecha_inicio, fecha_fin, estado) VALUES ('per-4', '2026-1', '2026-01-01', '2026-06-30', 'abierto')",
      "INSERT INTO users (id, email, name, role, created_at) VALUES ('user-4', 'docente4@ubiobio.cl', 'Docente Cuarto', 'teacher', '2026-01-01T00:00:00.000Z')",
      "INSERT INTO secciones (id, asignatura_id, periodo_id, numero_seccion, docente_id, created_at) VALUES ('sec-4', 'asig-4', 'per-4', 1, 'user-4', '2026-01-01T00:00:00.000Z')",
      "INSERT INTO moodle_imports (id, seccion_id, fingerprint, actor_id, status, source_file_name, created_at, updated_at) VALUES ('imp-4', 'sec-4', 'fp-4', 'user-4', 'completed', 'export.mbz', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
      "INSERT INTO pending_matriculas (id, seccion_id, email, source_import_id, expires_at, created_at, updated_at) VALUES ('pend-4', 'sec-4', 'pendiente4@alumnos.ubiobio.cl', 'imp-4', '2026-02-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
    ];

    for (const sentencia of sentencias) {
      await client.execute(sentencia);
    }

    const tablaAntes = await instantaneaTabla(client);
    const eliminadas = await client.execute(
      "DELETE FROM __drizzle_migrations WHERE created_at = 1790000003000"
    );
    assert.equal(eliminadas.rowsAffected, 1);
    await migrate(drizzle(client), { migrationsFolder: historialHasta0016 });

    assert.deepEqual(await instantaneaTabla(client), tablaAntes);
    const fila = await client.execute(
      "SELECT id, seccion_id, email FROM pending_matriculas ORDER BY id"
    );
    assert.deepEqual(
      fila.rows.map((row) => [String(row.id), String(row.seccion_id), String(row.email)]),
      [["pend-4", "sec-4", "pendiente4@alumnos.ubiobio.cl"]]
    );
  } finally {
    client.close();
  }
});
