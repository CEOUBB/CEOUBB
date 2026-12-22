import assert from "node:assert/strict";
import test from "node:test";
import { currentSectionId } from "../lib/course-page.ts";
import { courseCover, courseFromAcademicSection } from "../lib/courses.ts";

type PageSection = Parameters<typeof currentSectionId>[0][number];

function section(id: string, dates: { dueDate?: string; createdAt?: string }[], hidden = false) {
  return { id, hidden, items: dates } as PageSection;
}

test("the classroom opens the unit with the nearest deadline, then the newest one, then the first", () => {
  const today = "2026-09-22";
  const units = [
    section("intro", [{ dueDate: "", createdAt: "2026-08-01T12:00:00.000Z" }]),
    section("past", [{ dueDate: "2026-09-10", createdAt: "2026-09-01T12:00:00.000Z" }]),
    section("later", [{ dueDate: "2026-10-10", createdAt: "2026-08-10T12:00:00.000Z" }]),
    section("next", [{ dueDate: "2026-09-24", createdAt: "2026-08-10T12:00:00.000Z" }]),
    section("reserved", [{ dueDate: "2026-09-23", createdAt: "2026-09-20T12:00:00.000Z" }], true),
  ];
  assert.equal(currentSectionId(units, today), "next");
  assert.equal(currentSectionId(units.slice(0, 2), today), "past");
  assert.equal(currentSectionId([section("only", [])], today), "only");
});

test("the teacher tone wins, an invalid tone falls back and covers stay stable per code", () => {
  const base = {
    seccionId: "qa-tone",
    asignaturaCodigo: "QA-TONE",
    asignaturaNombre: "Ramo QA",
    periodoId: "qa",
    periodoNombre: "QA",
    periodoEstado: "abierto" as const,
    numeroSeccion: 1,
    docenteId: "qa",
    docenteNombre: "Docente QA",
    rolSeccion: "student" as const,
  };
  const derived = courseFromAcademicSection(base).tone;
  assert.equal(courseFromAcademicSection({ ...base, tono: "#0d9488" }).tone, "#0d9488");
  assert.equal(courseFromAcademicSection({ ...base, tono: "url(x)" }).tone, derived);
  assert.deepEqual(courseCover("QA-TONE"), courseCover("QA-TONE"));
});
