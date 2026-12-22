import type { BrowserOptions } from "@sentry/nextjs";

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
