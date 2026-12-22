"use client";

import React, { ViewTransition } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { AnimatedUnderline } from "@/components/motion/animated-underline-link";
import { courseCover, type Course } from "../../lib/courses";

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
  const unseen = summary?.unseen ?? 0;

  return (
    <article
      className="course-card"
      style={{ "--course-tone": course.tone, ...courseCover(course.code) } as React.CSSProperties}
    >
      <ViewTransition default="none" name={`course-${course.id}`} share="course-divider">
        <div aria-hidden="true" className="course-print" />
      </ViewTransition>
      <div className="course-body">
        <h3>{course.name}</h3>
        <p>
          {course.code}, sección {course.section}
        </p>
        {unseen > 0 && (
          <p className="course-fresh">
            {unseen} {unseen === 1 ? "publicación nueva" : "publicaciones nuevas"}
          </p>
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
