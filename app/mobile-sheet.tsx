"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import { afterExit } from "../lib/view-transition";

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
        <Drawer.Content className="sheet-content" ref={content}>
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
