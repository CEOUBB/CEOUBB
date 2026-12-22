"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { GradesSkeleton } from "../ViewSkeletons";
import {
  CaretRight,
  ChatCenteredText,
  Check,
  ClockCounterClockwise,
  FloppyDisk,
  GraduationCap,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import { Fold } from "../../../components/Fold";
import { Course } from "../../../lib/courses";
import { formatChileanInteger } from "../../../lib/format-numbers";
import {
  ClassroomState,
  ClassroomStudent,
  MAX_SUBMISSION_BYTES,
  saveGradeFeedback,
  saveSimulation,
  saveStudentScores,
} from "../../../lib/firebase-classroom-client";
import {
  DEFAULT_EXEMPTION_GRADE,
  GradeFeedback,
  GradeItem,
  GradeScores,
  MAX_GRADE_FEEDBACK_LENGTH,
  PASSING_GRADE,
  formatGrade,
  isValidGrade,
  parseChileanGradeInput,
  requiredGrade,
  submissionModeOf,
  summarize,
  teamForStudent,
} from "../../../lib/grades";
import { hapticTap, useIsMobileApp } from "../../../lib/mobile-bridge";
import { firebaseUidOf } from "../../../lib/section-roles";
import { formatBytes, formatDay, type User } from "../../../lib/portal-utils";
import { MobileSheet } from "../../mobile-sheet";
import { PaginationActions } from "./PaginationActions";
import { filterRoster, paginateList, type Note } from "./classroom-utils";
import { EmptyState } from "./EmptyState";
import { TeamSubmissionPicker } from "./TeamSubmissionPicker";
import { SubmissionSlot, useOwnSubmissions, useSubmissionUpload } from "./SubmissionSlot";
import type { GradeHistorySelection } from "./GradeHistoryDialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import { toast } from "../../../lib/toast";
import { afterExit } from "../../../lib/view-transition";

const GradebookSettingsEditor = dynamic(
  () => import("./GradebookSettingsEditor").then((module) => module.GradebookSettingsEditor),
  { ssr: false }
);
const FinalGradeRecordsPanel = dynamic(
  () => import("./FinalGradeRecordsPanel").then((module) => module.FinalGradeRecordsPanel),
  { ssr: false }
);

const GradeHistoryDialog = dynamic(
  () => import("./GradeHistoryDialog").then((module) => module.GradeHistoryDialog),
  { ssr: false }
);
const GradeHistoryLookup = dynamic(
  () => import("./GradeHistoryLookup").then((module) => module.GradeHistoryLookup),
  { ssr: false }
);

const FILTERABLE_ROSTER = 10;
const EMPTY_SCORES: GradeScores = {};
const EMPTY_FEEDBACK: GradeFeedback = {};

type FeedbackEditor = {
  student: ClassroomStudent;
  item: GradeItem;
  feedback: string;
};

export function GradesSection({
  course,
  classroom,
  user,
  canTeach,
  canReadHistory = false,
  readOnly,
  note,
  status,
  retry,
}: {
  course: Course;
  classroom: ClassroomState;
  user: User;
  canTeach: boolean;
  canReadHistory?: boolean;
  readOnly: boolean;
  note: (text: string, tone?: Note["tone"]) => void;
  status: Note;
  retry: () => void;
}) {
  const { gradebook, exemption, gradebookStatus } = classroom;
  const ready = gradebookStatus === "ready";
  const [initialLoading] = useState(gradebookStatus === "loading" && gradebook.length === 0);
  const contentClass = initialLoading ? "grades-content resolve" : "grades-content";
  const unavailable = !ready && (
    <div className="grades-load-status" role="status">
      <p>
        {gradebookStatus === "error"
          ? "No se pudo cargar la ponderación. Reintenta para consultar o editar las evaluaciones."
          : "Cargando la ponderación del ramo…"}
      </p>
      {gradebookStatus === "error" && (
        <button className="secondary-button" onClick={retry} type="button">
          Reintentar
        </button>
      )}
    </div>
  );
  if (gradebookStatus === "loading" && gradebook.length === 0) return <GradesSkeleton />;
  if (!ready && gradebook.length === 0) return unavailable;
  if (canTeach)
    return (
      <>
        {unavailable}
        <fieldset className={contentClass} disabled={!ready}>
          <TeacherGrades
            key={course.id}
            course={course}
            classroom={classroom}
            note={note}
            readOnly={readOnly || !ready}
            status={status}
          />
        </fieldset>
      </>
    );
  if (canReadHistory)
    return <GradeHistoryLookup key={course.id} sectionId={course.id} gradebook={gradebook} />;
  return (
    <>
      {unavailable}
      <fieldset className={contentClass} disabled={!ready}>
        <StudentGrades
          course={course}
          user={user}
          gradebook={gradebook}
          exemption={exemption}
          officialFeedback={classroom.officialFeedback}
          officialScores={classroom.officialScores}
          simulation={classroom.simulation}
          readOnly={readOnly || !ready}
          note={note}
          status={status}
        />
      </fieldset>
    </>
  );
}

function StudentGrades({
  course,
  user,
  gradebook,
  exemption,
  officialFeedback,
  officialScores,
  simulation,
  readOnly,
  note,
  status,
}: {
  course: Course;
  user: User;
  gradebook: GradeItem[];
  exemption: number | null;
  officialFeedback: GradeFeedback;
  officialScores: GradeScores;
  simulation: GradeScores;
  readOnly: boolean;
  note: (text: string, tone?: Note["tone"]) => void;
  status: Note;
}) {
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  const mobile = useIsMobileApp();
  const [detail, setDetail] = useState<GradeItem | null>(null);
  const submissions = useOwnSubmissions(course.id);
  const upload = useSubmissionUpload(course.id, note, !readOnly);
  /*
    El expediente de notas y los comprobantes viven en Firestore, indexados por
    el UID de Firebase; la sesión del portal identifica al estudiante con el
    identificador de Turso, que puede llegar con prefijo.
  */
  // Implements: REQ-TEAM-02
  const selfUid = firebaseUidOf(user.id);
  const [teamPicker, setTeamPicker] = useState<GradeItem | null>(null);

  /*
    Camino de la entrega según la modalidad de la evaluación. La individual no
    cambia. La de equipos publicados resuelve el grupo sin preguntar nada. La de
    equipos libres se detiene a que el estudiante declare con quién trabajó,
    porque después esa lista determina quién recibe la nota.
  */
  // Implements: REQ-TEAM-02
  const startSubmission = (item: GradeItem) => {
    const mode = submissionModeOf(item);
    if (mode === "individual") return upload.pick(item.id);
    if (mode === "team_fixed") {
      const team = teamForStudent(item, selfUid);
      if (!team) {
        return note(
          `Todavía no tienes equipo asignado en «${item.name}». Pídeselo al equipo docente.`,
          "bad"
        );
      }
      return upload.pick(item.id, { teamId: team.id, memberIds: team.memberIds });
    }
    setDetail(null);
    setTeamPicker(item);
  };
  const draft =
    typed ??
    Object.fromEntries(Object.entries(simulation).map(([id, score]) => [id, String(score)]));
  const setDraft = (update: (current: Record<string, string>) => Record<string, string>) =>
    setTyped(update(draft));

  const scores: GradeScores = {};
  let simulating = false;
  for (const item of gradebook) {
    const rawSim = draft[item.id];
    const simulated = parseChileanGradeInput(rawSim);
    if (isValidGrade(officialScores[item.id])) scores[item.id] = officialScores[item.id];
    else if (simulated !== null && isValidGrade(simulated)) {
      scores[item.id] = simulated;
      simulating = true;
    }
  }

  const summary = summarize(gradebook, scores);
  const official = simulating ? summarize(gradebook, officialScores) : summary;
  const passing = requiredGrade(gradebook, scores, PASSING_GRADE);
  const exemptionTarget = exemption ?? DEFAULT_EXEMPTION_GRADE;
  const exempt = requiredGrade(gradebook, scores, exemptionTarget);

  const persist = async () => {
    if (readOnly) return;
    const next: GradeScores = {};
    for (const [id, value] of Object.entries(draft)) {
      const score = parseChileanGradeInput(value);
      if (score !== null && isValidGrade(score)) next[id] = score;
    }
    await saveSimulation(course.id, next).catch((cause) =>
      note(cause instanceof Error ? cause.message : "No se pudo guardar la simulación.", "bad")
    );
  };

  if (gradebook.length === 0) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="El docente aún no publica la ponderación"
        description="Cuando cargue las evaluaciones y sus porcentajes podrás ver tu promedio y simular la nota que necesitas."
      />
    );
  }

  const simulationField = (item: GradeItem) => (
    <input
      aria-label={`Nota simulada de ${item.name}`}
      disabled={readOnly}
      inputMode="decimal"
      onBlur={persist}
      onChange={(event) => setDraft((current) => ({ ...current, [item.id]: event.target.value }))}
      placeholder="Ej. 5,5"
      title="Escribe una nota para simular tu promedio"
      type="text"
      value={draft[item.id] ?? ""}
    />
  );

  /*
    Cuatro columnas no entran en un teléfono sin encoger la nota a un tamaño
    ilegible: en móvil la tabla se convierte en una lista y el desglose de cada
    evaluación —ponderación, nota oficial y simulación— sube en una hoja.
  */
  // Implements: REQ-CAP-05
  if (mobile) {
    return (
      <section className="grades-view">
        <div className="sheet-list">
          {gradebook.map((item) => (
            <button
              className="sheet-row"
              key={item.id}
              onClick={() => {
                hapticTap();
                setDetail(item);
              }}
              type="button"
            >
              {/* Implements: REQ-DELIB-02 */}
              <span>
                {item.name}
                <small className="num">
                  {item.weight}%{item.date && " · " + formatDay(item.date)}
                  {submissions.has(item.id) ? " · entregado" : ""}
                  {officialFeedback[item.id] ? " · con retroalimentación" : ""}
                </small>
              </span>
              <span className="grade-mobile-score num">
                {isValidGrade(scores[item.id]) ? formatGrade(scores[item.id]) : "Sin nota"}
                {!isValidGrade(officialScores[item.id]) && isValidGrade(scores[item.id]) && (
                  <small>Simulada</small>
                )}
              </span>
              <CaretRight aria-hidden="true" size={16} />
            </button>
          ))}
        </div>
        <StudentGradesSummary
          official={official}
          simulating={simulating}
          exemptionTarget={exemptionTarget}
          exempt={exempt}
          passing={passing}
          status={status}
          summary={summary}
        />
        {detail && (
          <MobileSheet
            onOpenChange={(open) => !open && setDetail(null)}
            open
            title={detail.name}
            description={detail.date ? formatDay(detail.date) : undefined}
          >
            <dl className="sheet-facts">
              <div>
                <dt>Ponderación</dt>
                <dd className="num">{detail.weight}%</dd>
              </div>
              <div>
                <dt>Nota oficial</dt>
                <dd className="num">
                  {isValidGrade(officialScores[detail.id])
                    ? formatGrade(officialScores[detail.id])
                    : "Sin nota"}
                </dd>
              </div>
            </dl>
            <GradeFeedbackNote feedback={officialFeedback[detail.id]} />
            {!isValidGrade(officialScores[detail.id]) && (
              <label className="sheet-field">Simulación{simulationField(detail)}</label>
            )}
            {/* Implements: REQ-EVAL-01 */}
            <div className="sheet-field">
              Entrega
              <SubmissionSlot
                item={detail}
                onPick={startSubmission}
                percent={
                  upload.state?.evalId === detail.id && upload.state.status === "uploading"
                    ? upload.state.percent
                    : null
                }
                readOnly={readOnly}
                receipt={submissions.get(detail.id)}
              />
            </div>
          </MobileSheet>
        )}
        {/* Implements: REQ-TEAM-02 */}
        {teamPicker && (
          <TeamSubmissionPicker
            initialMemberIds={submissions.get(teamPicker.id)?.memberIds ?? []}
            item={teamPicker}
            onCancel={() => setTeamPicker(null)}
            onConfirm={(memberIds) => {
              const item = teamPicker;
              upload.pick(item.id, { teamId: crypto.randomUUID(), memberIds });
              setTimeout(() => setTeamPicker(null), 0);
            }}
            sectionId={course.id}
            selfUid={selfUid}
          />
        )}
        {upload.field}
      </section>
    );
  }

  return (
    <section className="grades-view">
      <div className="grades-table">
        <div className="grades-head">
          <span>Evaluación</span>
          <span>Peso</span>
          <span>Nota oficial</span>
          <span>Simulación</span>
          <span>Entrega</span>
        </div>
        {gradebook.map((item) => (
          <div className="grades-row" key={item.id}>
            <span>
              <b>{item.name}</b>
              {item.date && <small>{formatDay(item.date)}</small>}
            </span>
            <span className="grades-weight num">{item.weight}%</span>
            <span
              className="grades-official num"
              data-graded={isValidGrade(officialScores[item.id])}
            >
              {isValidGrade(officialScores[item.id])
                ? formatGrade(officialScores[item.id])
                : "Sin nota"}
            </span>
            <span>
              {isValidGrade(officialScores[item.id]) ? (
                <span className="sr-only">No aplica</span>
              ) : (
                simulationField(item)
              )}
            </span>
            {/* Implements: REQ-EVAL-01 */}
            <span className="grades-submission">
              <SubmissionSlot
                item={item}
                onPick={startSubmission}
                percent={
                  upload.state?.evalId === item.id && upload.state.status === "uploading"
                    ? upload.state.percent
                    : null
                }
                readOnly={readOnly}
                receipt={submissions.get(item.id)}
              />
            </span>
            <GradeFeedbackNote feedback={officialFeedback[item.id]} />
          </div>
        ))}
      </div>
      <StudentGradesSummary
        official={official}
        simulating={simulating}
        exemptionTarget={exemptionTarget}
        exempt={exempt}
        passing={passing}
        status={status}
        summary={summary}
        withSubmissionNote
      />
      {/* Implements: REQ-TEAM-02 */}
      {teamPicker && (
        <TeamSubmissionPicker
          initialMemberIds={submissions.get(teamPicker.id)?.memberIds ?? []}
          item={teamPicker}
          onCancel={() => setTeamPicker(null)}
          onConfirm={(memberIds) => {
            const item = teamPicker;
            upload.pick(item.id, { teamId: crypto.randomUUID(), memberIds });
            setTimeout(() => setTeamPicker(null), 0);
          }}
          sectionId={course.id}
          selfUid={selfUid}
        />
      )}
      {upload.field}
    </section>
  );
}

