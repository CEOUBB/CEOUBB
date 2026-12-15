"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BellRinging,
  BellSlash,
  FloppyDisk,
  PencilSimpleLine,
} from "@phosphor-icons/react";
import type { ClassroomAttachment, CoursePost } from "../../../lib/firebase-classroom-client";
import type { Course } from "../../../lib/courses";
import { formatChileanInteger } from "../../../lib/format-numbers";
import { hapticTap } from "../../../lib/mobile-bridge";
import {
  clearPublicationDraft,
  persistDefaultEditor,
  persistPublicationDraft,
  readDefaultEditor,
  readPublicationDraft,
  readingStats,
  type EditorMode,
  type NotificationMode,
} from "../../../lib/publication-workflow";
import { NOTIFICATION_MODES } from "../../../lib/publication-workflow";
import type { Note } from "./classroom-utils";
import type { ComposeSeed } from "./CoursePage";
import { RichPostEditor } from "./RichPostEditor";
import {
  AttachmentField,
  PublishConfirmDialog,
  PublishRestoredNotice,
  usePostAttachments,
} from "./PublishPanels";

/* El borrador se guarda cuando el docente hace una pausa, no en cada tecla. */
const AUTOSAVE_DELAY_MS = 1200;

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/*
  La hora se compone al guardar, no al pintar: `toLocaleTimeString` depende de
  la zona horaria del dispositivo y no debe ejecutarse en cada render.
*/
function savedTimeLabel(savedAt: string) {
  if (!savedAt) return "";
  const stamp = new Date(savedAt);
  if (Number.isNaN(stamp.getTime())) return "";
  return stamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
}

/* Alertas al curso. Van primero en el inspector porque deciden a cuánta gente
   interrumpe esta publicación. */
