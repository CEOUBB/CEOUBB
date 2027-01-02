"use client";

import { useState, type FormEvent } from "react";
import { X } from "@phosphor-icons/react";
import { accessErrorMessage } from "../../../lib/access-errors";
import { requestAdecca } from "../../../lib/adecca/live-browser";
import { adeccaConnectionSchema, type AdeccaConnection } from "../../../lib/adecca/live-contract";

// Implements: REQ-ADECCA-25, REQ-ADECCA-30
export function AdeccaDisconnectDialog({
  path,
  onClose,
  onDisconnected,
}: {
  path: string;
  onClose: () => void;
  onDisconnected: (connection: AdeccaConnection) => void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function disconnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (working) return;
    setWorking(true);
    setError("");

    try {
      onDisconnected(await requestAdecca(path, adeccaConnectionSchema, "DELETE"));
    } catch (cause) {
      console.error("[ADECCA]:", cause);
      setError(accessErrorMessage(cause));
      setWorking(false);
    }
  }

  return (
    <dialog
      aria-describedby="adecca-disconnect-summary"
      aria-labelledby="adecca-disconnect-title"
      className="planner-dialog publication-confirm-dialog"
      onCancel={(event) => {
        if (working) event.preventDefault();
      }}
      onClose={onClose}
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
    >
      <form onSubmit={(event) => void disconnect(event)}>
        <header>
          <h2 id="adecca-disconnect-title">¿Desconectar ADECCA?</h2>
          <button aria-label="Cerrar" disabled={working} onClick={onClose} type="button">
            <X aria-hidden="true" size={16} weight="bold" />
          </button>
        </header>
        <p className="confirmation-message" id="adecca-disconnect-summary">
          Borraremos tu sesión de ADECCA y los ramos, contenidos y listas de archivos que
          sincronizaste. En ADECCA no se borra nada.
        </p>
        <p className="confirmation-note">
          Tu cuenta de Centro de Estudio UBB sigue abierta y puedes entrar con Google usando el
          mismo correo.
        </p>
        {error ? (
          <p className="planner-dialog-error" role="alert">
            {error}
          </p>
        ) : null}
        <footer>
          <button
            className="planner-dialog-cancel"
            disabled={working}
            onClick={onClose}
            type="button"
          >
            Cancelar
          </button>
          <button className="confirmation-danger" disabled={working} type="submit">
            {working ? "Desconectando…" : "Desconectar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
