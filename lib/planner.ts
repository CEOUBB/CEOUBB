import type { Course } from "./courses";
import type { GradeItem } from "./grades";

/** Primera y última hora visibles en la grilla semanal. */
export const DAY_START_HOUR = 8;
export const DAY_END_HOUR = 21;
export const DAY_START_MINUTES = DAY_START_HOUR * 60;
export const DAY_END_MINUTES = DAY_END_HOUR * 60;

/** Tono de los bloques personales sin ramo asociado (ink-500 del sistema). */
export const PERSONAL_TONE = "#57657a";

export type PersonalEventKind = "study" | "personal" | "task" | "clase";

export type PersonalEvent = {
  id: string;
  title: string;
  detail: string;
  date: string;
  startTime: string;
  endTime: string;
  courseId: string | null;
  kind: PersonalEventKind;
  completed: boolean;
};

export type PlannerKind = "evaluation" | "deadline" | PersonalEventKind;

export type PlannerItem = {
  id: string;
  source: "gradebook_eval" | "course_post_deadline" | "user_personal";
  title: string;
  detail: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  courseId: string | null;
  courseName: string | null;
  tone: string;
  kind: PlannerKind;
  completed: boolean;
};

export type PlacedBlock = PlannerItem & {
  startMinutes: number;
  endMinutes: number;
  column: number;
  columns: number;
};

/** Formas mínimas que necesita el agregador; evita acoplar este módulo al cliente Firebase. */
export type PlannerGradebook = { courseId: string; items: GradeItem[] };
export type PlannerDeadline = {
  id: string;
  courseId: string;
  title: string;
  dueDate: string;
  kind?: string;
};

type AcademicDate = {
  id: string;
  courseId: string;
  title: string;
  date: string;
  weight?: number;
  deadline?: string;
};

export function academicDates(gradebooks: PlannerGradebook[], deadlines: PlannerDeadline[]) {
  const dates: AcademicDate[] = [];
  const assessments = new Map<string, AcademicDate>();
  for (const { courseId, items } of gradebooks) {
    for (const { id, name, date, weight } of items) {
      if (!isIsoDate(date)) continue;
      const entry = { id, courseId, title: name, date, weight };
      dates.push(entry);
      assessments.set(JSON.stringify([courseId, date, name]), entry);
    }
  }

  for (const { id, courseId, title, dueDate, kind } of deadlines) {
    const due = dueDateParts(dueDate);
    if (!due) continue;
    const key = JSON.stringify([courseId, due.date, title]);
    const assessment = assessments.get(key);
    const deadline = due.time ?? "";
    if (assessment && kind === "assessment") {
      assessment.deadline = deadline;
      assessments.delete(key);
    } else {
      dates.push({ id, courseId, title, date: due.date, deadline });
    }
  }
  return dates;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})/;

export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_DATE.test(value) &&
    !Number.isNaN(atNoon(value).getTime()) &&
    atNoon(value).toISOString().slice(0, 10) === value
  );
}

