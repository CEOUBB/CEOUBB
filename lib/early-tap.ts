declare global {
  interface Window {
    earlyTap?: { target: HTMLElement | null; stop: () => void };
  }
}

/*
  El HTML del campus llega pintado antes que su JavaScript. En una conexión lenta
  pasan segundos en que un toque no encuentra a nadie escuchando: este guion lo
  guarda, marca el botón y el portal lo repite al quedar listo.
*/
// Implements: REQ-PERF-NAV-01
export const EARLY_TAP_SCRIPT = `(() => {
  const listen = (event) => {
    const target = event.target.closest(".app-shell :is(.side-item, .mobile-nav-item, .course-action):is(button)");
    if (!target) return;
    earlyTap.target?.removeAttribute("data-opening");
    target.setAttribute("data-opening", "");
    earlyTap.target = target;
  };
  window.earlyTap = { target: null, stop: () => removeEventListener("click", listen, true) };
  addEventListener("click", listen, true);
})()`;

export function replayEarlyTap() {
  const early = window.earlyTap;

  if (!early) return;
  early.stop();
  delete window.earlyTap;
  early.target?.removeAttribute("data-opening");
  early.target?.click();
}
