"use client";

import React, { ViewTransition } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { AnimatedUnderline } from "@/components/motion/animated-underline-link";
import { coursePattern, type Course } from "../../lib/courses";

export type CourseActivitySummary = {
  total: number;
  unseen: number;
};

export type CourseCardProps = {
  course: Course;
  summary?: CourseActivitySummary;
  onOpen: (course: Course) => void;
};

// Implements: REQ-MOTION-04
function CourseCardComponent({ course, summary, onOpen }: CourseCardProps) {
  const total = summary?.total ?? 0;
  const unseen = summary?.unseen ?? 0;

  return (
    <article
      className="course-card"
      style={{ "--course-tone": course.tone } as React.CSSProperties}
    >
      <div className="course-cover" data-pattern={coursePattern(course.code)}>
        <ViewTransition default="none" name={`course-${course.id}`} share="course-divider">
          <span className="course-code num">{course.code}</span>
        </ViewTransition>
        <span className="course-section num">Sección {course.section}</span>
      </div>
      <div className="course-body">
        <h3>{course.name}</h3>
        {total > 0 && (
          <div className="course-meta">
            <span
              className={unseen ? "num fresh" : "num"}
              title={unseen ? `${unseen} ${unseen === 1 ? "nueva" : "nuevas"}` : undefined}
            >
              {total} {total === 1 ? "publicación" : "publicaciones"}
            </span>
            {unseen > 0 && <span className="sr-only">{unseen} sin leer</span>}
          </div>
        )}
      </div>
      <button
        aria-label={`Entrar al aula de ${course.name}`}
        className="course-action"
        onClick={() => onOpen(course)}
        type="button"
      >
        <AnimatedUnderline>Entrar al aula</AnimatedUnderline>{" "}
        <ArrowRight aria-hidden="true" size={15} />
      </button>
    </article>
  );
}

// Implements: REQ-PERF-05
export const CourseCard = React.memo(CourseCardComponent);
