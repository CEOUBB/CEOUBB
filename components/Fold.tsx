import type { ReactNode } from "react";
import { CaretRight } from "@phosphor-icons/react";

export function Fold({
  title,
  hint,
  open,
  className,
  children,
}: {
  title: string;
  hint?: ReactNode;
  open?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={className ? `fold ${className}` : "fold"} open={open || undefined}>
      <summary>
        <span>
          <h2>{title}</h2>
          {hint && <small className="num">{hint}</small>}
        </span>
        <CaretRight aria-hidden="true" className="fold-caret" size={16} weight="bold" />
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
