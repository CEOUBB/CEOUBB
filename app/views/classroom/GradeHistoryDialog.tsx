"use client";

import { useEffect, useRef, useState } from "react";
import { ClockCounterClockwise, LockKey, X } from "@phosphor-icons/react";
import { formatGrade } from "../../../lib/grades";
import { afterExit } from "../../../lib/view-transition";
import {
  formatGradeHistoryDate,
  loadGradeHistoryPage,
  type GradeHistoryEntry,
  type GradeHistoryPage,
} from "../../../lib/grade-history";
import styles from "./grade-history.module.css";
import { GradeHistorySkeleton } from "../ViewSkeletons";

export type GradeHistorySelection = {
  studentId: string;
  studentName: string;
  studentEmail: string;
  gradeItemId: string;
  gradeItemName: string;
};

function changeOf(previous: number | null, next: number | null) {
  if (previous === null || next === null)
    return { action: next === null ? "Nota retirada" : "Nota registrada", difference: "" };
  const difference = Math.round((next - previous) * 10) / 10;
  const sign = difference > 0 ? "+" : difference < 0 ? "−" : "";
  return { action: "Nota rectificada", difference: `${sign}${formatGrade(Math.abs(difference))}` };
}

export function DiffTable({ items }: { items: GradeHistoryEntry[] }) {
  return (
    <div
      aria-label="Cambios de la nota"
      className={styles.changes}
      role="region"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- La tabla desplazable necesita foco para usar las flechas del teclado.
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Cambio</th>
            <th scope="col">Antes</th>
            <th scope="col">Después</th>
            <th scope="col">Diferencia</th>
            <th scope="col">Responsable</th>
          </tr>
        </thead>
        <tbody>
          {items.map((entry) => {
            const { action, difference } = changeOf(entry.previousValue, entry.newValue);
            return (
              <tr key={entry.id}>
                <td>
                  <strong>{action}</strong>
                  <time dateTime={entry.changedAt}>{formatGradeHistoryDate(entry.changedAt)}</time>
                </td>
                <td className="num">
                  {entry.previousValue === null ? "–" : formatGrade(entry.previousValue)}
                </td>
                <td className="num">
                  <b>{entry.newValue === null ? "–" : formatGrade(entry.newValue)}</b>
                </td>
                <td className="num">{difference || "–"}</td>
                <td>
                  <span>{entry.actorName || entry.actorEmail || entry.actorUid}</span>
                  {entry.actorName && <small>{entry.actorEmail || entry.actorUid}</small>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function GradeHistoryDialog({
  sectionId,
  selection,
  onClose,
}: {
  sectionId: string;
  selection: GradeHistorySelection;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const cursor = cursors.at(-1) ?? null;

  useEffect(() => {
    if (dialog.current && !dialog.current.open) {
      trigger.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.current.showModal();
    }
  }, []);

  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      className={`planner-dialog ${styles.dialog}`}
      aria-labelledby="grade-history-title"
      aria-describedby="grade-history-context"
      data-requirement="REQ-HISTORY-03 REQ-HISTORY-04"
      onClose={(event) => {
        trigger.current?.focus();
        afterExit(event.currentTarget, onClose);
      }}
    >
      <header className={styles.header}>
        <h2 id="grade-history-title">Historial de cambios</h2>
        <button type="button" aria-label="Cerrar historial" onClick={close}>
          <X aria-hidden="true" size={20} />
        </button>
      </header>
      <div className={styles.context} id="grade-history-context">
        <strong>{selection.gradeItemName}</strong>
        <span>{selection.studentName}</span>
        <small>{selection.studentEmail}</small>
      </div>
      <div className={styles.notice}>
        <LockKey aria-hidden="true" size={16} />
        <span>Registro de solo lectura · Hora de Chile (Santiago)</span>
      </div>
      <HistoryPage
        key={`${sectionId}:${selection.studentId}:${selection.gradeItemId}:${cursor}:${revision}`}
        sectionId={sectionId}
        selection={selection}
        cursor={cursor}
        pageNumber={cursors.length}
        onNext={(next) => setCursors((current) => [...current, next])}
        onPrevious={() => setCursors((current) => current.slice(0, -1))}
        onRefresh={() => {
          setCursors([null]);
          setRevision((value) => value + 1);
        }}
      />
    </dialog>
  );
}

function HistoryPage({
  sectionId,
  selection,
  cursor,
  pageNumber,
  onNext,
  onPrevious,
  onRefresh,
}: {
  sectionId: string;
  selection: GradeHistorySelection;
  cursor: string | null;
  pageNumber: number;
  onNext: (cursor: string) => void;
  onPrevious: () => void;
  onRefresh: () => void;
}) {
  const [page, setPage] = useState<GradeHistoryPage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { studentId, gradeItemId } = selection;

  useEffect(() => {
    const controller = new AbortController();
    loadGradeHistoryPage(sectionId, studentId, gradeItemId, cursor, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setPage(result);
      },
      (cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el historial.");
      }
    );
    return () => controller.abort();
  }, [sectionId, studentId, gradeItemId, cursor, attempt]);

  return (
    <>
      <div className={styles.body} aria-busy={!page && !error}>
        {!page && !error && <GradeHistorySkeleton />}
        {error && (
          <div className={styles.state}>
            <p role="alert">{error}</p>
            <button
              className="utility-button"
              type="button"
              onClick={() => {
                setPage(null);
                setError("");
                setAttempt((value) => value + 1);
              }}
            >
              Reintentar
            </button>
          </div>
        )}
        {(page?.items?.length ?? 0) === 0 && page !== null && (
          <div className={styles.state} role="status">
            <ClockCounterClockwise aria-hidden="true" size={32} />
            <strong>No hay cambios registrados</strong>
            <p>
              Los cambios guardados desde la activación del historial aparecerán aquí. Las
              modificaciones anteriores pueden no estar disponibles.
            </p>
          </div>
        )}
        {page && (page.items?.length ?? 0) > 0 && <DiffTable items={page.items} />}
      </div>
      <nav className={styles.footer} aria-label="Paginación del historial">
        <button
          className="utility-button"
          type="button"
          disabled={pageNumber <= 1}
          onClick={onPrevious}
        >
          Más recientes
        </button>
        <span className="num">Página {pageNumber}</span>
        <button
          className="utility-button"
          type="button"
          disabled={!page?.nextCursor}
          onClick={() => page?.nextCursor && onNext(page.nextCursor)}
        >
          Más antiguos
        </button>
        <button className={`utility-button ${styles.refresh}`} type="button" onClick={onRefresh}>
          Actualizar historial
        </button>
      </nav>
    </>
  );
}