/*
  Promedio, metas y avisos del estudiante. La tabla de escritorio y la lista de
  teléfono muestran exactamente el mismo resumen; tenerlo dos veces escrito hacía
  que cada ajuste de redacción se aplicara en un lado y se olvidara en el otro.
  El teléfono omite la nota sobre el peso de las entregas porque allí la columna
  de entrega no está a la vista.
*/
function StudentGradesSummary({
  official,
  simulating,
  summary,
  passing,
  exempt,
  exemptionTarget,
  status,
  withSubmissionNote = false,
}: {
  official: ReturnType<typeof summarize>;
  simulating: boolean;
  summary: ReturnType<typeof summarize>;
  passing: ReturnType<typeof requiredGrade>;
  exempt: ReturnType<typeof requiredGrade>;
  exemptionTarget: number;
  status: Note;
  withSubmissionNote?: boolean;
}) {
  return (
    <aside className="grades-summary">
      <div className="grades-average">
        <div>
          <h3>{official.complete ? "Nota final" : "Promedio de lo evaluado"}</h3>
          <p className="num">{official.gradedWeight}% del ramo evaluado</p>
        </div>
        <strong className="num">
          {official.average === null ? "Sin nota" : formatGrade(official.average)}
        </strong>
      </div>
      {official.totalWeight > 0 && (
        <progress
          aria-label="Ponderación con nota oficial"
          max={official.totalWeight}
          value={official.gradedWeight}
        />
      )}
      {simulating && (
        <div className="grades-simulation" role="status">
          <div>
            <h3>Promedio simulado</h3>
            <p>Solo tú lo ves.</p>
          </div>
          <strong className="num">
            {summary.average === null ? "Sin nota" : formatGrade(summary.average)}
          </strong>
        </div>
      )}
      <dl className="grades-targets num">
        <TargetLine label={`Para aprobar con ${formatGrade(PASSING_GRADE)}`} target={passing} />
        <TargetLine label={`Para eximirte con ${formatGrade(exemptionTarget)}`} target={exempt} />
      </dl>
      {withSubmissionNote && (
        <p className="grades-note">
          Cada entrega admite hasta {formatBytes(MAX_SUBMISSION_BYTES)} y solo la ve el equipo
          docente.
        </p>
      )}
      {status.text && (
        <p className={`tool-status ${status.tone}`} role="status">
          {status.text}
        </p>
      )}
    </aside>
  );
}

