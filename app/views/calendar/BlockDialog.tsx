"use client";

import { useEffect, useRef, useState } from "react";
import { TrashSimple, X } from "@phosphor-icons/react";
import { Course } from "../../../lib/courses";
import { deletePersonalEvent, savePersonalEvent } from "../../../lib/firebase-classroom-client";
import {
  PERSONAL_TONE,
  durationLabel,
  isIsoDate,
  shiftDate,
  validateBlock,
} from "../../../lib/planner";
import type { PersonalEventKind } from "../../../lib/planner";
import { KIND_LABEL, PERSONAL_KINDS } from "./calendar-constants";
import type { BlockDraft } from "./calendar-constants";
import { afterExit } from "../../../lib/view-transition";
import { ToneMark } from "./CalendarParts";

export function BlockDialog({
  draft,
  courses,
  onClose,
  onFail,
}: {
  draft: BlockDraft;
  courses: Course[];
  onClose: () => void;
  onFail: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(draft);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const duration = durationLabel(values.startTime, values.endTime);
  const tone = courses.find((course) => course.id === values.courseId)?.tone ?? PERSONAL_TONE;

  useEffect(() => {
    // `showModal()` sobre un diálogo ya modal lanza `InvalidStateError`, y en
    // desarrollo React monta cada efecto dos veces.
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    titleRef.current?.focus();
  }, []);

  const close = () => dialogRef.current?.close();

  const set = <Key extends keyof BlockDraft>(key: Key, value: BlockDraft[Key]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const invalid = validateBlock(values);
    if (invalid) return setProblem(invalid);
    setBusy(true);
    try {
      await savePersonalEvent({ ...values, courseId: values.courseId || null });
      close();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "No se pudo guardar el bloque.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!values.id) return;
    setBusy(true);
    try {
      await deletePersonalEvent(values.id);
      close();
    } catch {
      setConfirmingDelete(false);
      onFail("No se pudo eliminar el bloque.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      aria-labelledby="planner-dialog-title"
      className="planner-dialog"
      onClose={(event) => afterExit(event.currentTarget, onClose)}
      ref={dialogRef}
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="planner-dialog-title">{values.id ? "Editar bloque" : "Nuevo bloque"}</h2>
          <button aria-label="Cerrar" onClick={close} type="button">
            <X aria-hidden="true" size={16} weight="bold" />
          </button>
        </header>
        <label className="planner-dialog-title">
          Título
          <input
            maxLength={120}
            onChange={(event) => set("title", event.target.value)}
            placeholder="Estudiar EDO"
            ref={titleRef}
            required
            value={values.title}
          />
        </label>
        <div className="planner-dialog-row">
          <label>
            <span className="planner-dialog-label">
              <ToneMark tone={tone} /> Ramo
            </span>
            <select
              onChange={(event) => set("courseId", event.target.value)}
              value={values.courseId}
            >
              <option value="">Sin ramo</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select
              onChange={(event) => set("kind", event.target.value as PersonalEventKind)}
              value={values.kind}
            >
              {PERSONAL_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABEL[kind]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="planner-dialog-row three">
          <label>
            Fecha
            <input
              onChange={(event) => set("date", event.target.value)}
              required
              type="date"
              value={values.date}
            />
          </label>
          <label>
            Desde
            <input
              onChange={(event) => set("startTime", event.target.value)}
              required
              step={900}
              type="time"
              value={values.startTime}
            />
          </label>
          <label>
            Hasta
            <input
              onChange={(event) => set("endTime", event.target.value)}
              required
              step={900}
              type="time"
              value={values.endTime}
            />
          </label>
        </div>
        <p aria-live="polite" className="planner-dialog-duration num">
          {duration
            ? `Duración: ${duration}`
            : "La hora de término debe ser posterior a la de inicio."}
        </p>
        {!values.id && (
          <div className="planner-dialog-row">
            <label>
              Repetición
              <select
                disabled={!isIsoDate(values.date)}
                value={values.repeatUntil !== undefined ? "weekly" : "once"}
                onChange={(event) =>
                  set(
                    "repeatUntil",
                    event.target.value === "weekly" ? shiftDate(values.date, 105) : undefined
                  )
                }
              >
                <option value="once">Una sola vez</option>
                <option value="weekly">Cada semana</option>
              </select>
            </label>
            {values.repeatUntil !== undefined && (
              <label>
                Repetir hasta
                <input
                  type="date"
                  required
                  min={values.date}
                  max={isIsoDate(values.date) ? shiftDate(values.date, 182) : undefined}
                  value={values.repeatUntil}
                  onChange={(event) => set("repeatUntil", event.target.value)}
                />
              </label>
            )}
          </div>
        )}
        {values.repeatUntil !== undefined && (
          <p className="planner-help">
            Se crea una sesión por semana. Después puedes editar, mover o eliminar cada sesión por
            separado.
          </p>
        )}
        <label>
          Detalle opcional
          <textarea
            maxLength={400}
            onChange={(event) => set("detail", event.target.value)}
            rows={2}
            value={values.detail}
          />
        </label>
        {problem && (
          <p className="planner-dialog-error" role="alert">
            {problem}
          </p>
        )}
        <footer className={confirmingDelete ? "context-confirmation" : undefined}>
          {values.id &&
            (!confirmingDelete ? (
              <button
                className="planner-dialog-delete"
                onClick={() => setConfirmingDelete(true)}
                type="button"
              >
                <TrashSimple aria-hidden="true" size={15} /> Eliminar
              </button>
            ) : (
              <>
                <p>
                  ¿Eliminar este bloque? <span>Esta acción no se puede deshacer.</span>
                </p>
                <div className="confirmation-actions">
                  <button
                    className="planner-dialog-cancel"
                    disabled={busy}
                    onClick={() => setConfirmingDelete(false)}
                    type="button"
                  >
                    Conservar bloque
                  </button>
                  <button
                    className="confirmation-danger"
                    disabled={busy}
                    onClick={remove}
                    type="button"
                  >
                    {busy ? "Eliminando…" : "Eliminar bloque"}
                  </button>
                </div>
              </>
            ))}
          {!confirmingDelete && (
            <>
              <button className="planner-dialog-cancel" onClick={close} type="button">
                Cancelar
              </button>
              <button className="planner-dialog-save" disabled={busy} type="submit">
                {busy ? "Guardando…" : "Guardar bloque"}
              </button>
            </>
          )}
        </footer>
      </form>
    </dialog>
  );
}
