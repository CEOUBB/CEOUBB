"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import type { Icon } from "@phosphor-icons/react";
import { hapticTap } from "../lib/mobile-bridge";

/*
  Capa móvil del portal. En pantalla estrecha el riel lateral de 268px no cabe y la
  cabecera de escritorio se queda con los dedos lejos: la navegación baja a la zona
  del pulgar y los detalles pasan a hojas arrastrables. La barra se renderiza siempre
  y el CSS la muestra según el ancho; las hojas sólo se montan cuando
  `useIsMobileApp()` lo confirma en el cliente.
*/

export type MobileTab = {
  key: string;
  label: string;
  Icon: Icon;
  active: boolean;
  /** Enlace real cuando la pestaña navega fuera del portal SPA. */
  href?: string;
  onSelect?: () => void;
};

/**
 * Barra inferior fija. El `padding-bottom` sale de `env(safe-area-inset-bottom)`
 * en CSS: sobre la barra de gestos de Android el rótulo quedaría cortado.
 */
// Implements: REQ-CAP-04, REQ-CAP-07
export function MobileBottomNav({ items }: { items: MobileTab[] }) {
  const active = items.findIndex((item) => item.active);
  return (
    <nav
      aria-label="Navegación principal"
      className="mobile-nav"
      style={{ "--tabs": items.length, "--tab": Math.max(active, 0) } as CSSProperties}
    >
      {items.map(({ key, label, Icon, active, href, onSelect }) => {
        const content = (
          <>
            <span aria-hidden="true" className="mobile-nav-icon">
              <Icon size={22} weight={active ? "fill" : "regular"} />
            </span>
            <span className="mobile-nav-label">{label}</span>
          </>
        );
        // Implements: REQ-CAP-06 — un golpe seco al cambiar de pestaña; en web es un no-op.
        const tap = () => {
          hapticTap();
          onSelect?.();
        };
        return href ? (
          <Link className="mobile-nav-item" href={href} key={key} onClick={tap}>
            {content}
          </Link>
        ) : (
          <button
            aria-current={active ? "page" : undefined}
            className="mobile-nav-item"
            data-active={active}
            key={key}
            onClick={tap}
            type="button"
          >
            {content}
          </button>
        );
      })}
    </nav>
  );
}
