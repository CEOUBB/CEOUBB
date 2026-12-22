"use client";

import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { useSheetFocus } from "./mobile-sheet";

export function MobileNotificationsDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const sheetFocus = useSheetFocus();

  return (
    <Drawer.Root
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content
          aria-describedby={undefined}
          className="sheet-content notification-popover"
          {...sheetFocus}
        >
          <Drawer.Handle className="sheet-handle" />
          <Drawer.Title className="sr-only">Notificaciones</Drawer.Title>
          <button data-hardware-back hidden onClick={onClose} type="button" />
          {children}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
