"use client";

import type { ReactNode } from "react";
import { Drawer } from "vaul";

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
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className="sheet-content">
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
