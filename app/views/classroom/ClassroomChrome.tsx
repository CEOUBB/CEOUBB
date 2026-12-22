"use client";

import { ArrowLeft } from "@phosphor-icons/react";
import { ViewTransition } from "react";
import type { Course } from "../../../lib/courses";
import { COURSE_TABS, type Tab } from "./classroom-utils";

// Implements: REQ-MOTION-04
export function ClassroomHeader({
  course,
  onBack,
  children,
}: {
  course: Course;
  onBack?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <header className="classroom-top">
      <ViewTransition default="none" name={`course-${course.id}`} share="course-divider">
        <div aria-hidden="true" className="course-print" />
      </ViewTransition>
      <div className="classroom-heading">
        <button className="classroom-back" onClick={onBack} type="button">
          <ArrowLeft size={16} weight="bold" aria-hidden="true" /> Mis cursos
        </button>
        <h1>{course.name}</h1>
        <p className="classroom-identity">
          {course.code}, sección {course.section}. {course.period}
          {course.teacher && `. ${course.teacher}`}
        </p>
      </div>
      {children}
    </header>
  );
}

// Implements: REQ-MOTION-06
export function ClassroomTabs({
  tab,
  onSelect,
  onKeyDown,
  inert = false,
}: {
  tab: Tab;
  onSelect?: (key: Tab) => void;
  onKeyDown?: (key: Tab, event: React.KeyboardEvent<HTMLButtonElement>) => void;
  inert?: boolean;
}) {
  return (
    <div
      aria-hidden={inert || undefined}
      aria-label={inert ? undefined : "Secciones del aula"}
      aria-orientation="horizontal"
      className="course-tabs"
      inert={inert}
      role={inert ? undefined : "tablist"}
    >
      {COURSE_TABS.map(({ key, label }) => {
        const isActive = tab === key;
        return (
          <button
            aria-controls={inert ? undefined : `classroom-panel-${key}`}
            aria-selected={inert ? undefined : isActive}
            className={isActive ? "active" : undefined}
            id={inert ? undefined : `classroom-tab-${key}`}
            key={key}
            onClick={() => onSelect?.(key)}
            onKeyDown={(event) => onKeyDown?.(key, event)}
            role={inert ? undefined : "tab"}
            tabIndex={isActive ? 0 : -1}
            type="button"
          >
            <span>{label}</span>
            {isActive && (
              <ViewTransition default="none" name="course-tab-indicator" share="tab-indicator">
                <span className="course-tab-indicator" aria-hidden="true" />
              </ViewTransition>
            )}
          </button>
        );
      })}
    </div>
  );
}
