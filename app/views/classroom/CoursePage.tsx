"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  CaretDown,
  FolderOpen,
  FolderSimple,
  MagnifyingGlass,
  SquaresFour,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { Course } from "../../../lib/courses";
import type { ClassroomState } from "../../../lib/firebase-classroom-client";
import {
  PAGE_POSTS_LIMIT,
  sectionAnchor,
  type CoursePage as CoursePageModel,
  type PageSectionView,
} from "../../../lib/course-page";
import { CoursePageSkeleton } from "../ViewSkeletons";
import { EmptyState } from "./EmptyState";
import { filterPostsByQuery, normalizeSearchText } from "./classroom-utils";
import { PageItemContent, VisibilityNote, type OpenAttachment } from "./CoursePageItems";

// Implements: REQ-PAGE-03, REQ-PERF-01
const CoursePageEditor = dynamic(
  () => import("./CoursePageEditor").then((module) => module.CoursePageEditor),
  { ssr: false, loading: () => <CoursePageSkeleton /> }
);

export type ComposeSeed = { title: string; body: string };

const SEARCH_THRESHOLD = 4;

function collapsedKey(courseId: string) {
  return `ceoubb:page-collapsed:${courseId}`;
}

function readCollapsed(courseId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(collapsedKey(courseId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function storeCollapsed(courseId: string, ids: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(collapsedKey(courseId), JSON.stringify([...ids]));
  } catch {
    return;
  }
}

// Implements: REQ-PAGE-01, REQ-PAGE-02
const PageSectionBlock = memo(function PageSectionBlock({
  section,
  collapsed,
  onToggle,
  openAttachment,
}: {
  section: PageSectionView;
  collapsed: boolean;
  onToggle?: (sectionId: string) => void;
  openAttachment: OpenAttachment;
}) {
  const anchor = sectionAnchor(section.id);
  return (
    <section
      aria-labelledby={`${anchor}-title`}
      className="page-section"
      data-collapsed={collapsed}
      data-hidden={section.hidden}
      id={anchor}
    >
      <header className="page-section-head">
        <h2 id={`${anchor}-title`}>
          <button
            aria-controls={`${anchor}-body`}
            aria-expanded={!collapsed}
            className="page-section-toggle"
            disabled={!onToggle}
            onClick={() => onToggle?.(section.id)}
            type="button"
          >
            {collapsed ? (
              <FolderSimple
                aria-hidden="true"
                className="page-section-folder"
                size={22}
                weight="duotone"
              />
            ) : (
              <FolderOpen
                aria-hidden="true"
                className="page-section-folder"
                size={22}
                weight="duotone"
              />
            )}
            <span className="page-section-title">{section.title}</span>
            <span aria-hidden={!collapsed} className="page-section-count num">
              {section.items.length} {section.items.length === 1 ? "elemento" : "elementos"}
            </span>
            {onToggle && <CaretDown aria-hidden="true" className="page-section-caret" size={16} />}
          </button>
        </h2>
        <VisibilityNote hidden={section.hidden} noun="sección" publishAt={section.publishAt} />
      </header>
      <div className="page-section-body" hidden={collapsed} id={`${anchor}-body`}>
        {!collapsed &&
          (section.items.length === 0 ? (
            <p className="page-section-empty">Esta sección aún no tiene contenido.</p>
          ) : (
            section.items.map((item) => (
              <div
                className="page-item"
                data-hidden={item.hidden}
                data-type={item.itemType}
                key={item.id}
              >
                <PageItemContent item={item} openAttachment={openAttachment} />
                <VisibilityNote hidden={item.hidden} noun="elemento" publishAt={item.publishAt} />
              </div>
            ))
          ))}
      </div>
    </section>
  );
});

// Implements: REQ-PAGE-01, REQ-PAGE-05
export function PageSectionsView({
  courseId,
  sections,
  openAttachment,
}: {
  courseId: string;
  sections: readonly PageSectionView[];
  openAttachment: OpenAttachment;
}) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(courseId));
  const persistedCourseRef = useRef(courseId);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const itemCount = sections.reduce((total, section) => total + section.items.length, 0);
  // Implements: REQ-PAG-06
  const visibleSections = useMemo(() => {
    if (!deferredQuery) return sections;
    const needle = normalizeSearchText(deferredQuery);
    return sections
      .map((section) =>
        normalizeSearchText(section.title).includes(needle)
          ? section
          : { ...section, items: filterPostsByQuery(section.items, deferredQuery) }
      )
      .filter((section) => section.items.length > 0);
  }, [deferredQuery, sections]);

  useEffect(() => {
    if (persistedCourseRef.current !== courseId) {
      persistedCourseRef.current = courseId;
      return;
    }

    storeCollapsed(courseId, collapsed);
  }, [collapsed, courseId]);

  const toggle = useCallback((sectionId: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);

      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const allClosed = sections.every((section) => collapsed.has(section.id));

  return (
    <>
      <div className="course-content-tools">
        <h2>Contenido del ramo</h2>
        {itemCount >= SEARCH_THRESHOLD && (
          <search className="classroom-search-box">
            <MagnifyingGlass aria-hidden="true" size={16} />
            <input
              aria-label="Buscar en el contenido del ramo"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar en el contenido"
              type="search"
              value={query}
            />
            {query && (
              <button
                aria-label="Limpiar búsqueda"
                className="search-clear-btn"
                onClick={() => setQuery("")}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            )}
          </search>
        )}

        {sections.length > 1 && !deferredQuery && (
          <button
            type="button"
            onClick={() =>
              setCollapsed(new Set(allClosed ? [] : sections.map((section) => section.id)))
            }
          >
            {allClosed ? "Expandir todo" : "Contraer todo"}
          </button>
        )}
      </div>
      {deferredQuery && visibleSections.length > 0 && (
        <p className="page-search-results num" role="status">
          {visibleSections.length === 1
            ? "1 sección coincide"
            : visibleSections.length + " secciones coinciden"}{" "}
          con «{deferredQuery}».
        </p>
      )}
      {visibleSections.length === 0 ? (
        <p className="empty-row" role="status">
          Nada en el ramo coincide con «{deferredQuery}».
        </p>
      ) : (
        <div className="page-sections">
          {visibleSections.map((section) => (
            <PageSectionBlock
              collapsed={!deferredQuery && collapsed.has(section.id)}
              key={section.id}
              onToggle={deferredQuery ? undefined : toggle}
              openAttachment={openAttachment}
              section={section}
            />
          ))}
        </div>
      )}
    </>
  );
}

// Implements: REQ-PAGE-01, REQ-PAGE-03, REQ-PAGE-12
export function CoursePage({
  course,
  classroom,
  page,
  team,
  canEdit,
  editing,
  onStartEditing,
  onFinishEditing,
  openAttachment,
  retry,
}: {
  course: Course;
  classroom: ClassroomState;
  page: CoursePageModel;
  team: boolean;
  canEdit: boolean;
  editing: boolean;
  onStartEditing: () => void;
  onFinishEditing: (seed: ComposeSeed | null) => void;
  openAttachment: OpenAttachment;
  retry: () => void;
}) {
  const loading = classroom.postsStatus === "loading" || classroom.sectionsStatus === "loading";
  if (editing && canEdit) {
    return (
      <CoursePageEditor
        classroom={classroom}
        course={course}
        onDone={onFinishEditing}
        openAttachment={openAttachment}
        retry={retry}
        teamPage={page}
      />
    );
  }

  return (
    <section aria-label={`Contenido de ${course.name}`} className="course-page">
      {team && classroom.postsOverflow && (
        <p className="page-notice" role="status">
          <WarningCircle aria-hidden="true" size={18} />
          <span>
            Este ramo superó los <span className="num">{PAGE_POSTS_LIMIT}</span> elementos y avisos
            visibles. Los más antiguos no se muestran: mueve material que ya no se usa a la
            papelera.
          </span>
        </p>
      )}
      {loading ? (
        <CoursePageSkeleton />
      ) : page.sections.length === 0 ? (
        <EmptyState
          action={
            canEdit ? (
              <button className="empty-state-action" onClick={onStartEditing} type="button">
                Empezar a armar la página <ArrowRight aria-hidden="true" size={15} />
              </button>
            ) : undefined
          }
          description={
            canEdit
              ? "Organiza el ramo en secciones con el nombre que quieras, como la descripción del curso, cada unidad o las evaluaciones, y agrega textos, archivos, enlaces e imágenes en cada una."
              : "Cuando el equipo docente publique material en este ramo, aparecerá aquí ordenado por secciones."
          }
          icon={SquaresFour}
          title={canEdit ? "La página del ramo está vacía" : "Todavía no hay contenido"}
        />
      ) : (
        <PageSectionsView
          key={course.id}
          courseId={course.id}
          openAttachment={openAttachment}
          sections={page.sections}
        />
      )}
    </section>
  );
}
