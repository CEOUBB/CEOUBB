"use client";

import { FolderSimple } from "@phosphor-icons/react";
import type { Course } from "../lib/courses";
import { MobileSheet } from "./mobile-sheet";

export function MobileCoursesSheet({
  open,
  courses,
  screen,
  openedCourseId,
  onOpenChange,
  openCourse,
}: {
  open: boolean;
  courses: Course[];
  screen: string;
  openedCourseId?: string;
  onOpenChange: (open: boolean) => void;
  openCourse: (course: Course) => void;
}) {
  return (
    <MobileSheet
      onOpenChange={onOpenChange}
      open={open}
      title="Mis ramos"
      description={courses[0]?.period ?? ""}
    >
      <div className="sheet-list">
        {courses.length === 0 && (
          <p className="side-empty">
            Sin ramos en este período. Aparecerán aquí al quedar inscritos.
          </p>
        )}
        {courses.map((item) => (
          <button
            className="sheet-row"
            data-active={screen === "course" && openedCourseId === item.id}
            key={item.id}
            onClick={() => openCourse(item)}
            style={{ "--course-tone": item.tone } as React.CSSProperties}
            type="button"
          >
            <span aria-hidden="true" className="sheet-row-icon">
              <FolderSimple size={20} weight="fill" />
            </span>
            <span>
              {item.name}
              <small>{item.code}</small>
            </span>
          </button>
        ))}
      </div>
    </MobileSheet>
  );
}
