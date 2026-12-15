"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQueryState, parseAsString } from "nuqs";
import {
  Archive,
  ArrowRight,
  CalendarBlank,
  CalendarCheck,
  CaretDown,
  ChalkboardTeacher,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import { AnimatedUnderline } from "@/components/motion/animated-underline-link";
import { normalizeSearchText } from "./classroom/classroom-utils";
import { subscribeClock } from "../../lib/hooks/use-clock";
import { timeOfMinutes } from "../../lib/planner";
import { longDate, useCompactViewport } from "./calendar/calendar-constants";
import { CourseCard } from "./CourseCard";
import { EmptyState } from "./classroom/EmptyState";
import type { Course } from "../../lib/courses";
import type { CourseActivity } from "../../lib/firebase-classroom-client";
import {
  countdown,
  dayOf,
  firstName,
  getSantiagoDateISO,
  monthOf,
  getSantiagoMinutes,
} from "../../lib/portal-utils";
import type { CalendarEntry, User } from "../../lib/portal-utils";

const AGENDA_LIMIT = 4;

function agendaTime() {
  const now = new Date();
  return getSantiagoDateISO(now) + "T" + timeOfMinutes(getSantiagoMinutes(now));
}

type AgendaItem = { entry: CalendarEntry; course: Course };

function AgendaRow({
  item: { entry, course },
  openCourse,
}: {
  item: AgendaItem;
  openCourse: (course: Course) => void;
}) {
  return (
    <details className="agenda-row" name="upcoming">
      <summary>
        <h3 className="agenda-summary">
          <time className="agenda-day num" dateTime={entry.date}>
            <b>{dayOf(entry.date)}</b>
            <span>{monthOf(entry.date)}</span>
          </time>
          <span className="agenda-copy">
            <strong>{entry.title ?? entry.detail}</strong>
            <span>{course.name}</span>
          </span>
          <CaretDown size={16} aria-hidden="true" />
        </h3>
      </summary>
      <div className="agenda-detail">
        <div className="agenda-meta num">
          <span>{countdown(entry.date)}</span>
          {entry.deadline !== undefined && (
            <span>{entry.deadline ? `Entrega a las ${entry.deadline}` : "Entrega"}</span>
          )}
          {entry.weight !== undefined && <span>{entry.weight}% de la nota</span>}
        </div>
        <button
          type="button"
          className="agenda-open"
          aria-label={`Ir al ramo ${course.name}`}
          onClick={() => openCourse(course)}
        >
          <AnimatedUnderline>Ir al ramo</AnimatedUnderline>{" "}
          <ArrowRight aria-hidden="true" size={15} />
        </button>
      </div>
    </details>
  );
}

function DashboardAgenda({
  items: [next, ...later],
  onCalendar,
  openCourse,
}: {
  items: AgendaItem[];
  onCalendar: () => void;
  openCourse: (course: Course) => void;
}) {
  const compact = useCompactViewport();
  return (
    <section className="dashboard-section dashboard-agenda">
      <div className="section-title">
        <h2>En tu agenda</h2>
        <button
          className="agenda-calendar-link"
          title="Calendario"
          onClick={onCalendar}
          type="button"
        >
          <CalendarBlank size={16} aria-hidden="true" />
          <span className="sr-only">Calendario</span>
        </button>
      </div>
      {next ? (
        <div className="agenda-sheet">
          <div className="agenda-next">
            <AgendaRow item={next} openCourse={openCourse} />
          </div>
          {later.length > 0 && (
            <details className="agenda-remaining" open={!compact}>
              <summary>
                <span className="num">
                  {later.length === 1
                    ? "Otra fecha próxima"
                    : `Otras ${later.length} fechas próximas`}
                </span>
                <CaretDown size={16} aria-hidden="true" />
              </summary>
              <ol aria-label="Siguientes entregas y evaluaciones" className="agenda-later">
                {later.map((item) => (
                  <li key={item.entry.key}>
                    <AgendaRow item={item} openCourse={openCourse} />
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      ) : (
        <div className="pending-clear agenda-clear">
          <CalendarCheck aria-hidden="true" size={26} />
          <div>
            <h3>Sin entregas ni evaluaciones próximas</h3>
            <p>Puedes reservar tiempo de estudio en el calendario.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function ArchivedCoursesSection({
  archivedCourses,
  archivedHasMore,
  archivedLoading,
  onLoadMoreArchived,
  openCourse,
}: {
  archivedCourses: Course[];
  archivedHasMore: boolean;
  archivedLoading: boolean;
  onLoadMoreArchived: () => void;
  openCourse: (course: Course) => void;
}) {
  if (archivedCourses.length === 0) return null;

  return (
    <details className="archived-courses">
      <summary>
        <span>
          <Archive aria-hidden="true" size={20} weight="fill" />
          <strong>Ramos archivados</strong>
        </span>
        <small className="num">
          {archivedCourses.length} {archivedCourses.length === 1 ? "ramo" : "ramos"}
        </small>
      </summary>
      <div className="archived-course-list">
        {archivedCourses.map((course) => (
          <article className="archived-course-row" key={course.id}>
            <span
              aria-hidden="true"
              className="archived-course-tone"
              style={{ "--course-tone": course.tone } as React.CSSProperties}
            />
            <div>
              <strong>{course.name}</strong>
              <small>
                <span className="num">{course.code}</span> · {course.period} · Sección{" "}
                <span className="num">{course.section}</span>
              </small>
            </div>
            <button
              aria-label={`Abrir en solo lectura el ramo ${course.name}`}
              onClick={() => openCourse(course)}
              type="button"
            >
              Abrir en solo lectura <ArrowRight aria-hidden="true" size={15} />
            </button>
          </article>
        ))}
      </div>
      {archivedHasMore && (
        <button
          className="secondary-button archived-load-more"
          disabled={archivedLoading}
          onClick={onLoadMoreArchived}
          type="button"
        >
          {archivedLoading ? "Cargando historial…" : "Cargar más ramos"}
        </button>
      )}
    </details>
  );
}

// Implements: REQ-URL-01, REQ-URL-02
export function CoursesDashboard({
  user,
  courses,
  archivedCourses,
  archivedHasMore,
  archivedLoading,
  activity,
  seen,
  entries,
  manageCourses,
  onCalendar,
  openCourse,
  onLoadMoreArchived,
}: {
  user: User;
  courses: Course[];
  archivedCourses: Course[];
  archivedHasMore: boolean;
  archivedLoading: boolean;
  activity: CourseActivity[];
  seen: Record<string, string>;
  entries: CalendarEntry[];
  manageCourses?: () => void;
  onCalendar: () => void;
  openCourse: (course: Course) => void;
  onLoadMoreArchived: () => void;
}) {
  const [busqueda, setBusqueda] = useQueryState(
    "busqueda",
    parseAsString.withDefault("").withOptions({ shallow: true, throttleMs: 300 })
  );

  const courseMap = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses]);

  const now = useSyncExternalStore(subscribeClock, agendaTime, () => "");
  const todayISO = now.slice(0, 10);
  const upcoming = useMemo(() => {
    const list: AgendaItem[] = [];
    if (!now) return list;
    for (const entry of entries) {
      if (
        entry.date < todayISO ||
        (entry.date === todayISO && entry.deadline && entry.deadline < now.slice(11))
      )
        continue;
      const course = courseMap.get(entry.courseId);
      if (!course) continue;
      list.push({ entry, course });
      if (list.length === AGENDA_LIMIT) break;
    }
    return list;
  }, [courseMap, entries, now, todayISO]);

  const filter = useRef<HTMLInputElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const showFilter = filterOpen || Boolean(busqueda);
  const clearFilter = () => {
    setFilterOpen(true);
    setBusqueda("");
    filter.current?.focus();
  };
  const query = normalizeSearchText(busqueda);
  const period = courses.every((course) => course.period === courses[0].period)
    ? courses[0]?.period
    : undefined;
  const displayedCourses = query
    ? courses.filter((course) =>
        [course.name, course.code, course.section, course.teacher].some((field) =>
          normalizeSearchText(field).includes(query)
        )
      )
    : courses;

  // Implements: REQ-PERF-07
  const activitySummaryByCourse = useMemo(() => {
    const activityMap = new Map<string, { total: number; unseen: number }>();
    for (const item of activity) {
      const current = activityMap.get(item.courseId) ?? { total: 0, unseen: 0 };
      current.total += 1;
      const seenAt = seen[item.courseId];
      if (!seenAt || item.createdAt > seenAt) {
        current.unseen += 1;
      }
      activityMap.set(item.courseId, current);
    }

    return activityMap;
  }, [activity, seen]);

  return (
    <>
      <section className="page-head lead dashboard-heading">
        <div>
          <h1>Hola, {firstName(user.name)}</h1>

          <p>
            {todayISO && <time dateTime={todayISO}>{longDate(todayISO)}</time>}
            {period && (
              <>
                {todayISO && <span aria-hidden="true">·</span>}
                <b className="num">{period}</b>
              </>
            )}
          </p>
          {manageCourses && courses.length > 0 && (
            <button className="dashboard-manage" type="button" onClick={manageCourses}>
              Administrar ramos <ArrowRight aria-hidden="true" size={16} />
            </button>
          )}
        </div>
      </section>
      <div className="dashboard-workspace">
        <section className="dashboard-section dashboard-courses">
          <div className="section-title">
            <h2>Mis cursos</h2>
            <span className="sr-only" role="status">
              {displayedCourses.length} {displayedCourses.length === 1 ? "sección" : "secciones"}
            </span>
            {(courses.length > 2 || showFilter) && (
              <button
                ref={filterButton}
                className="course-filter-toggle"
                type="button"
                aria-label="Filtrar cursos"
                title="Filtrar cursos"
                aria-expanded={showFilter}
                aria-controls="course-filter"
                onClick={() => {
                  if (showFilter) setBusqueda("");
                  setFilterOpen(!showFilter);
                  if (!showFilter) requestAnimationFrame(() => filter.current?.focus());
                }}
              >
                {showFilter ? (
                  <X size={18} aria-hidden="true" />
                ) : (
                  <MagnifyingGlass size={18} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
          <div id="course-filter" hidden={!showFilter}>
            <div className="dashboard-filter">
              <MagnifyingGlass aria-hidden="true" size={16} />
              <input
                ref={filter}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setBusqueda("");
                    setFilterOpen(false);
                    filterButton.current?.focus();
                  }
                }}
                aria-label="Filtrar cursos"
                placeholder="Ramo, código o docente"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
              {busqueda && (
                <button aria-label="Limpiar filtro" type="button" onClick={clearFilter}>
                  <X aria-hidden="true" size={14} weight="bold" />
                </button>
              )}
            </div>
          </div>
          <div className="course-grid">
            {courses.length === 0 && (
              <div className="course-empty-state">
                <EmptyState
                  icon={ChalkboardTeacher}
                  title={
                    manageCourses
                      ? "Todavía no administras ningún ramo"
                      : "No tienes ramos vigentes en este período"
                  }
                  description={
                    manageCourses
                      ? "Crea una sección para preparar su aula, publicar material y abrir el libro de notas."
                      : "Tus secciones aparecerán aquí en cuanto tu matrícula quede activa."
                  }
                  action={
                    manageCourses ? (
                      <button className="empty-state-action" onClick={manageCourses} type="button">
                        Administrar ramos <ArrowRight aria-hidden="true" size={15} />
                      </button>
                    ) : undefined
                  }
                />
              </div>
            )}
            {courses.length > 0 && !displayedCourses.length && (
              <EmptyState
                icon={MagnifyingGlass}
                title="No encontramos cursos"
                description="Prueba con otro nombre, código o sección."
                action={
                  <button className="empty-state-action" type="button" onClick={clearFilter}>
                    Ver todos los cursos
                  </button>
                }
              />
            )}
            {displayedCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                summary={activitySummaryByCourse.get(course.id)}
                onOpen={openCourse}
              />
            ))}
          </div>
        </section>
        <DashboardAgenda items={upcoming} onCalendar={onCalendar} openCourse={openCourse} />
      </div>
      <ArchivedCoursesSection
        archivedCourses={archivedCourses}
        archivedHasMore={archivedHasMore}
        archivedLoading={archivedLoading}
        onLoadMoreArchived={onLoadMoreArchived}
        openCourse={openCourse}
      />
    </>
  );
}