function TargetLine({
  label,
  target,
}: {
  label: string;
  target: ReturnType<typeof requiredGrade>;
}) {
  const isSecured = target.state === "secured";
  const copy =
    target.state === "closed"
      ? "Ya no quedan evaluaciones pendientes."
      : isSecured
        ? "Objetivo alcanzado con los valores de esta simulación."
        : target.state === "impossible"
          ? `Ya no es alcanzable: necesitarías ${formatGrade(target.grade)}.`
          : `Necesitas ${formatGrade(target.grade)} en lo que queda.`;
  return (
    <div className={`grades-target ${target.state}`}>
      <dt>{label}</dt>
      <dd>
        {isSecured && <Check aria-hidden="true" size={16} />} {copy}
      </dd>
    </div>
  );
}

function GradeFeedbackNote({ feedback }: { feedback: string | undefined }) {
  if (!feedback) return null;
  return (
    <div className="grade-feedback-note">
      <ChatCenteredText aria-hidden="true" size={20} weight="duotone" />
      <div>
        <strong>Retroalimentación del docente</strong>
        <p>{feedback}</p>
      </div>
    </div>
  );
}

function TeacherGradesSearchToolbar({
  query,
  onQueryChange,
  pageSize,
  onPageSizeChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
}) {
  return (
    <search className="classroom-list-toolbar">
      <div className="classroom-search-box">
        <MagnifyingGlass aria-hidden="true" size={16} />
        <input
          aria-label="Buscar estudiante por nombre o correo"
          id="teacher-grades-search"
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar por nombre o correo…"
          type="search"
          value={query}
        />
        {query && (
          <button
            aria-label="Limpiar búsqueda"
            className="search-clear-btn"
            onClick={() => onQueryChange("")}
            type="button"
          >
            <X aria-hidden="true" size={14} />
          </button>
        )}
      </div>
      <div className="classroom-page-size">
        <label htmlFor="teacher-grades-page-size">Mostrar:</label>
        <select
          id="teacher-grades-page-size"
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          value={pageSize}
        >
          <option value={25}>25 por página</option>
          <option value={50}>50 por página</option>
          <option value={100}>100 por página</option>
        </select>
      </div>
    </search>
  );
}

