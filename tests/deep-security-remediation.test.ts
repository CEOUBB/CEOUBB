import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { enrollmentDocumentPath } from "../lib/services/enrollment-projection.ts";
import { toPost } from "../lib/firebase/mappers.ts";

// Implements: REQ-SEC-07
test("REQ-SEC-07: enrollmentDocumentPath normalizes prefixed UIDs by stripping 'firebase:'", () => {
  const prefixedPath = enrollmentDocumentPath(
    "firebase:usr_12345",
    "sec_math_01",
    "centro-de-estudio-ubb"
  );
  assert.equal(
    prefixedPath,
    "projects/centro-de-estudio-ubb/databases/(default)/documents/enrollments/usr_12345/sections/sec_math_01",
    "Must strip firebase: prefix from user ID"
  );

  const rawPath = enrollmentDocumentPath("usr_12345", "sec_math_01", "centro-de-estudio-ubb");
  assert.equal(
    rawPath,
    "projects/centro-de-estudio-ubb/databases/(default)/documents/enrollments/usr_12345/sections/sec_math_01",
    "Must preserve raw UID without prefix"
  );
});

// Implements: REQ-SEC-11
test("REQ-SEC-11: sentry server config limits includeLocalVariables to development", () => {
  const sentryServerPath = path.resolve("sentry.server.config.ts");
  const sentryContent = fs.readFileSync(sentryServerPath, "utf8");
  assert.match(
    sentryContent,
    /includeLocalVariables:\s*process\.env\.NODE_ENV\s*===\s*["']development["']/,
    "sentry server config must not include local variables in production"
  );
});

import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

function mockDoc<T extends DocumentData>(id: string, data: T): QueryDocumentSnapshot<DocumentData> {
  return {
    id,
    data: () => data,
  } as unknown as QueryDocumentSnapshot<DocumentData>;
}

// Implements: REQ-SEC-12
test("REQ-SEC-12: toPost sanitizes linkUrl and rejects non-http(s) schemes like javascript:", () => {
  const mockDocument = mockDoc("post-1", {
    authorId: "author-1",
    authorEmail: "profesor@ubiobio.cl",
    title: "Recurso malicioso",
    body: "Haz click",
    kind: "notice",
    linkUrl: "javascript:alert(document.cookie)",
    createdAt: new Date().toISOString(),
  });

  const parsed = toPost(mockDocument);
  assert.equal(parsed.linkUrl, null, "Must neutralize javascript: protocol in post links");

  const validDocument = mockDoc("post-2", {
    authorId: "author-1",
    authorEmail: "profesor@ubiobio.cl",
    title: "Recurso valido",
    body: "Haz click",
    kind: "material",
    linkUrl: "https://ceoubb.com/guia.pdf",
    createdAt: new Date().toISOString(),
  });

  const validParsed = toPost(validDocument);
  assert.equal(validParsed.linkUrl, "https://ceoubb.com/guia.pdf", "Must allow valid https link");
});

// Implements: REQ-SEC-03
test("REQ-SEC-03: audit retention cron route handler uses timingSafeEqual for CRON_SECRET verification", () => {
  const routePath = path.resolve("app/api/cron/audit-retention/route.ts");
  const routeContent = fs.readFileSync(routePath, "utf8");
  assert.match(
    routeContent,
    /timingSafeEqual/,
    "Audit retention cron route handler must use timingSafeEqual for secret verification"
  );
  assert.match(
    routeContent,
    /credentialMatches/,
    "Audit retention cron route handler must call credentialMatches helper"
  );
});
