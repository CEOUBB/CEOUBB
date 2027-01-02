import * as Sentry from "@sentry/nextjs";
import { redactAdeccaLinks, sentryDataCollection } from "./lib/sentry-data-collection";

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,

  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Attach local variable values to stack frames (development only to avoid secret leakage in production)
  // Implements: REQ-SEC-11
  includeLocalVariables: process.env.NODE_ENV === "development",

  dataCollection: sentryDataCollection,
  beforeSend: redactAdeccaLinks,
  beforeSendTransaction: redactAdeccaLinks,
});
