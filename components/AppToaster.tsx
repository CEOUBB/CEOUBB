"use client";

// Implements: REQ-TOAST-01, REQ-TOAST-03
import { Toaster as SonnerToaster } from "sonner";
import { CheckCircle, CircleNotch, Info, WarningCircle } from "@phosphor-icons/react";

export function AppToaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      closeButton
      mobileOffset={{
        bottom: "calc(var(--mobile-nav-height, 0px) + var(--safe-bottom, 0px) + 12px)",
      }}
      duration={3500}
      icons={{
        success: (
          <CheckCircle size={18} weight="fill" className="text-(--state-ok)" aria-hidden="true" />
        ),
        info: (
          <Info size={18} weight="fill" className="text-(--color-primary)" aria-hidden="true" />
        ),
        warning: (
          <WarningCircle
            size={18}
            weight="fill"
            className="text-(--state-pending)"
            aria-hidden="true"
          />
        ),
        error: (
          <WarningCircle size={18} weight="fill" className="text-(--danger)" aria-hidden="true" />
        ),
        loading: (
          <CircleNotch
            size={18}
            className="animate-spin text-(--color-primary)"
            aria-hidden="true"
          />
        ),
      }}
      toastOptions={{
        className: "ceoubb-toast",
        classNames: { closeButton: "ceoubb-toast-close" },
        style: {
          fontFamily: "var(--font-core)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-2)",
          "--normal-bg": "var(--surface-card)",
          "--normal-border": "transparent",
          "--normal-text": "var(--ink-900)",
        } as React.CSSProperties,
      }}
    />
  );
}
