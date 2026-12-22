"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import { afterExit } from "../lib/view-transition";

export function useSheetFocus() {
  const opener = useRef<Element | null>(null);

  return {
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault();
      opener.current = document.activeElement;
      if (event.currentTarget instanceof HTMLElement)
        event.currentTarget.focus({ preventScroll: true });
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      if (document.activeElement === document.body && opener.current instanceof HTMLElement)
        opener.current.focus({ preventScroll: true });
    },
  };
}

// Implements: REQ-CAP-05
export function MobileSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const sheetFocus = useSheetFocus();
  const content = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const finishDismissal = useEffectEvent(() => {
    setDismissed(false);
    onOpenChange(false);
  });

  // Implements: REQ-MOTION-08
  useEffect(() => {
    if (dismissed) afterExit(content.current, () => finishDismissal());
  }, [dismissed]);

  return (
    <Drawer.Root
      open={open && !dismissed}
      onOpenChange={(next) => (next ? onOpenChange(true) : setDismissed(true))}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className="sheet-content" ref={content} {...sheetFocus}>
          <Drawer.Handle className="sheet-handle" />
          <div className="sheet-head">
            <Drawer.Title className="sheet-title">{title}</Drawer.Title>
            <Drawer.Description className={description ? "sheet-description" : "sr-only"}>
              {description ?? "Arrastra hacia abajo para cerrar."}
            </Drawer.Description>
          </div>
          <div className="sheet-body">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
