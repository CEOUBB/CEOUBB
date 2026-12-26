"use client";

// Implements: REQ-QUIZ-01, REQ-QUIZ-02
import {
  ArrowLeft,
  CheckCircle,
  ClockCountdown,
  Exam,
  SealCheck,
  XCircle,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Course } from "../../../lib/courses.ts";
import {
  loadOwnQuizResult,
  loadQuizQuestions,
  saveQuizAnswer,
  startQuizAttempt,
  submitQuizAttempt,
} from "../../../lib/firebase-classroom-client.ts";
import { formatGrade } from "../../../lib/grades.ts";
import type { QuizAttempt, QuizQuestion, QuizResult, QuizSummary } from "../../../lib/quizzes.ts";
import { formatDay } from "../../../lib/portal-utils.ts";
import type { Note } from "./classroom-utils.ts";
import { QuestionField } from "./QuizQuestionField.tsx";
import { QuizEmpty, QuizLoading } from "./QuizViews.tsx";
import {
  formatTimer,
  hasAnswer,
  remainingSeconds,
  type QuizAnswer,
  type SaveState,
} from "./quiz-shared.ts";

type OpenQuiz = QuizSummary & { questions: QuizQuestion[] };

export function StudentQuizzes({
  course,
  quizzes,
  loading,
  readOnly,
  note,
}: {
  course: Course;
  quizzes: QuizSummary[];
  loading: boolean;
  readOnly: boolean;
  note: (text: string, tone?: Note["tone"]) => void;
}) {
  const [initialLoading] = useState(loading);
  const [activeQuiz, setActiveQuiz] = useState<OpenQuiz | null>(null);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (quiz: QuizSummary) => {
    const reveal = async () =>
      setActiveQuiz({ ...quiz, questions: await loadQuizQuestions(course.id, quiz.id) });

    setOpening(quiz.id);
    setActiveQuiz(null);
    setAttempt(null);
    setResult(null);
    try {
      const existing = await loadOwnQuizResult(course.id, quiz.id);
      if (existing) {
        await reveal();
        setResult(existing);
        return;
      }
      if (readOnly) {
        note(
          "La sección está archivada y este cuestionario no tiene una entrega registrada.",
          "bad"
        );
        return;
      }
      const outcome = await startQuizAttempt(course.id, quiz.id);
      await reveal();
      if (outcome.status === "submitted") setResult(outcome.result);
      else setAttempt(outcome.attempt);
    } catch (cause) {
      note(cause instanceof Error ? cause.message : "No se pudo abrir el cuestionario.", "bad");
    } finally {
      setOpening(null);
    }
  };

  if (activeQuiz && result) {
    return (
      <QuizCorrectionView quiz={activeQuiz} result={result} onBack={() => setActiveQuiz(null)} />
    );
  }
  if (activeQuiz && attempt) {
    return (
      <QuizRunner
        attempt={attempt}
        courseId={course.id}
        key={`${activeQuiz.id}:${attempt.userId}:${attempt.startedAt}`}
        onBack={() => setActiveQuiz(null)}
        onResult={setResult}
        quiz={activeQuiz}
      />
    );
  }
  return (
    <section className="quiz-student-view">
      <header className="quiz-intro">
        <h2 className="sr-only">Cuestionarios</h2>
        {!readOnly && quizzes.length > 0 && (
          <p>
            El tiempo corre desde que abres el cuestionario. Tus respuestas se guardan
            automáticamente.
          </p>
        )}
      </header>
      {loading ? (
        <QuizLoading />
      ) : quizzes.length === 0 ? (
        <QuizEmpty />
      ) : (
        <div
          className={initialLoading ? "quiz-student-list resolve-children" : "quiz-student-list"}
        >
          {quizzes.map((quiz) => (
            <article className="quiz-student-card" key={quiz.id}>
              <div>
                <h3>{quiz.title}</h3>
                {quiz.description && <p>{quiz.description}</p>}
                <div className="quiz-card-facts">
                  <span>
                    <Exam size={16} aria-hidden="true" /> {quiz.questionCount}{" "}
                    {quiz.questionCount === 1 ? "pregunta" : "preguntas"}
                  </span>
                  <span>
                    <ClockCountdown size={16} aria-hidden="true" /> {quiz.durationMinutes}{" "}
                    {quiz.durationMinutes === 1 ? "minuto" : "minutos"}
                  </span>
                </div>
              </div>
              <button
                className="secondary-button"
                disabled={opening !== null}
                onClick={() => open(quiz)}
                type="button"
              >
                {opening === quiz.id ? "Abriendo…" : readOnly ? "Ver entrega" : "Rendir ahora"}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

const AUTO_SUBMIT_MAX_JITTER_MS = 3000;

function QuizRunner({
  courseId,
  quiz,
  attempt,
  onResult,
  onBack,
}: {
  courseId: string;
  quiz: OpenQuiz;
  attempt: QuizAttempt;
  onResult: (result: QuizResult) => void;
  onBack: () => void;
}) {
  const [answers, setAnswer] = useReducer(
    (current: Record<string, QuizAnswer>, update: { questionId: string; value: QuizAnswer }) => ({
      ...current,
      [update.questionId]: update.value,
    }),
    attempt.answers
  );
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [remaining, setRemaining] = useState(() => remainingSeconds(attempt.expiresAt));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendingValues = useRef(new Map<string, QuizAnswer>());
  const chains = useRef(new Map<string, Promise<void>>());
  const expiryTimer = useRef<number | null>(null);
  const submittingRef = useRef(false);
  const expiredSubmission = useRef(false);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimer.current !== null) {
      window.clearTimeout(expiryTimer.current);
      expiryTimer.current = null;
    }
  }, []);

  const persist = useCallback(
    (questionId: string, value: QuizAnswer) => {
      const previous = chains.current.get(questionId) ?? Promise.resolve();
      const next = previous
        .catch(() => undefined)
        .then(async () => {
          setSaveStates((current) => ({ ...current, [questionId]: "saving" }));
          await saveQuizAnswer(courseId, quiz.id, questionId, value);
          setSaveStates((current) => ({ ...current, [questionId]: "saved" }));
        })
        .catch(() => {
          setSaveStates((current) => ({ ...current, [questionId]: "error" }));
          throw new Error("No se pudo guardar una respuesta.");
        });
      chains.current.set(questionId, next);
      return next;
    },
    [courseId, quiz.id]
  );

  const queueSave = (questionId: string, value: QuizAnswer) => {
    setAnswer({ questionId, value });
    setSaveStates((current) => ({ ...current, [questionId]: "saving" }));
    pendingValues.current.set(questionId, value);
    const currentTimer = timers.current.get(questionId);
    if (currentTimer) clearTimeout(currentTimer);
    timers.current.set(
      questionId,
      setTimeout(() => {
        timers.current.delete(questionId);
        const pending = pendingValues.current.get(questionId);
        pendingValues.current.delete(questionId);
        if (pending !== undefined) void persist(questionId, pending).catch(() => undefined);
      }, 450)
    );
  };

  const flush = useCallback(async () => {
    const queued = [...pendingValues.current.entries()];
    for (const [questionId] of queued) {
      const timer = timers.current.get(questionId);
      if (timer) clearTimeout(timer);
      timers.current.delete(questionId);
      pendingValues.current.delete(questionId);
    }
    await Promise.allSettled(queued.map(([questionId, value]) => persist(questionId, value)));
    await Promise.allSettled([...chains.current.values()]);
  }, [persist]);

  const submit = useCallback(async () => {
    clearExpiryTimer();
    if (submittingRef.current) return;
    submittingRef.current = true;
    expiredSubmission.current = true;
    setSubmitting(true);
    setSubmitError("");
    await flush();
    try {
      onResult(await submitQuizAttempt(courseId, quiz.id));
    } catch (cause) {
      setSubmitError(
        cause instanceof Error ? cause.message : "No se pudo entregar el cuestionario."
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [clearExpiryTimer, courseId, flush, onResult, quiz.id]);

  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  useEffect(() => {
    const interval = window.setInterval(
      () => setRemaining(remainingSeconds(attempt.expiresAt)),
      1000
    );
    return () => window.clearInterval(interval);
  }, [attempt.expiresAt]);

  const expired = remaining <= 0;
  useEffect(() => {
    if (!expired || expiredSubmission.current) return;
    const delayMs = Math.floor(Math.random() * (AUTO_SUBMIT_MAX_JITTER_MS + 1));
    expiryTimer.current = window.setTimeout(() => {
      expiryTimer.current = null;
      if (expiredSubmission.current) return;
      expiredSubmission.current = true;
      void submitRef.current();
    }, delayMs);
    return () => {
      clearExpiryTimer();
    };
  }, [clearExpiryTimer, expired]);

  useEffect(
    () => () => {
      clearExpiryTimer();
      for (const timer of timers.current.values()) clearTimeout(timer);
    },
    [clearExpiryTimer]
  );

  let answered = 0;
  for (const question of quiz.questions) {
    if (hasAnswer(answers[question.id])) answered += 1;
  }
  const percentage = quiz.questions.length > 0 ? (100 * answered) / quiz.questions.length : 0;

  return (
    <section className="quiz-runner">
      <header className="quiz-runner-header">
        <button
          className="quiz-back-button"
          onClick={() => void flush().finally(onBack)}
          type="button"
        >
          <ArrowLeft size={18} aria-hidden="true" /> Salir
        </button>
        <div>
          <h2>{quiz.title}</h2>
        </div>
        <div
          className={remaining <= 60 ? "quiz-timer urgent" : "quiz-timer"}
          role="timer"
          aria-label="Tiempo restante"
        >
          <ClockCountdown size={20} weight="fill" aria-hidden="true" />
          <span>{formatTimer(remaining)}</span>
        </div>
      </header>
      <div
        className="quiz-runner-progress"
        role="progressbar"
        aria-valuenow={answered}
        aria-valuemin={0}
        aria-valuemax={quiz.questions.length}
        aria-label={`${answered} de ${quiz.questions.length} preguntas respondidas`}
      >
        <span style={{ transform: `scaleX(${percentage / 100})` }} />
      </div>
      <div className="quiz-question-list">
        {quiz.questions.map((question, index) => (
          <QuestionField
            answer={answers[question.id]}
            disabled={submitting || remaining === 0}
            index={index}
            key={question.id}
            onChange={(value) => queueSave(question.id, value)}
            question={question}
            saveState={saveStates[question.id] ?? "idle"}
          />
        ))}
      </div>
      <footer className="quiz-submit-bar">
        <div>
          <strong>
            {answered} de {quiz.questions.length} respondidas
          </strong>
          <span>Las preguntas sin respuesta obtienen 0 puntos.</span>
        </div>
        <button
          className="primary-button"
          disabled={submitting}
          onClick={() => void submit()}
          type="button"
        >
          <SealCheck size={18} weight="bold" aria-hidden="true" />
          {submitting ? "Corrigiendo…" : "Entregar y corregir"}
        </button>
      </footer>
      {submitError && (
        <p className="quiz-submit-error" role="alert">
          {submitError}
        </p>
      )}
    </section>
  );
}

function QuizCorrectionView({
  quiz,
  result,
  onBack,
}: {
  quiz: OpenQuiz;
  result: QuizResult;
  onBack: () => void;
}) {
  const byQuestion = new Map<string, QuizQuestion>();
  for (const question of quiz.questions) {
    byQuestion.set(question.id, question);
  }
  let correct = 0;
  for (const item of result.corrections) {
    if (item.correct) correct += 1;
  }
  return (
    <section className="quiz-results">
      <button className="quiz-back-button" onClick={onBack} type="button">
        <ArrowLeft size={18} aria-hidden="true" /> Volver a cuestionarios
      </button>
      <div className="quiz-result-hero">
        <div>
          <h2>{quiz.title}</h2>
          <p>
            Entregado el {formatDay(result.submittedAt)}, con {correct} de {quiz.questions.length}{" "}
            respuestas correctas
          </p>
        </div>
        <div className="quiz-grade-seal">
          <span>Nota oficial</span>
          <strong>{formatGrade(result.grade)}</strong>
          <small>
            {result.earnedPoints}/{result.totalPoints} pts
          </small>
        </div>
      </div>
      <div className="quiz-corrections">
        {result.corrections.map((correction, index) => {
          const question = byQuestion.get(correction.questionId);
          return (
            <article
              className={correction.correct ? "correct" : "incorrect"}
              key={correction.questionId}
            >
              <div className="quiz-correction-mark">
                {correction.correct ? (
                  <CheckCircle size={24} weight="fill" aria-label="Correcta" role="img" />
                ) : (
                  <XCircle size={24} weight="fill" aria-label="Incorrecta" role="img" />
                )}
              </div>
              <div>
                <span>Pregunta {index + 1}</span>
                <h3>{question?.title ?? "Pregunta"}</h3>
                <p>{question?.prompt}</p>
                <dl>
                  <div>
                    <dt>Respuesta correcta</dt>
                    <dd>{correction.correctAnswer}</dd>
                  </div>
                  {correction.feedback && (
                    <div>
                      <dt>Retroalimentación</dt>
                      <dd>{correction.feedback}</dd>
                    </div>
                  )}
                </dl>
              </div>
              <strong className="quiz-correction-points">
                {correction.earnedPoints}/{question?.points ?? 1}
              </strong>
            </article>
          );
        })}
      </div>
    </section>
  );
}