function atNoon(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

export function dateFieldText(value: string): string {
  return isIsoDate(value) ? value.split("-").reverse().join("/") : value;
}

export function typedDate(text: string): string {
  const grouped = dateFieldText(text)
    .replace(/^(\d{2})(\d)/, "$1/$2")
    .replace(/^(\d{1,2}\/\d{2})(\d)/, "$1/$2");
  const iso = grouped.split("/").reverse().join("-");
  return isIsoDate(iso) ? iso : grouped;
}

export function completedDate(value: string): string {
  return typedDate(value.trim().replace(/(^|\/)(\d)(?=\/)/g, "$10$2"));
}

/** Desplaza una fecha ISO en días sin arrastrar el huso horario del navegador. */
export function shiftDate(iso: string, days: number): string {
  const moment = atNoon(iso);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
}

/** Los siete días de la semana que contiene `anchor`, de lunes a domingo. */
export function weekDates(anchor: string): string[] {
  const weekday = atNoon(anchor).getUTCDay();
  const start = shiftDate(anchor, -(weekday === 0 ? 6 : weekday - 1));
  return Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
}

// Implements: REQ-CEO72-01
export function monthDates(anchor: string): string[] {
  const first = `${anchor.slice(0, 7)}-01`;
  const last = shiftDate(shiftMonth(first, 1), -1);
  const start = weekDates(first)[0];
  const end = weekDates(last)[6];
  const count = Math.round((atNoon(end).getTime() - atNoon(start).getTime()) / 86400000) + 1;
  return Array.from({ length: count }, (_, index) => shiftDate(start, index));
}

export function shiftMonth(anchor: string, months: number): string {
  const date = atNoon(`${anchor.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

// Implements: REQ-CEO72-02 — sesiones independientes, máximo 27 por semestre.
export function weeklyDates(date: string, until?: string): string[] {
  if (!isIsoDate(date)) throw new Error("Elige una fecha válida.");
  if (until === undefined) return [date];
  if (!isIsoDate(until) || until < date || until > shiftDate(date, 182)) {
    throw new Error(
      "La repetición debe terminar entre la fecha inicial y las próximas 26 semanas."
    );
  }
  const dates: string[] = [];
  for (let next = date; next <= until; next = shiftDate(next, 7)) dates.push(next);
  return dates;
}

// Implements: REQ-CEO72-03 — selección en pasos de 15 minutos, dentro del horario.
export function gridMinutes(y: number, top: number, height: number): number {
  return Math.max(
    DAY_START_MINUTES,
    Math.min(
      DAY_END_MINUTES - 15,
      DAY_START_MINUTES +
        Math.floor((((y - top) / height) * (DAY_END_MINUTES - DAY_START_MINUTES)) / 15) * 15
    )
  );
}

export function movedBlockTimes(start: number, duration: number) {
  const bounded = Math.max(DAY_START_MINUTES, Math.min(DAY_END_MINUTES - duration, start));
  return { startTime: timeOfMinutes(bounded), endTime: timeOfMinutes(bounded + duration) };
}

// Implements: REQ-CEO72-07 — la duración mínima es un cuarto de hora y el cierre no pasa de las 21:00.
export function resizedBlockTimes(start: number, end: number) {
  const bounded = Math.max(start + 15, Math.min(DAY_END_MINUTES, end));
  return { startTime: timeOfMinutes(start), endTime: timeOfMinutes(bounded) };
}

export type CalendarView = "day" | "week" | "month" | "agenda";

export const AGENDA_DAYS = 28;

// Implements: REQ-CEO72-05
export function viewDates(view: CalendarView, anchor: string): string[] {
  if (view === "day") return [anchor];
  if (view === "week") return weekDates(anchor);
  if (view === "month") return monthDates(anchor);
  return Array.from({ length: AGENDA_DAYS }, (_, index) => shiftDate(anchor, index));
}

export function stepDate(view: CalendarView, date: string, direction: 1 | -1): string {
  if (view === "day") return shiftDate(date, direction);
  if (view === "week") return shiftDate(date, 7 * direction);
  if (view === "month") return shiftMonth(date, direction);
  return shiftDate(date, AGENDA_DAYS * direction);
}

export function durationLabel(startTime: string, endTime: string): string {
  const minutes = minutesOf(endTime) - minutesOf(startTime);
  if (minutes <= 0) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function normalizeTime(value: unknown): string | null {
  const match = TIME_PATTERN.exec(String(value ?? ""));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function minutesOf(time: string): number {
  const normalized = normalizeTime(time);
  if (!normalized) return 0;
  return Number(normalized.slice(0, 2)) * 60 + Number(normalized.slice(3, 5));
}

export function timeOfMinutes(minutes: number): string {
  const bounded = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  return `${String(Math.floor(bounded / 60)).padStart(2, "0")}:${String(bounded % 60).padStart(2, "0")}`;
}

/** Acepta "YYYY-MM-DD" o "YYYY-MM-DDTHH:MM…" y devuelve "" cuando no hay fecha usable. */
export function normalizeDueDate(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const date = raw.slice(0, 10);
  if (!isIsoDate(date)) return "";
  const time = normalizeTime(raw.slice(11));
  return time ? `${date}T${time}` : date;
}

export function dueDateParts(value: string): { date: string; time: string | null } | null {
  const normalized = normalizeDueDate(value);
  if (!normalized) return null;
  return {
    date: normalized.slice(0, 10),
    time: normalized.length > 10 ? normalized.slice(11, 16) : null,
  };
}

/**
 * Mensaje de error en español, o `null` cuando el bloque es válido.
 * Único punto de validación: lo usan el formulario y el cliente Firestore.
 */
export function validateBlock(input: {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
}): string | null {
  if (!input.title.trim()) return "Escribe un título para el bloque.";
  if (!isIsoDate(input.date)) return "Elige una fecha válida.";
  const start = normalizeTime(input.startTime);
  const end = normalizeTime(input.endTime);
  if (!start || !end) return "Indica la hora de inicio y la de término.";
  const startMinutes = minutesOf(start);
  const endMinutes = minutesOf(end);
  if (endMinutes <= startMinutes) return "La hora de término debe ser posterior a la de inicio.";
  if (startMinutes < DAY_START_MINUTES || endMinutes > DAY_END_MINUTES) {
    return `El calendario cubre de ${timeOfMinutes(DAY_START_MINUTES)} a ${timeOfMinutes(DAY_END_MINUTES)}.`;
  }
  return null;
}

/** Une gradebooks, entregas de publicaciones y bloques personales en un solo feed ordenado. */
export function plannerItems(input: {
  courses: Course[];
  gradebooks: PlannerGradebook[];
  deadlines: PlannerDeadline[];
  personal: PersonalEvent[];
  from: string;
  to: string;
}): PlannerItem[] {
  const byId = new Map<string, Course>();
  for (const course of input.courses) {
    byId.set(course.id, course);
  }
  const inRange = (date: string) => date >= input.from && date <= input.to;
  const items: PlannerItem[] = [];

  for (const item of academicDates(input.gradebooks, input.deadlines)) {
    const course = byId.get(item.courseId);
    if (!course || !inRange(item.date)) continue;
    const delivery = item.deadline !== undefined;
    const label = item.deadline ? `Entrega ${item.deadline}` : "Entrega";
    const weight = item.weight === undefined ? "" : `${item.weight}% de la nota`;
    items.push({
      id: item.weight === undefined ? `due-${item.id}` : `eval-${course.id}-${item.id}`,
      source: delivery ? "course_post_deadline" : "gradebook_eval",
      title: item.title,
      detail: delivery ? [label, weight].filter(Boolean).join(" · ") : weight,
      date: item.date,
      startTime: null,
      endTime: null,
      courseId: course.id,
      courseName: course.name,
      tone: course.tone,
      kind: delivery ? "deadline" : "evaluation",
      completed: false,
    });
  }

  for (const event of input.personal) {
    if (!isIsoDate(event.date) || !inRange(event.date)) continue;
    const start = normalizeTime(event.startTime);
    const end = normalizeTime(event.endTime);
    if (!start || !end || minutesOf(end) <= minutesOf(start)) continue;
    const course = event.courseId ? byId.get(event.courseId) : undefined;
    items.push({
      id: event.id,
      source: "user_personal",
      title: event.title,
      detail: event.detail,
      date: event.date,
      startTime: start,
      endTime: end,
      courseId: course?.id ?? null,
      courseName: course?.name ?? null,
      tone: course?.tone ?? PERSONAL_TONE,
      kind: event.kind,
      completed: event.completed,
    });
  }

  return items.sort((first, second) => {
    if (first.date !== second.date) return first.date < second.date ? -1 : 1;
    const leftTime = first.startTime ?? "";
    const rightTime = second.startTime ?? "";

    if (leftTime !== rightTime) return leftTime < rightTime ? -1 : 1;
    return first.title.localeCompare(second.title);
  });
}

export function dayItems(items: PlannerItem[], date: string) {
  const sameDay = items.filter((item) => item.date === date);
  return {
    ribbon: sameDay.filter((item) => !item.startTime),
    blocks: placeBlocks(sameDay),
  };
}

/**
 * Reparte en columnas los bloques que se solapan dentro de un mismo día.
 * Barrido lineal sobre bloques ya ordenados: agrupa por racimo de solapes y
 * asigna la primera columna libre de cada racimo.
 */
export function placeBlocks(items: PlannerItem[]): PlacedBlock[] {
  const timed: PlacedBlock[] = [];
  for (const item of items) {
    if (!item.startTime || !item.endTime) continue;
    timed.push({
      ...item,
      startMinutes: minutesOf(item.startTime),
      endMinutes: minutesOf(item.endTime),
      column: 0,
      columns: 1,
    });
  }
  timed.sort(
    (first, second) =>
      first.startMinutes - second.startMinutes || first.endMinutes - second.endMinutes
  );

  const placed: PlacedBlock[] = [];
  let cluster: PlacedBlock[] = [];
  let columnEnds: number[] = [];
  let clusterMaxEnd = 0;

  const flush = () => {
    for (const block of cluster) block.columns = columnEnds.length;
    placed.push(...cluster);
    cluster = [];
    columnEnds = [];
    clusterMaxEnd = 0;
  };

  for (const block of timed) {
    if (cluster.length > 0 && block.startMinutes >= clusterMaxEnd) flush();
    const free = columnEnds.findIndex((end) => end <= block.startMinutes);
    block.column = free === -1 ? columnEnds.length : free;
    columnEnds[block.column] = block.endMinutes;
    clusterMaxEnd = Math.max(clusterMaxEnd, block.endMinutes);
    cluster.push(block);
  }
  flush();

  return placed;
}
