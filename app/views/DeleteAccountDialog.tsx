"use client";

import { useState, type FormEvent } from "react";
import { TrashSimple, X } from "@phosphor-icons/react";

const CONFIRMATION_WORD = "ELIMINAR";

async function deletionError(response: Response): Promise<string> {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? "No fue posible eliminar la cuenta.";
}

export function DeleteAccountDialog({
  email,
  onClose,
  onDeleted,
}: {
  email: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const confirmed = confirmation.trim().toUpperCase() === CONFIRMATION_WORD;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/me", { method: "DELETE" });
      if (!response.ok) {
        setError(await deletionError(response));
        setDeleting(false);
        return;
      }
      onDeleted();
    } catch {
      setError("No hay conexión con el portal. Revisa tu red e inténtalo otra vez.");
      setDeleting(false);
    }
  }

  return (
    <dialog
      aria-describedby="delete-account-summary"
      aria-labelledby="delete-account-title"
      className="planner-dialog publication-confirm-dialog"
      onCancel={(event) => {
        if (deleting) event.preventDefault();
      }}
      onClose={onClose}
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
    >
      <form onSubmit={(event) => void onSubmit(event)}>
        <header>
          <h2 id="delete-account-title">¿Eliminar tu cuenta?</h2>
          <button aria-label="Cerrar" disabled={deleting} onClick={onClose} type="button">
            <X aria-hidden="true" size={16} weight="bold" />
          </button>
        </header>
        <p className="confirmation-message" id="delete-account-summary">
          Se eliminará la cuenta <strong>{email}</strong> con tu perfil, foto, calendario,
          preferencias, matrículas, avance y mensajes con tus docentes. Esta acción no se puede
          deshacer.
        </p>
        <p className="confirmation-note">
          Las notas y entregas que ya forman parte de una sección se conservan.{" "}
          <a href="/eliminar-cuenta" rel="noreferrer" target="_blank">
            Ver qué se elimina y qué se conserva
          </a>
        </p>
        <label>
          Escribe {CONFIRMATION_WORD} para confirmar
          <input
            aria-describedby={error ? "delete-account-error" : undefined}
            autoCapitalize="characters"
            autoComplete="off"
            disabled={deleting}
            onChange={(event) => setConfirmation(event.target.value)}
            spellCheck={false}
            value={confirmation}
          />
        </label>
        {error ? (
          <p className="planner-dialog-error" id="delete-account-error" role="alert">
            {error}
          </p>
        ) : null}
        <footer>
          <button
            className="planner-dialog-cancel"
            disabled={deleting}
            onClick={onClose}
            type="button"
          >
            Cancelar
          </button>
          <button className="confirmation-danger" disabled={!confirmed || deleting} type="submit">
            <TrashSimple aria-hidden="true" size={15} />
            {deleting ? "Eliminando…" : "Eliminar mi cuenta"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
