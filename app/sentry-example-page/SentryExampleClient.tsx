"use client";

import { Bug, CheckCircle, CloudWarning, WarningCircle } from "@phosphor-icons/react";
import * as Sentry from "@sentry/nextjs";
import { useState, type CSSProperties } from "react";
import { z } from "zod";

const sentryResponseSchema = z.object({
  eventId: z.string().optional(),
});

type StatusState = {
  tone: "info" | "success" | "error";
  message: string;
};

const pageStyle: CSSProperties = {
  minHeight: "100dvh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: "var(--font-core, var(--font-sans))",
  padding: "2rem",
  backgroundColor: "var(--canvas-soft)",
};

const cardStyle: CSSProperties = {
  maxWidth: "520px",
  width: "100%",
  background: "var(--surface-card)",
  padding: "2.5rem",
  borderRadius: "16px",
  boxShadow: "var(--shadow-1, 0 4px 20px oklch(0.2 0.03 260 / 0.06))",
  textAlign: "center",
};

const buttonBaseStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.5rem",
  color: "var(--color-on-primary)",
  border: "none",
  borderRadius: "10px",
  padding: "0.85rem 1.5rem",
  fontSize: "0.95rem",
  fontWeight: 600,
  transition: "opacity 150ms",
};

const serverBtnStyle: CSSProperties = {
  ...buttonBaseStyle,
  backgroundColor: "var(--color-primary)",
};

const clientBtnStyle: CSSProperties = {
  ...buttonBaseStyle,
  backgroundColor: "var(--shield-red)",
  cursor: "pointer",
};

export function SentryExampleClient() {
  const [status, setStatus] = useState<StatusState | null>(null);
  const [loading, setLoading] = useState(false);

  const handleClientError = () => {
    try {
      throw new Error("Sentry Client-Side Test Error — CEOUBB");
    } catch (err) {
      const id = Sentry.captureException(err);
      setStatus({
        tone: "info",
        message: `Error de cliente enviado. Event ID: ${id || "procesando…"}`,
      });
      throw err;
    }
  };

  const handleServerError = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/sentry-test");
      if (!res.ok) {
        setStatus({
          tone: "error",
          message: `Error al contactar la API: HTTP ${res.status}`,
        });
        return;
      }
      const parsed = sentryResponseSchema.safeParse(await res.json());
      const eventId = parsed.success ? parsed.data.eventId : undefined;
      setStatus({
        tone: "success",
        message: `Error de servidor enviado exitosamente. Event ID: ${eventId ?? "procesando…"}`,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Error desconocido";
      setStatus({
        tone: "error",
        message: `Error al contactar la API: ${message}`,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="public-page">
      <main style={pageStyle}>
        <section style={cardStyle} aria-labelledby="sentry-check-title">
          <h1
            id="sentry-check-title"
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              color: "var(--text-body)",
              marginBottom: "0.5rem",
            }}
          >
            Verificación Sentry (CEOUBB)
          </h1>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.95rem",
              marginBottom: "1.75rem",
              lineHeight: 1.5,
              textWrap: "pretty",
            }}
          >
            Si recién agregaste el DSN a <code>.env.local</code>, asegúrate de{" "}
            <strong>reiniciar el servidor (pnpm dev)</strong> para que Next.js cargue las variables.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <button
              type="button"
              disabled={loading}
              onClick={handleServerError}
              style={{
                ...serverBtnStyle,
                cursor: loading ? "not-allowed" : "pointer",
                opacity: loading ? 0.7 : 1,
              }}
            >
              <CloudWarning size={18} weight="bold" aria-hidden="true" />
              {loading ? "Enviando error…" : "Enviar Error de Servidor (API Route)"}
            </button>

            <button type="button" onClick={handleClientError} style={clientBtnStyle}>
              <Bug size={18} weight="bold" aria-hidden="true" />
              Disparar Error de Cliente (Browser)
            </button>
          </div>

          {status && (
            <div
              role="status"
              aria-live="polite"
              style={{
                marginTop: "1.5rem",
                padding: "1rem",
                borderRadius: "8px",
                backgroundColor: "var(--color-surface-overlay)",
                color: "var(--text-body)",
                fontSize: "0.875rem",
                fontWeight: 500,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
              }}
            >
              {status.tone === "success" ? (
                <CheckCircle size={18} weight="bold" aria-hidden="true" />
              ) : (
                <WarningCircle size={18} weight="bold" aria-hidden="true" />
              )}
              <span>{status.message}</span>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
