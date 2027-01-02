"use client";

import { useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { WarningCircle } from "@phosphor-icons/react";
import { accessErrorMessage } from "../../lib/access-errors";
import { ADECCA_CONSENT_VERSION } from "../../lib/adecca/live-contract";

const Turnstile = dynamic(() => import("@marsidev/react-turnstile").then((mod) => mod.Turnstile), {
  ssr: false,
});

export type AdeccaCredentials = {
  identifier: string;
  password: string;
  consentVersion: string;
  turnstileToken?: string;
};

// Implements: REQ-ADECCA-21, REQ-ADECCA-24, REQ-ADECCA-30
export function AdeccaAccessForm({
  buttonClass,
  consented = false,
  submitLabel,
  siteKey,
  onSubmit,
  onCancel,
}: {
  buttonClass: string;
  consented?: boolean;
  submitLabel: string;
  siteKey?: string;
  onSubmit: (credentials: AdeccaCredentials) => Promise<void>;
  onCancel?: () => void;
}) {
  const [accepted, setAccepted] = useState(consented);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const turnstile = useRef<TurnstileInstance>(undefined);
  const turnstileToken = useRef("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (working) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setWorking(true);
    setError("");

    try {
      await onSubmit({
        identifier: String(data.get("identifier")),
        password: String(data.get("password")),
        consentVersion: ADECCA_CONSENT_VERSION,
        turnstileToken: turnstileToken.current || undefined,
      });
    } catch (cause) {
      setError(accessErrorMessage(cause));
      turnstileToken.current = "";
      turnstile.current?.reset();
      const password = form.elements.namedItem("password");

      if (password instanceof HTMLInputElement) {
        password.value = "";
        window.requestAnimationFrame(() => password.focus());
      }
    } finally {
      setWorking(false);
    }
  }

  if (!accepted) {
    return (
      <div className="adecca-access">
        <dl>
          <div>
            <dt>Qué leemos</dt>
            <dd>
              Tu nombre y correo institucional, tus ramos actuales, sus contenidos y sus listas de
              archivos.
            </dd>
          </div>
          <div>
            <dt>Qué guardamos</dt>
            <dd>
              Esos datos y tu sesión de ADECCA cifrada, solo para ti. Tu contraseña se usa una vez y
              no se guarda: la pediremos de nuevo cuando la sesión venza.
            </dd>
          </div>
          <div>
            <dt>Cómo lo retiras</dt>
            <dd>
              Abre ADECCA desde tu cuenta y elige Desconectar. Borramos la sesión y lo sincronizado.
            </dd>
          </div>
        </dl>
        <p>
          Centro de Estudio UBB es independiente y no es un servicio oficial de la universidad.{" "}
          <a href="/privacidad#adecca" rel="noreferrer" target="_blank">
            Más sobre tus datos
          </a>
        </p>
        <div className="adecca-access-actions">
          <button className={buttonClass} onClick={() => setAccepted(true)} type="button">
            Autorizar y continuar
          </button>
          {onCancel ? (
            <button className="adecca-access-back" onClick={onCancel} type="button">
              Volver
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form className="adecca-access" method="post" onSubmit={(event) => void submit(event)}>
      <label>
        RUT o alias
        <input
          aria-describedby={error ? "adecca-access-error" : undefined}
          autoCapitalize="none"
          autoComplete="username"
          disabled={working}
          maxLength={80}
          name="identifier"
          ref={(input) => {
            if (input && !input.value) input.focus();
          }}
          required
          spellCheck={false}
          type="text"
        />
      </label>
      <label>
        Contraseña de ADECCA
        <input
          aria-describedby={error ? "adecca-access-error" : "adecca-access-note"}
          autoComplete="current-password"
          disabled={working}
          maxLength={200}
          name="password"
          required
          type="password"
        />
      </label>
      <p id="adecca-access-note">Se usa una vez para conectar y no se guarda.</p>
      {siteKey ? (
        <Turnstile
          onError={() => {
            turnstileToken.current = "";
          }}
          onExpire={() => {
            turnstileToken.current = "";
          }}
          onSuccess={(token) => {
            turnstileToken.current = token;
          }}
          options={{ theme: "auto", size: "flexible" }}
          ref={turnstile}
          siteKey={siteKey}
        />
      ) : null}
      {error ? (
        <p className="adecca-access-error" id="adecca-access-error" role="alert">
          <WarningCircle aria-hidden="true" size={18} weight="fill" />
          {error}
        </p>
      ) : null}
      <div className="adecca-access-actions">
        <button className={buttonClass} disabled={working} type="submit">
          {working ? "Conectando con ADECCA…" : submitLabel}
        </button>
        {onCancel ? (
          <button
            className="adecca-access-back"
            disabled={working}
            onClick={onCancel}
            type="button"
          >
            Volver
          </button>
        ) : null}
      </div>
    </form>
  );
}
