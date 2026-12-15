import type { Instrumentation } from "next";

function getServerSentryDsn(): string {
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  return typeof dsn === "string" ? dsn.trim() : "";
}

let serverSentryRegistered = false;
let serverSentryRegisterPromise: Promise<void> | null = null;

// Implements: REQ-SEC-11
export async function register(): Promise<void> {
  const runtime = process.env.NEXT_RUNTIME;
  if (runtime !== "nodejs" && runtime !== "edge") {
    return;
  }
  if (!getServerSentryDsn()) {
    return;
  }
  if (serverSentryRegistered) {
    return;
  }
  if (!serverSentryRegisterPromise) {
    serverSentryRegisterPromise = import("./sentry.server.config")
      .then(() => {
        serverSentryRegistered = true;
      })
      .catch(() => {
        // Keep server startup resilient if optional Sentry initialization fails.
      })
      .finally(() => {
        serverSentryRegisterPromise = null;
      });
  }
  await serverSentryRegisterPromise;
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  errorContext
) => {
  if (!getServerSentryDsn()) {
    return;
  }
  try {
    if (!serverSentryRegistered) {
      await register();
    }
    if (!serverSentryRegistered) {
      return;
    }
    const sentry = await import("@sentry/nextjs");
    if (typeof sentry.captureRequestError === "function") {
      sentry.captureRequestError(error, request, errorContext);
    }
  } catch {
    // Safely isolate Node and Cloudflare Workers error handling when Sentry is unavailable.
  }
};
