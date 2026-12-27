"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";

type Props = { children: ReactNode };

type State = { hasError: boolean };

// Implements: REQ-PERF-NAV-02
export class ViewErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ViewErrorBoundary] No se pudo mostrar la vista:", error, errorInfo);
    void import("@sentry/nextjs")
      .then((Sentry) => Sentry.captureException(error))
      .catch(() => undefined);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <section
        role="alert"
        style={{
          margin: "24px",
          padding: "24px",
          borderRadius: "var(--radius-xl)",
          boxShadow: "var(--shadow-1)",
          background: "var(--surface-card)",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <WarningCircle aria-hidden="true" color="var(--shield-red)" size={36} weight="duotone" />
        <h2
          style={{
            fontSize: "1.15rem",
            fontWeight: 600,
            color: "var(--text-body)",
            margin: 0,
          }}
        >
          No pudimos abrir esta vista
        </h2>
        <p
          style={{
            fontSize: "0.9rem",
            color: "var(--text-muted)",
            maxWidth: "480px",
            margin: 0,
          }}
        >
          Puede que se haya cortado la conexión o que haya una versión nueva. Recarga la página para
          volver a este mismo lugar.
        </p>
        <button
          className="secondary-button"
          onClick={() => window.location.reload()}
          style={{ marginTop: "8px" }}
          type="button"
        >
          <ArrowClockwise aria-hidden="true" size={16} />
          Recargar página
        </button>
      </section>
    );
  }
}
