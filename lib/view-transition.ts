"use client";

import { startTransition, useEffect, useOptimistic } from "react";
import { MotionGlobalConfig } from "motion/react";

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

// Implements: REQ-MOTION-01
export function useInputModality() {
  useEffect(() => {
    const root = document.documentElement;
    const onKeyDown = (event: KeyboardEvent) => {
      if (MODIFIER_KEYS.has(event.key)) return;
      root.dataset.input = "keyboard";
      MotionGlobalConfig.skipAnimations = true;
    };
    const onPointerDown = () => {
      root.dataset.input = "pointer";
      MotionGlobalConfig.skipAnimations = false;
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("pointerdown", onPointerDown, { capture: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("pointerdown", onPointerDown, { capture: true });
      delete root.dataset.input;
      MotionGlobalConfig.skipAnimations = false;
    };
  }, []);
}

export function prefersInstantChange() {
  const root = document.documentElement;
  return (
    root.dataset.input === "keyboard" ||
    root.dataset.reducedMotion === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Implements: REQ-MOTION-08
export function afterExit(element: Element | null, done: () => void) {
  const exits = element?.getAnimations() ?? [];

  if (exits.length === 0) {
    done();
    return;
  }

  void Promise.allSettled(exits.map((animation) => animation.finished)).then(done);
}

// Implements: REQ-MOTION-01
export function transitionView(update: () => void) {
  if (prefersInstantChange()) {
    update();
    return;
  }

  startTransition(update);
}

// Implements: REQ-MOTION-09
export function useNavigationTarget(current: string) {
  const [target, showTarget] = useOptimistic(current);

  const navigateTo = (next: string, navigate: () => void) =>
    transitionView(() => {
      if (!prefersInstantChange()) showTarget(next);
      navigate();
    });

  return [target, navigateTo] as const;
}
