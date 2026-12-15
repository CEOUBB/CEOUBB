"use client";

import type { ReactNode } from "react";
import { Drawer } from "vaul";

export function MobileNotificationsDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Drawer.Root
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content aria-describedby={undefined} className="sheet-content notification-popover">
          <Drawer.Handle className="sheet-handle" />
          <Drawer.Title className="sr-only">Notificaciones</Drawer.Title>
          <button data-hardware-back hidden onClick={onClose} type="button" />
          {children}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
