"use client";

import { use, type ReactNode } from "react";
import { browser, createPortal } from "react-dom";

// Implements: REQ-BROWSER-01
export function ClientPortal({
  children,
  container,
}: {
  children: ReactNode;
  container?: Element | DocumentFragment | null;
}) {
  use(browser("ClientPortal requires DOM environment"));
  const target = container ?? (typeof document !== "undefined" ? document.body : null);
  if (!target) return null;
  return createPortal(children, target);
}