function TeacherGradesMatrix({
  gradebook,
  students,
  filteredStudents,
  paginatedItems,
  deferredQuery,
  classFeedback,
  classScores,
  readOnly,
  onEditFeedback,
  onViewHistory,
  onSetScore,
}: {
  gradebook: GradeItem[];
  students: ClassroomStudent[];
  filteredStudents: ClassroomStudent[];
  paginatedItems: ClassroomStudent[];
  deferredQuery: string;
  classFeedback: Record<string, Record<string, string>>;
  classScores: Record<string, GradeScores>;
  readOnly: boolean;
  onEditFeedback: (student: ClassroomStudent, item: GradeItem, feedback: string) => void;
  onViewHistory: (student: ClassroomStudent, item: GradeItem) => void;
  onSetScore: (
    userId: string,
    itemId: string,
    value: string,
    currentScores: GradeScores
  ) => Promise<boolean>;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: paginatedItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 52,
    overscan: 5,
  });

  return (
    <div
      className="grades-matrix"
      id="teacher-grades-matrix"
      role="region"
      aria-label="Libro de notas"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- La matriz desplazable necesita foco para usar las flechas del teclado.
      tabIndex={0}
    >
      <div className="grades-matrix-head">
        <span>Estudiante</span>
        {gradebook.map((item) => (
          <span className="grade-column" key={item.id}>
            {item.name}
          </span>
        ))}
        <span>Promedio</span>
      </div>
      {students.length === 0 && (
        <p className="empty-row">
          Los estudiantes aparecerán cuando entren al aula con su cuenta institucional.
        </p>
      )}
      {students.length > 0 && filteredStudents.length === 0 && (
        <p className="empty-row" role="status">
          No se encontraron estudiantes que coincidan con “{deferredQuery}”.
        </p>
      )}
      {paginatedItems.length > 0 && (
        <div
          ref={parentRef}
          style={{
            maxHeight: "680px",
            overflowY: "auto",
            position: "relative",
          }}
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const student = paginatedItems[virtualRow.index];
              if (!student) return null;
              return (
                <div
                  key={student.userId}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  <TeacherStudentRow
                    gradebook={gradebook}
                    feedback={classFeedback[student.userId] ?? EMPTY_FEEDBACK}
                    key={student.userId}
                    onEditFeedback={onEditFeedback}
                    onViewHistory={onViewHistory}
                    onSetScore={onSetScore}
                    scores={classScores[student.userId] ?? EMPTY_SCORES}
                    student={student}
                    readOnly={readOnly}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Implements: REQ-PAG-01, REQ-PAG-02, REQ-PAG-03
// Implements: REQ-TOAST-01, REQ-TOAST-02, REQ-VIRT-01, REQ-VIRT-02
function TeacherGrades({
  course,
  classroom,
  note,
  readOnly,
  status,
}: {
  course: Course;
  classroom: ClassroomState;
  note: (text: string, tone?: Note["tone"]) => void;
  readOnly: boolean;
  status: Note;
}) {
  const { gradebook, exemption, students, classScores, classFeedback } = classroom;
  const [feedbackEditor, setFeedbackEditor] = useState<FeedbackEditor | null>(null);
  const [history, setHistory] = useState<GradeHistorySelection | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const filteredStudents = useMemo(
    () => filterRoster(students, deferredQuery),
    [students, deferredQuery]
  );

  const paginated = useMemo(
    () => paginateList(filteredStudents, currentPage, pageSize),
    [filteredStudents, currentPage, pageSize]
  );

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const handleSetScore = useCallback(
    async (
      userId: string,
      itemId: string,
      value: string,
      currentScores: GradeScores
    ): Promise<boolean> => {
      if (readOnly) {
        note("Este ramo está archivado y no admite cambios.", "bad");
        return false;
      }
      const trimmed = typeof value === "string" ? value.trim() : "";
      const score = parseChileanGradeInput(value);
      const next = { ...currentScores };
      if (score !== null && isValidGrade(score)) {
        next[itemId] = score;
      } else if (trimmed === "") {
        delete next[itemId];
      } else {
        note("La nota debe estar entre 1,0 y 7,0.", "bad");
        return false;
      }
      try {
        await toast.promise(saveStudentScores(course.id, userId, next), {
          loading: "Guardando nota...",
          success: "Nota guardada correctamente",
          error: (cause) =>
            cause instanceof Error ? cause.message : "No fue posible guardar la nota.",
        });
        return true;
      } catch (cause) {
        note(cause instanceof Error ? cause.message : "No fue posible guardar la nota.", "bad");
        return false;
      }
    },
    [course.id, note, readOnly]
  );

  const openFeedback = useCallback(
    (student: ClassroomStudent, item: GradeItem, feedback: string) => {
      setFeedbackError("");
      setFeedbackEditor({ student, item, feedback });
    },
    []
  );

  const openHistory = useCallback((student: ClassroomStudent, item: GradeItem) => {
    setHistory({
      studentId: student.userId,
      studentName: student.name,
      studentEmail: student.email,
      gradeItemId: item.id,
      gradeItemName: item.name,
    });
  }, []);

  const persistFeedback = async (value: string): Promise<boolean> => {
    if (!feedbackEditor) return false;
    setFeedbackBusy(true);
    setFeedbackError("");
    try {
      await toast.promise(
        saveGradeFeedback(course.id, feedbackEditor.student.userId, feedbackEditor.item.id, value),
        {
          loading: "Guardando retroalimentación...",
          success: value.trim()
            ? `Retroalimentación de ${feedbackEditor.item.name} guardada.`
            : `Retroalimentación de ${feedbackEditor.item.name} retirada.`,
          error: (cause) =>
            cause instanceof Error ? cause.message : "No fue posible guardar la retroalimentación.",
        }
      );
      return true;
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "No fue posible guardar la retroalimentación.";
      setFeedbackError(message);
      note(message, "bad");
      return false;
    } finally {
      setFeedbackBusy(false);
    }
  };

  return (
    <section className="grades-teacher">
      <h2 className="sr-only">Notas oficiales</h2>
      {gradebook.length === 0 && (
        <EmptyState
          icon={GraduationCap}
          title="Define primero las evaluaciones"
          description="Cada evaluación que guardes abajo será una columna de notas."
        />
      )}
      {gradebook.length > 0 && (
        <>
          {students.length > FILTERABLE_ROSTER && (
            <TeacherGradesSearchToolbar
              onPageSizeChange={handlePageSizeChange}
              onQueryChange={handleQueryChange}
              pageSize={pageSize}
              query={query}
            />
          )}

          <TeacherGradesMatrix
            classFeedback={classFeedback}
            classScores={classScores}
            deferredQuery={deferredQuery}
            filteredStudents={filteredStudents}
            gradebook={gradebook}
            onEditFeedback={openFeedback}
            onSetScore={handleSetScore}
            onViewHistory={openHistory}
            paginatedItems={paginated.items}
            readOnly={readOnly}
            students={students}
          />
          {(paginated.totalPages > 1 || (deferredQuery && filteredStudents.length > 0)) && (
            <nav aria-label="Paginación de libro de notas" className="classroom-pagination">
              <span className="pagination-summary num">
                Mostrando {paginated.startIndex}–{paginated.endIndex} de {paginated.totalItems}{" "}
                estudiantes
                {deferredQuery ? ` (${students.length} en total)` : ""}
              </span>
              <PaginationActions
                page={paginated.page}
                totalPages={paginated.totalPages}
                onPageChange={setCurrentPage}
              />
            </nav>
          )}
        </>
      )}
      <Fold
        hint={
          gradebook.length > 0
            ? `${gradebook.length} ${gradebook.length === 1 ? "evaluación" : "evaluaciones"}`
            : undefined
        }
        open={gradebook.length === 0}
        title="Ponderación del ramo"
      >
        <GradebookSettingsEditor
          disabled={readOnly || classroom.gradebookStatus !== "ready"}
          courseId={course.id}
          exemption={exemption}
          gradebook={gradebook}
          students={students}
        />
      </Fold>
      {gradebook.length > 0 && (
        <FinalGradeRecordsPanel
          classScores={classScores}
          course={course}
          gradebook={gradebook}
          note={note}
          readOnly={readOnly}
        />
      )}
      {feedbackEditor && (
        <FeedbackDialog
          busy={feedbackBusy}
          editor={feedbackEditor}
          error={feedbackError}
          onClose={() => !feedbackBusy && setFeedbackEditor(null)}
          onSave={persistFeedback}
        />
      )}
      {history && (
        <GradeHistoryDialog
          key={`${course.id}:${history.studentId}:${history.gradeItemId}`}
          sectionId={course.id}
          selection={history}
          onClose={() => setHistory(null)}
        />
      )}
      {status.text && (
        <p className={`tool-status ${status.tone}`} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}

// Implements: REQ-PERF-08
const TeacherStudentRow = React.memo(function TeacherStudentRow({
  student,
  gradebook,
  feedback,
  onEditFeedback,
  onViewHistory,
  scores,
  onSetScore,
  readOnly,
}: {
  student: ClassroomStudent;
  gradebook: GradeItem[];
  feedback: GradeFeedback;
  scores: GradeScores;
  onEditFeedback: (student: ClassroomStudent, item: GradeItem, feedback: string) => void;
  onViewHistory: (student: ClassroomStudent, item: GradeItem) => void;
  onSetScore: (
    userId: string,
    itemId: string,
    value: string,
    currentScores: GradeScores
  ) => Promise<boolean> | boolean | void;
  readOnly: boolean;
}) {
  const summary = summarize(gradebook, scores);
  const [cellStatus, setCellStatus] = useState<
    Record<string, "idle" | "saving" | "saved" | "error">
  >({});
  const timerRefs = useRef<Record<string, NodeJS.Timeout | number>>({});

  useEffect(() => {
    const timers = timerRefs.current;
    return () => {
      for (const id of Object.keys(timers)) {
        if (timers[id]) clearTimeout(timers[id]);
      }
    };
  }, []);

  const handleCellBlur = async (itemId: string, rawValue: string) => {
    const currentScore = scores[itemId];
    const initialFormatted = isValidGrade(currentScore) ? formatGrade(currentScore) : "";
    const initialRaw = isValidGrade(currentScore) ? String(currentScore) : "";
    const trimmed = rawValue.trim();

    if (!isValidGrade(currentScore) && trimmed === "") return;
    if (trimmed === initialFormatted || trimmed === initialRaw) return;

    const parsed = parseChileanGradeInput(rawValue);
    if (isValidGrade(currentScore) && parsed === currentScore) return;

    if (timerRefs.current[itemId]) {
      clearTimeout(timerRefs.current[itemId]);
    }
    setCellStatus((prev) => ({ ...prev, [itemId]: "saving" }));

    try {
      const result = await onSetScore(student.userId, itemId, rawValue, scores);
      if (result === false) {
        setCellStatus((prev) => ({ ...prev, [itemId]: "error" }));
        return;
      }
      setCellStatus((prev) => ({ ...prev, [itemId]: "saved" }));
      timerRefs.current[itemId] = setTimeout(() => {
        setCellStatus((prev) => ({ ...prev, [itemId]: "idle" }));
      }, 1500);
    } catch {
      setCellStatus((prev) => ({ ...prev, [itemId]: "error" }));
    }
  };

  return (
    <div className="grades-matrix-row">
      <span>
        <b>{student.name}</b>
        <small>{student.email}</small>
      </span>
      {gradebook.map((item) => {
        const status = cellStatus[item.id] ?? "idle";
        return (
          <span className="grade-cell" data-cell-status={status} key={item.id}>
            <input
              aria-label={`${item.name} de ${student.name}`}
              aria-invalid={status === "error"}
              aria-describedby={`grade-status-${student.userId}-${item.id}`}
              data-status={status}
              defaultValue={isValidGrade(scores[item.id]) ? formatGrade(scores[item.id]) : ""}
              disabled={readOnly || status === "saving"}
              inputMode="decimal"
              key={`${item.id}-${scores[item.id] ?? ""}`}
              onBlur={(event) => handleCellBlur(item.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
              placeholder="–"
              type="text"
            />
            <button
              aria-label={`${feedback[item.id] ? "Editar" : "Agregar"} retroalimentación de ${item.name} para ${student.name}`}
              className={`grade-feedback-action${feedback[item.id] ? " has-feedback" : ""}`}
              disabled={!isValidGrade(scores[item.id])}
              onClick={() => onEditFeedback(student, item, feedback[item.id] ?? "")}
              title={
                isValidGrade(scores[item.id])
                  ? feedback[item.id]
                    ? "Editar retroalimentación"
                    : "Agregar retroalimentación"
                  : "Guarda primero una nota oficial"
              }
              type="button"
            >
              <ChatCenteredText
                aria-hidden="true"
                size={16}
                weight={feedback[item.id] ? "fill" : "regular"}
              />
            </button>
            <button
              className="grade-history-action"
              title="Ver historial"
              type="button"
              aria-label={`Ver historial de ${item.name} para ${student.name}`}
              onClick={() => onViewHistory(student, item)}
            >
              <ClockCounterClockwise aria-hidden="true" size={16} />
            </button>
            <span
              className="grade-save-status"
              id={`grade-status-${student.userId}-${item.id}`}
              role="status"
            >
              {status === "saving"
                ? "Guardando…"
                : status === "saved"
                  ? "Guardada"
                  : status === "error"
                    ? "No guardada. Revisa e intenta otra vez."
                    : ""}
            </span>
          </span>
        );
      })}
      <span className="grades-official num">
        {summary.average === null ? "–" : formatGrade(summary.average)}
      </span>
    </div>
  );
});

function FeedbackDialog({
  editor,
  busy,
  error,
  onClose,
  onSave,
}: {
  editor: FeedbackEditor;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (value: string) => Promise<boolean | void>;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [value, setValue] = useState(editor.feedback);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
      textareaRef.current?.focus();
    }
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || saved) return;
    const ok = await onSave(value);
    if (ok !== false) {
      setSaved(true);
      window.setTimeout(() => {
        dialogRef.current?.close();
      }, 3500);
    }
  };

  return (
    <dialog
      aria-labelledby="grade-feedback-dialog-title"
      className="planner-dialog grade-feedback-dialog"
      data-requirement="Implements: REQ-FEEDBACK-03 REQ-FEEDBACK-04"
      onCancel={(event) => {
        if (busy || saved) event.preventDefault();
      }}
      onClose={(event) => afterExit(event.currentTarget, onClose)}
      ref={dialogRef}
    >
      <form onSubmit={handleSubmit}>
        <header>
          <h2 id="grade-feedback-dialog-title">Retroalimentación de {editor.item.name}</h2>
          <button
            aria-label="Cerrar retroalimentación"
            disabled={busy || saved}
            onClick={() => dialogRef.current?.close()}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <p className="grade-feedback-context">
          <strong>{editor.student.name}</strong>
          <span>{editor.student.email}</span>
        </p>
        <label htmlFor="grade-feedback-text">
          Comentario privado para el estudiante
          <textarea
            aria-describedby={
              error ? "grade-feedback-help grade-feedback-error" : "grade-feedback-help"
            }
            aria-invalid={Boolean(error)}
            disabled={saved}
            id="grade-feedback-text"
            maxLength={MAX_GRADE_FEEDBACK_LENGTH}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Explica qué estuvo bien, qué debe revisar y cómo puede mejorar."
            ref={textareaRef}
            rows={7}
            value={value}
          />
        </label>
        <div className="grade-feedback-meta" id="grade-feedback-help">
          <span>Déjalo vacío para retirar la retroalimentación.</span>
          <span className="num">
            {formatChileanInteger(value.length)} / {formatChileanInteger(MAX_GRADE_FEEDBACK_LENGTH)}
          </span>
        </div>
        {error && (
          <p className="planner-dialog-error" id="grade-feedback-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button
            className="planner-dialog-cancel"
            disabled={busy || saved}
            onClick={() => dialogRef.current?.close()}
            type="button"
          >
            Cancelar
          </button>
          <button
            className={`planner-dialog-save swap-button ${saved ? "copied" : ""}`}
            aria-label={
              saved
                ? "Retroalimentación guardada"
                : busy
                  ? "Guardando…"
                  : "Guardar retroalimentación"
            }
            data-copied={saved ? "true" : undefined}
            disabled={busy || saved}
            type="submit"
          >
            <span className="swap-wrapper" aria-hidden="true">
              <span className="swap-content state-default">
                <FloppyDisk aria-hidden="true" size={16} />
                {busy ? "Guardando…" : "Guardar retroalimentación"}
              </span>
              <span className="swap-content state-copied">
                <Check aria-hidden="true" size={16} weight="bold" />
                Retroalimentación guardada
              </span>
            </span>
          </button>
        </footer>
      </form>
    </dialog>
  );
}
