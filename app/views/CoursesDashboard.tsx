"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQueryState, parseAsString } from "nuqs";
import { ArrowRight, ChalkboardTeacher, MagnifyingGlass, X } from "@phosphor-icons/react";
import { AnimatedUnderline } from "@/components/motion/animated-underline-link";
import { normalizeSearchText } from "./classroom/classroom-utils";
import { subscribeClock } from "../../lib/hooks/use-clock";
import { timeOfMinutes } from "../../lib/planner";
import { CourseCard } from "./CourseCard";
import { EmptyState } from "./classroom/EmptyState";
import { AgendaSkeleton } from "./skeleton-bones";
import type { Course } from "../../lib/courses";
import type { CourseActivity } from "../../lib/firebase-classroom-client";
import {
  countdown,
  dayOf,
  evaluationUrgency,
  getSantiagoDateISO,
  getSantiagoMinutes,
  weekdayOf,
} from "../../lib/portal-utils";
import type { CalendarEntry } from "../../lib/portal-utils";

const AGENDA_LIMIT = 3;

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
  const due = countdown(entry.date);
  return (
    <li>
      <button className="agenda-row" onClick={() => openCourse(course)} type="button">
        <time className="agenda-day" dateTime={entry.date}>
          <b>{Number(dayOf(entry.date))}</b>
          <span>{weekdayOf(entry.date)}</span>
        </time>
        <span className="agenda-copy">
          <strong>{entry.title ?? entry.detail}</strong>
          <span>{course.name}</span>
        </span>
        <span className="agenda-open">
          <AnimatedUnderline>Ir al ramo</AnimatedUnderline>{" "}
          <ArrowRight aria-hidden="true" size={15} />
        </span>
        <span className="agenda-due" data-urgency={evaluationUrgency(entry.date)}>
          {due === "Hoy" && entry.deadline ? `Hoy a las ${entry.deadline}` : due}
        </span>
      </button>
    </li>
  );
}

function DashboardAgenda({
  items,
  ready,
  onCalendar,
  openCourse,
}: {
  items: AgendaItem[];
  ready: boolean;
  onCalendar: () => void;
  openCourse: (course: Course) => void;
}) {
  return (
    <section className="dashboard-agenda">
      <div className="dashboard-title">
        <h1>Próximas entregas</h1>
        {items.length > AGENDA_LIMIT && (
          <button className="text-link" onClick={onCalendar} type="button">
            Ver todas en el calendario
          </button>
        )}
      </div>
      {items.length > 0 ? (
        <ol className="agenda-sheet">
          {items.slice(0, AGENDA_LIMIT).map((item) => (
            <AgendaRow item={item} key={item.entry.key} openCourse={openCourse} />
          ))}
        </ol>
      ) : ready ? (
        <p className="agenda-clear">No tienes entregas próximas.</p>
      ) : (
        <AgendaSkeleton />
      )}
    </section>
  );
}

function ArchivedCourses({
  courses,
  hasMore,
  loading,
  onLoadMore,
  openCourse,
}: {
  courses: Course[];
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  openCourse: (course: Course) => void;
}) {
  return (
    <>
      <ul className="archived-courses">
        {courses.map((course) => (
          <li key={course.id}>
            <button
              aria-label={`Abrir en solo lectura el ramo ${course.name}`}
              onClick={() => openCourse(course)}
              style={{ "--course-tone": course.tone } as React.CSSProperties}
              type="button"
            >
              <span aria-hidden="true" className="archived-course-tone" />
              <strong>{course.name}</strong>
              <span>
                {course.code}, sección {course.section}
              </span>
              <span>{course.period}</span>
            </button>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button
          className="secondary-button archived-load-more"
          disabled={loading}
          onClick={onLoadMore}
          type="button"
        >
          {loading ? "Cargando historial…" : "Cargar más ramos"}
        </button>
      )}
    </>
  );
}

// Implements: REQ-URL-01, REQ-URL-02
export function CoursesDashboard({
  ready,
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
  ready: boolean;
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
      if (list.length > AGENDA_LIMIT) break;
    }
    return list;
  }, [courseMap, entries, now, todayISO]);

  const filter = useRef<HTMLInputElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const showFilter = filterOpen || Boolean(busqueda);
  const clearFilter = () => {
    setFilterOpen(true);
    setBusqueda("");
    filter.current?.focus();
  };
  const query = normalizeSearchText(busqueda);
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
      <DashboardAgenda
        items={upcoming}
        onCalendar={onCalendar}
        openCourse={openCourse}
        ready={ready}
      />
      <section className="dashboard-courses">
        <div className="dashboard-title">
          <h2>{showArchived ? "Ramos archivados" : "Mis cursos"}</h2>
          {!showArchived && (
            <span className="sr-only" role="status">
              {displayedCourses.length} {displayedCourses.length === 1 ? "sección" : "secciones"}
            </span>
          )}
          {!showArchived && (courses.length > 2 || showFilter) && (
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
          {archivedCourses.length > 0 && (
            <button
              className="text-link"
              onClick={() => setShowArchived((current) => !current)}
              type="button"
            >
              {showArchived ? "Volver a mis cursos" : "Ramos archivados"}
            </button>
          )}
        </div>
        {showArchived ? (
          <ArchivedCourses
            courses={archivedCourses}
            hasMore={archivedHasMore}
            loading={archivedLoading}
            onLoadMore={onLoadMoreArchived}
            openCourse={openCourse}
          />
        ) : (
          <>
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
                        <button
                          className="empty-state-action"
                          onClick={manageCourses}
                          type="button"
                        >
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
          </>
        )}
      </section>
    </>
  );
}
