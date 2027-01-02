import type { BrowserOptions, Event } from "@sentry/nextjs";

const privateFields = ["forwarded", "-ip", "remote-", "via", "-user"];

// Implements: REQ-PRIV-07
export const sentryDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { deny: privateFields }, response: { deny: privateFields } },
  httpBodies: [],
  urlQueryParams: { deny: privateFields },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  graphQL: { document: true, variables: false },
} satisfies BrowserOptions["dataCollection"];

// Implements: REQ-ADECCA-24
function withoutLinks<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(
    JSON.stringify(value).replace(/\/file\/download\/[^"\s\\]+/g, "/file/download/[oculto]")
  );
}

export function redactAdeccaLinks<T extends Pick<Event, "spans" | "breadcrumbs">>(event: T): T {
  return {
    ...event,
    spans: withoutLinks(event.spans),
    breadcrumbs: withoutLinks(event.breadcrumbs),
  };
}
