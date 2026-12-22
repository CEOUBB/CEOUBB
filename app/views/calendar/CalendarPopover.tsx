"use client";

import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { placeBeside } from "./calendar-constants";
import type { AnchorRect } from "./calendar-constants";
import { afterExit } from "../../../lib/view-transition";

// Implements: REQ-CEO72-06 — capa superior nativa: Escape o un toque fuera cierran y el foco vuelve al origen.
export function CalendarPopover({
  anchor,
  label,
  className,
  onClose,
  children,
}: {
  anchor: AnchorRect;
  label: string;
  className: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const node = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = node.current;
    if (!element) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!element.matches(":popover-open")) element.showPopover();
    const { left, top } = placeBeside(anchor, element.offsetWidth, element.offsetHeight);
    const originX = anchor.left + anchor.width / 2 - left;
    const originY = anchor.top + anchor.height / 2 - top;
    element.style.transformOrigin = `${Math.round(originX)}px ${Math.round(originY)}px`;
    element.style.setProperty("--popover-x", `${Math.round(left)}px`);
    element.style.setProperty("--popover-y", `${Math.round(top)}px`);
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      const focus = document.activeElement;
      if (origin?.isConnected && (!focus || focus === document.body || element.contains(focus)))
        origin.focus({ preventScroll: true });
    };
  }, [anchor]);

  return (
    <dialog
      aria-label={label}
      className={`planner-popover ${className}`}
      onToggle={(event) => {
        const popover = event.currentTarget;

        if (popover.matches(":popover-open")) return;
        afterExit(popover, () => {
          if (popover.isConnected && !popover.matches(":popover-open")) onClose();
        });
      }}
      popover="auto"
      ref={node}
    >
      {children}
    </dialog>
  );
}
