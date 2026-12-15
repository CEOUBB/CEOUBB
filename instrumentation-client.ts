import type { RouterTransitionType } from "next";

type CaptureRouterTransitionStart = (href: string, navigationType: string) => void;

let captureRouterTransitionStartFn: CaptureRouterTransitionStart | null = null;
let clientSentryPromise: Promise<CaptureRouterTransitionStart | null> | null = null;

function loadClientSentry(): Promise<CaptureRouterTransitionStart | null> {
  if (
    typeof window === "undefined" ||
    !process.env.NEXT_PUBLIC_SENTRY_DSN ||
    process.env.NEXT_PUBLIC_SENTRY_DSN.trim().length === 0
  ) {
    return Promise.resolve(null);
  }
  if (!clientSentryPromise) {
    clientSentryPromise = import("./sentry.client.config")
      .then(() => import("@sentry/nextjs"))
      .then((sentry) => {
        captureRouterTransitionStartFn =
          typeof sentry.captureRouterTransitionStart === "function"
            ? sentry.captureRouterTransitionStart
            : null;
        return captureRouterTransitionStartFn;
      })
      .catch(() => {
        clientSentryPromise = null;
        return null;
      });
  }
  return clientSentryPromise;
}

// Implements: REQ-PRIV-07
if (
  process.env.NEXT_PUBLIC_SENTRY_DSN &&
  process.env.NEXT_PUBLIC_SENTRY_DSN.trim().length > 0 &&
  typeof window !== "undefined"
) {
  void loadClientSentry();
}

export function onRouterTransitionStart(url: string, navigationType: RouterTransitionType): void {
  if (
    !process.env.NEXT_PUBLIC_SENTRY_DSN ||
    process.env.NEXT_PUBLIC_SENTRY_DSN.trim().length === 0
  ) {
    return;
  }

  if (captureRouterTransitionStartFn) {
    try {
      captureRouterTransitionStartFn(url, navigationType);
    } catch {
      // Keep client App Router transitions isolated from instrumentation failures.
    }
    return;
  }

  void loadClientSentry().then((capture) => {
    if (!capture) {
      return;
    }
    try {
      capture(url, navigationType);
    } catch {
      // Keep client App Router transitions isolated from instrumentation failures.
    }
  });
}