// Implements: REQ-PUB-06
function AlertField({
  notificationMode,
  onChange,
}: {
  notificationMode: NotificationMode;
  onChange: (value: NotificationMode) => void;
}) {
  return (
    <fieldset className="publish-alerts">
      <legend>Alertas al curso</legend>
      {NOTIFICATION_MODES.map((option) => (
        <label
          data-checked={notificationMode === option.value ? "true" : "false"}
          key={option.value}
        >
          <input
            aria-describedby={`notification-${option.value}-hint`}
            checked={notificationMode === option.value}
            name="notificationMode"
            onChange={() => onChange(option.value)}
            type="radio"
            value={option.value}
          />
          {option.value === "push" ? (
            <BellRinging aria-hidden="true" size={17} />
          ) : (
            <BellSlash aria-hidden="true" size={17} />
          )}
          <span>
            <strong>{option.label}</strong>
            <small id={`notification-${option.value}-hint`}>{option.description}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function PublishBar({
  courseName,
  context,
  draftState,
  savedLabel,
  saving,
  submitLabel,
  onDiscard,
}: {
  courseName: string;
  context: string;
  draftState: "new" | "saving" | "saved" | "editing";
  savedLabel: string;
  saving: boolean;
  submitLabel: string;
  onDiscard: () => void;
}) {
  return (
    <header className="publish-bar">
      <button
        className="publish-back"
        data-hardware-back="publish"
        onClick={onDiscard}
        type="button"
      >
        <ArrowLeft aria-hidden="true" size={16} weight="bold" />
        Volver al ramo
      </button>
      <p className="publish-bar-context">
        <span>{courseName}</span>
        <small>{context}</small>
      </p>
      {/* El borrador vive en este equipo, no en la nube: el icono y el texto
          lo dicen para que nadie lo busque desde el teléfono. */}
      {draftState !== "editing" && (
        <p
          aria-label="Estado del borrador"
          aria-live="polite"
          className="publish-autosave"
          data-draft-state={draftState}
          role="status"
        >
          {draftState === "saved" && savedLabel ? (
            <>
              <FloppyDisk aria-hidden="true" size={16} weight="fill" />
              Guardado en este equipo <span className="num">{savedLabel}</span>
            </>
          ) : draftState === "saving" ? (
            <>
              <FloppyDisk aria-hidden="true" size={16} />
              Guardando…
            </>
          ) : (
            <>
              <PencilSimpleLine aria-hidden="true" size={16} />
              Borrador nuevo
            </>
          )}
        </p>
      )}
      <button className="publish-submit" disabled={saving} type="submit">
        {submitLabel}
      </button>
    </header>
  );
}

// Implements: REQ-PUB-01 REQ-PUB-06 REQ-PUB-08 REQ-PUB-09 REQ-PUB-11 REQ-PUB-12 REQ-PAGE-09 REQ-PAGE-10
export function PublishView({
  course,
  seed,
  editing,
  onClose,
  publish,
  saveEdit,
  status,
  studentTotal,
}: {
  course: Course;
  seed: ComposeSeed | null;
  editing: CoursePost | null;
  onClose: () => void;
  publish: (
    event: FormEvent<HTMLFormElement>,
    attachments: ClassroomAttachment[]
  ) => Promise<boolean>;
  saveEdit: (
    post: CoursePost,
    values: { title: string; body: string; attachments: ClassroomAttachment[] }
  ) => Promise<boolean>;
  status: Note;
  studentTotal: number;
}) {
  // Implements: REQ-PUB-11
  const [restoredDraft] = useState(() =>
    editing || seed ? null : readPublicationDraft(browserStorage(), course.id)
  );
  const [editorMode, setEditorMode] = useState<EditorMode>(
    () => restoredDraft?.editorMode ?? readDefaultEditor(browserStorage()) ?? "visual"
  );
  const [title, setTitle] = useState(editing?.title ?? seed?.title ?? restoredDraft?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? seed?.body ?? restoredDraft?.body ?? "");
  const [notificationMode, setNotificationMode] = useState<NotificationMode>(
    restoredDraft?.notificationMode ?? "push"
  );
  const {
    attachments,
    uploading,
    attachmentError,
    fileRef,
    attachFiles,
    removeAttachment,
    releaseSessionUploads,
  } = usePostAttachments(course.id, editing?.attachments);
  const [savedLabel, setSavedLabel] = useState(() => savedTimeLabel(restoredDraft?.savedAt ?? ""));
  const [draftState, setDraftState] = useState<"new" | "saving" | "saved">(
    restoredDraft ? "saved" : "new"
  );
  const [restoredVisible, setRestoredVisible] = useState(restoredDraft !== null);
  const [saving, setSaving] = useState(false);
  const [showPushConfirm, setShowPushConfirm] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const skipPushConfirmRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /* El primer pase del efecto es el montaje: no hay cambios que anunciar. */
  const settledRef = useRef(false);
  const initialRef = useRef({ title, body });

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  /* Publicar sin soltar el teclado: el atajo que espera quien escribe seguido.
     Se registra sobre el elemento y no en JSX para no colgar un manejador de
     teclado de un contenedor que no es interactivo. */
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") return;
      event.preventDefault();
      form.requestSubmit();
    };
    form.addEventListener("keydown", shortcut);
    return () => form.removeEventListener("keydown", shortcut);
  }, []);

  // Implements: REQ-PUB-11
  useEffect(() => {
    if (editing) return;
    const hasContent = Boolean(title.trim() || body.trim());
    if (hasContent && settledRef.current) setDraftState("saving");
    settledRef.current = true;
    const timer = window.setTimeout(() => {
      const stamp = new Date().toISOString();
      const stored = persistPublicationDraft(browserStorage(), course.id, {
        editorMode,
        notificationMode,
        title,
        body,
        folder: "",
        dueDate: "",
        linkUrl: "",
        savedAt: stamp,
      });
      if (stored && hasContent) {
        setSavedLabel(savedTimeLabel(stamp));
        setDraftState("saved");
      } else {
        setSavedLabel("");
        setDraftState("new");
      }
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [body, course.id, editing, editorMode, notificationMode, title]);

  const stats = useMemo(() => readingStats(body), [body]);

  const changeEditorMode = useCallback((mode: EditorMode) => {
    setEditorMode(mode);
    persistDefaultEditor(browserStorage(), mode);
  }, []);

  const close = () => {
    if (!editing) clearPublicationDraft(browserStorage(), course.id);
    void releaseSessionUploads();
    onClose();
  };

  /*
    Publicar con alerta es la única acción irreversible del estudio: la
    notificación llega a cada teléfono del curso y no se puede retirar. Por eso
    se confirma nombrando a cuánta gente alcanza, y publicar en silencio no
    interrumpe a nadie ni pide confirmación.
  */
  // Implements: REQ-PUB-06
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    hapticTap();
    if (editing) {
      setSaving(true);
      try {
        if (await saveEdit(editing, { title, body, attachments })) onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    if (notificationMode === "push" && !skipPushConfirmRef.current) {
      setShowPushConfirm(true);
      return;
    }

    skipPushConfirmRef.current = false;
    setSaving(true);
    try {
      if (await publish(event, attachments)) {
        clearPublicationDraft(browserStorage(), course.id);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPush = () => {
    setShowPushConfirm(false);
    skipPushConfirmRef.current = true;
    formRef.current?.requestSubmit();
  };

  const discard = () => {
    const changed =
      title !== initialRef.current.title ||
      body !== initialRef.current.body ||
      (!editing && Boolean(title.trim() || body.trim()));
    if (changed) {
      setShowDiscardConfirm(true);
      return;
    }

    close();
  };

  const submitLabel = saving
    ? editing
      ? "Guardando…"
      : "Publicando…"
    : editing
      ? "Guardar cambios"
      : notificationMode === "push"
        ? "Publicar y alertar"
        : "Publicar en silencio";

  return (
    <>
      <form
        className="publish-studio"
        data-requirement="Implements: REQ-PUB-01 REQ-PUB-06 REQ-PUB-08 REQ-PUB-09 REQ-PUB-11 REQ-PAGE-09"
        onSubmit={submit}
        ref={formRef}
      >
        <input name="kind" type="hidden" value="notice" />
        <input name="editorMode" type="hidden" value={editorMode} />
        {/* Carpeta, fecha de entrega y enlace externo no se exponen en el
          inspector por decisión de producto: viajan vacíos para conservar el
          contrato del formulario que lee `publish`. */}
        <input name="folder" type="hidden" value="" />
        <input name="dueDate" type="hidden" value="" />
        <input name="linkUrl" type="hidden" value="" />

        <PublishBar
          context={editing ? "Modificar aviso" : "Nuevo aviso"}
          courseName={course.name}
          draftState={editing ? "editing" : draftState}
          onDiscard={discard}
          savedLabel={savedLabel}
          saving={saving}
          submitLabel={submitLabel}
        />

        {/* El resultado de publicar se lee junto al botón que lo dispara, no al
          final de una columna que en el teléfono queda a una pantalla de scroll. */}
        {status.text && (
          <p className={`publish-status tool-status ${status.tone}`} role="status">
            {status.text}
          </p>
        )}

        {restoredVisible && <PublishRestoredNotice onDismiss={() => setRestoredVisible(false)} />}

        <div className="publish-body">
          <label className="publish-title-field">
            <span className="sr-only">Título del aviso</span>
            <input
              autoComplete="off"
              maxLength={140}
              name="title"
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Título del aviso"
              ref={titleRef}
              required
              value={title}
            />
          </label>

          <div className="publish-grid">
            <div className="publish-canvas">
              <RichPostEditor
                editorMode={editorMode}
                label="Cuerpo del aviso"
                name="body"
                onChange={setBody}
                onEditorModeChange={changeEditorMode}
                required
                value={body}
              />
              <p className="publish-reading num" role="status">
                {formatChileanInteger(stats.words)} palabras · cerca de {stats.minutes} min de
                lectura
              </p>
            </div>

            <aside aria-label="Ajustes del aviso" className="publish-inspector">
              {editing ? (
                <p className="publish-edit-note">
                  Guardar los cambios no vuelve a notificar al curso.
                </p>
              ) : (
                <AlertField notificationMode={notificationMode} onChange={setNotificationMode} />
              )}

              <AttachmentField
                attachments={attachments}
                error={attachmentError}
                fileRef={fileRef}
                onAttach={(files) => void attachFiles(files)}
                onRemove={removeAttachment}
                uploading={uploading}
              />
            </aside>
          </div>
        </div>
      </form>

      {showPushConfirm && (
        <PublishConfirmDialog
          busy={saving}
          cancelLabel="Revisar aviso"
          confirmLabel={saving ? "Publicando…" : "Publicar y alertar"}
          message={
            <p>
              Vas a publicar y alertar a{" "}
              <strong>
                {studentTotal > 0
                  ? `${studentTotal} estudiante${studentTotal === 1 ? "" : "s"}`
                  : "quienes estén inscritos"}
              </strong>{" "}
              de <strong>{course.name}</strong>.
            </p>
          }
          note="La notificación llega a Android y Web, y no se puede retirar."
          onCancel={() => setShowPushConfirm(false)}
          onConfirm={handleConfirmPush}
          title="Confirmar notificación al curso"
        />
      )}

      {showDiscardConfirm && (
        <PublishConfirmDialog
          cancelLabel="Seguir editando"
          confirmLabel="Descartar"
          isDestructive
          message={
            <p>
              {editing
                ? "¿Descartar los cambios y volver al ramo? El aviso queda como estaba."
                : "¿Descartar este aviso y volver al ramo? Lo que escribiste se perderá."}
            </p>
          }
          onCancel={() => setShowDiscardConfirm(false)}
          onConfirm={() => {
            setShowDiscardConfirm(false);
            close();
          }}
          title={editing ? "¿Descartar cambios?" : "¿Descartar aviso?"}
        />
      )}
    </>
  );
}

export default PublishView;
