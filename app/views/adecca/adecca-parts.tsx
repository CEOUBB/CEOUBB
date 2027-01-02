import type { ReactNode } from "react";
import { PlugsConnected, WarningCircle } from "@phosphor-icons/react";

const DATE_FORMAT = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Santiago",
});

export function formatAdeccaDate(value: string) {
  return DATE_FORMAT.format(new Date(value));
}

export function AdeccaMessage({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span aria-hidden="true" className="empty-state-glyph">
        <PlugsConnected size={20} />
      </span>
      <div className="empty-state-copy">
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
      {action}
    </div>
  );
}

export function AdeccaError({ children }: { children: ReactNode }) {
  return (
    <p className="settings-error" role="alert">
      <WarningCircle aria-hidden="true" size={18} weight="fill" />
      <span>{children}</span>
    </p>
  );
}
