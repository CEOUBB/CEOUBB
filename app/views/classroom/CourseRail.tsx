"use client";

import type { FormEvent } from "react";
import type { LiveClassLink } from "../../../lib/live-class";
import type { Note } from "./classroom-utils";
import { LiveClassEditor } from "./LiveClassSection";

// Implements: REQ-LIVE-03
export function CourseRail({
  canTeach,
  readOnly,
  liveClass,
  liveClassStatus,
  liveClassInvalid,
  saveLiveClass,
  clearLiveClass,
}: {
  canTeach: boolean;
  readOnly: boolean;
  liveClass: LiveClassLink | null;
  liveClassStatus: Note;
  liveClassInvalid: boolean;
  saveLiveClass: (event: FormEvent<HTMLFormElement>) => void;
  clearLiveClass: () => void;
}) {
  return (
    <>
      {canTeach && !readOnly && (
        <LiveClassEditor
          invalid={liveClassInvalid}
          liveClass={liveClass}
          onClear={clearLiveClass}
          onSave={saveLiveClass}
          status={liveClassStatus}
        />
      )}
    </>
  );
}

export default CourseRail;
