import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { onRequestError, register } from "../instrumentation.ts";
import { onRouterTransitionStart } from "../instrumentation-client.ts";

function readRepoFile(relativePath: string): Promise<string> {
  return readFile(new URL(relativePath, import.meta.url), "utf8");
}

function withEnv(overrides: Record<string, string | undefined>): () => void {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  return () => {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}

// Implements: REQ-SEC-11
test("instrumentation.ts wires server Sentry registration and onRequestError behind DSN and runtime guards", async () => {
  const source = await readRepoFile("../instrumentation.ts");

  assert.match(source, /export\s+async\s+function\s+register\s*\(/);
  assert.match(source, /export\s+const\s+onRequestError\b/);
  assert.match(source, /process\.env\.NEXT_RUNTIME/);
  assert.match(source, /["']nodejs["']/);
  assert.match(source, /["']edge["']/);
  assert.match(source, /process\.env\.SENTRY_DSN/);
  assert.match(source, /process\.env\.NEXT_PUBLIC_SENTRY_DSN/);
  assert.match(source, /import\(["']\.\/sentry\.server\.config["']\)/);
  assert.match(source, /captureRequestError/);

  // Must not eagerly import @sentry/nextjs or sentry.server.config at module load time
  assert.doesNotMatch(
    source,
    /^import\s+(?!type\b)[\s\S]*?from\s+["']@sentry\/nextjs["']/m,
    "instrumentation.ts must lazy-load @sentry/nextjs only when a DSN is configured"
  );
  assert.doesNotMatch(
    source,
    /^import\s+(?!type\b)[\s\S]*?["']\.\/sentry\.server\.config["']/m,
    "instrumentation.ts must dynamically import ./sentry.server.config only when a DSN is configured"
  );
});

// Implements: REQ-PRIV-07
test("instrumentation-client.ts dynamically imports sentry.client.config and guards on NEXT_PUBLIC_SENTRY_DSN", async () => {
  const source = await readRepoFile("../instrumentation-client.ts");

  assert.match(source, /process\.env\.NEXT_PUBLIC_SENTRY_DSN/);
  assert.match(source, /import\(["']\.\/sentry\.client\.config["']\)/);
  assert.match(source, /export\s+(?:function|const)\s+onRouterTransitionStart\b/);
  assert.match(source, /captureRouterTransitionStart/);

  // Must not statically import @sentry/nextjs or sentry.client.config so First Load JS stays zero-overhead when DSN is absent
  assert.doesNotMatch(
    source,
    /^import\s+(?!type\b)[\s\S]*?from\s+["']@sentry\/nextjs["']/m,
    "instrumentation-client.ts must not statically import @sentry/nextjs"
  );
  assert.doesNotMatch(
    source,
    /^import\s+(?!type\b)[\s\S]*?["']\.\/sentry\.client\.config["']/m,
    "instrumentation-client.ts must dynamically import ./sentry.client.config only when DSN is set"
  );
});

test("register() is a zero-overhead no-op when DSN is absent or runtime is non-server", async () => {
  const restoreUnset = withEnv({
    NEXT_RUNTIME: "nodejs",
    SENTRY_DSN: undefined,
    NEXT_PUBLIC_SENTRY_DSN: undefined,
  });
  try {
    await assert.doesNotReject(async () => {
      await register();
    });
  } finally {
    restoreUnset();
  }

  const restoreBlank = withEnv({
    NEXT_RUNTIME: "edge",
    SENTRY_DSN: "   ",
    NEXT_PUBLIC_SENTRY_DSN: "",
  });
  try {
    await assert.doesNotReject(async () => {
      await register();
    });
  } finally {
    restoreBlank();
  }

  const restoreUnsupportedRuntime = withEnv({
    NEXT_RUNTIME: "browser",
    SENTRY_DSN: "https://public@example.ingest.sentry.io/1",
  });
  try {
    await assert.doesNotReject(async () => {
      await register();
    });
  } finally {
    restoreUnsupportedRuntime();
  }
});

test("onRequestError handles unconfigured and uninitialized states without throwing", async () => {
  const sampleError = new Error("Synthetic request failure");
  const sampleRequest = {
    path: "/campus",
    method: "GET",
    headers: { host: "ceoubb.com" },
  } as const;
  const sampleContext = {
    routerKind: "App Router" as const,
    routePath: "/campus",
    routeType: "render" as const,
    revalidateReason: undefined,
  };

  const restoreNoDsn = withEnv({
    NEXT_RUNTIME: "nodejs",
    SENTRY_DSN: undefined,
    NEXT_PUBLIC_SENTRY_DSN: undefined,
  });
  try {
    await assert.doesNotReject(async () => {
      await onRequestError(sampleError, sampleRequest, sampleContext);
    });
  } finally {
    restoreNoDsn();
  }

  const restoreUninitialized = withEnv({
    NEXT_RUNTIME: undefined,
    SENTRY_DSN: "https://public@example.ingest.sentry.io/1",
  });
  try {
    await assert.doesNotReject(async () => {
      await onRequestError(sampleError, sampleRequest, sampleContext);
    });
  } finally {
    restoreUninitialized();
  }
});

test("onRouterTransitionStart is a safe no-op when NEXT_PUBLIC_SENTRY_DSN is unset or without window", () => {
  const restoreNoDsn = withEnv({
    NEXT_PUBLIC_SENTRY_DSN: undefined,
  });
  try {
    assert.doesNotThrow(() => {
      onRouterTransitionStart("/campus", "push");
    });
  } finally {
    restoreNoDsn();
  }

  const restoreBlankDsn = withEnv({
    NEXT_PUBLIC_SENTRY_DSN: "   ",
  });
  try {
    assert.doesNotThrow(() => {
      onRouterTransitionStart("/campus", "replace");
    });
  } finally {
    restoreBlankDsn();
  }

  const restoreDsnInNode = withEnv({
    NEXT_PUBLIC_SENTRY_DSN: "https://public@example.ingest.sentry.io/1",
  });
  try {
    assert.doesNotThrow(() => {
      onRouterTransitionStart("/campus", "traverse");
    });
  } finally {
    restoreDsnInNode();
  }
});
