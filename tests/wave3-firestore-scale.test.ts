// Implements: REQ-PERF-08, REQ-EVAL-01, REQ-EVAL-04
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { MAX_OWN_SUBMISSIONS } from "../lib/firebase/storage.ts";

type FakeUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
};

type ProfileHarnessState = {
  user: FakeUser;
  isDev: boolean;
  existingProfile: boolean;
  failNextGetDoc: boolean;
  getDocCalls: number;
  setDocCalls: number;
  writtenPayloads: Array<{ path: string; data: Record<string, unknown>; merge: boolean }>;
  delayGetDocMs: number;
};

type StorageHarnessState = {
  user: FakeUser;
  whereCalls: Array<[string, string, unknown]>;
  limitCalls: number[];
  queryArgs: unknown[][];
};

type HarnessRegistry = {
  profile?: ProfileHarnessState;
  storage?: StorageHarnessState;
};

const HARNESS_KEY = "__ceoubbWave3FirestoreScaleHarness__";

declare global {
  var __ceoubbWave3FirestoreScaleHarness__: HarnessRegistry | undefined;
}

function harnessRegistry(): HarnessRegistry {
  globalThis.__ceoubbWave3FirestoreScaleHarness__ ??= {};
  return globalThis.__ceoubbWave3FirestoreScaleHarness__;
}

async function loadProfileWithFakeSdk() {
  const sdkStubSource = `
const state = () => globalThis[${JSON.stringify(HARNESS_KEY)}].profile;

export async function firestore() {
  return {
    db: { kind: "fake-db" },
    sdk: {
      doc(_db, ...segments) {
        return { path: segments.join("/") };
      },
      async getDoc(_ref) {
        const s = state();
        s.getDocCalls += 1;
        if (s.delayGetDocMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, s.delayGetDocMs));
        }
        if (s.failNextGetDoc) {
          s.failNextGetDoc = false;
          throw new Error("simulated-firestore-unavailable");
        }
        return {
          exists: () => s.existingProfile,
        };
      },
      async setDoc(ref, data, options) {
        const s = state();
        s.setDocCalls += 1;
        s.writtenPayloads.push({
          path: ref.path,
          data,
          merge: Boolean(options && options.merge),
        });
      },
      serverTimestamp() {
        return "__server_timestamp__";
      },
    },
  };
}

export async function currentUser() {
  return state().user;
}

export function emailOf(user) {
  return (user.email ?? "").toLowerCase();
}

export function roleOf(user) {
  return (user.email ?? "").endsWith("@ubiobio.cl") ? "teacher" : "student";
}

export function isDevOrLocalEnvironment() {
  return state().isDev;
}
`;

  const sdkUrl = `data:text/javascript;base64,${Buffer.from(sdkStubSource, "utf8").toString("base64")}`;
  const rawSource = await readFile(new URL("../lib/firebase/profile.ts", import.meta.url), "utf8");
  const stripped = stripTypeScriptTypes(rawSource).replace(
    /from\s+"\.\/sdk\.ts"/g,
    `from "${sdkUrl}"`
  );
  const loaded: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(stripped, "utf8").toString("base64")}`
  );

  const schema = z.object({
    PROFILE_SYNC_TTL_MS: z.number(),
    syncProfile: z.custom<() => Promise<FakeUser>>((value) => typeof value === "function"),
    resetSyncedProfile: z.custom<() => void>((value) => typeof value === "function"),
  });
  return schema.parse(loaded);
}

async function loadStorageWithFakeSdk() {
  const sdkStubSource = `
const state = () => globalThis[${JSON.stringify(HARNESS_KEY)}].storage;

export async function firestore() {
  return {
    db: { kind: "fake-db" },
    sdk: {
      collection(_db, ...segments) {
        return { kind: "collection", path: segments.join("/") };
      },
      where(field, op, value) {
        state().whereCalls.push([field, op, value]);
        return { kind: "where", field, op, value };
      },
      limit(count) {
        state().limitCalls.push(count);
        return { kind: "limit", count };
      },
      query(...args) {
        state().queryArgs.push(args);
        return { kind: "query", args };
      },
      onSnapshot(_query, onNext) {
        onNext({ docs: [] });
        return () => undefined;
      },
    },
  };
}

export async function cloudStorage() {
  throw new Error("unused");
}

export async function cloudFunctions() {
  throw new Error("unused");
}

export async function currentUser() {
  return state().user;
}

export function authorFields(user) {
  return { authorId: user.uid, authorName: user.displayName ?? "", authorEmail: user.email ?? "" };
}

export function isDevOrLocalEnvironment() {
  return false;
}
`;

  const sdkUrl = `data:text/javascript;base64,${Buffer.from(sdkStubSource, "utf8").toString("base64")}`;
  const mappersUrl = pathToFileURL(resolve("lib/firebase/mappers.ts")).href;
  const limitsUrl = pathToFileURL(resolve("lib/file-limits.ts")).href;
  const filesUrl = pathToFileURL(resolve("lib/firebase/files.ts")).href;
  const rawSource = await readFile(new URL("../lib/firebase/storage.ts", import.meta.url), "utf8");
  const stripped = stripTypeScriptTypes(rawSource)
    .replace(/from\s+"\.\/sdk\.ts"/g, `from "${sdkUrl}"`)
    .replace(/from\s+"\.\/mappers\.ts"/g, `from "${mappersUrl}"`)
    .replace(/from\s+"\.\.\/file-limits\.ts"/g, `from "${limitsUrl}"`)
    .replace(/from\s+"\.\/files\.ts"/g, `from "${filesUrl}"`);
  const loaded: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(stripped, "utf8").toString("base64")}`
  );

  const schema = z.object({
    MAX_OWN_SUBMISSIONS: z.number(),
    watchOwnSubmissions: z.custom<
      (
        courseId: string,
        onChange: (items: unknown[]) => void,
        onError: (message: string) => void
      ) => () => void
    >((value) => typeof value === "function"),
  });
  return schema.parse(loaded);
}

test("REQ-PERF-08: syncProfile deduplicates concurrent/repeated writes per UID, honors 15-min TTL, retries after failure, and clears on resetSyncedProfile", async () => {
  const registry = harnessRegistry();
  const userA: FakeUser = {
    uid: "student-uid-a",
    displayName: "Estudiante A",
    email: "a@alumnos.ubiobio.cl",
    photoURL: null,
  };
  const userB: FakeUser = {
    uid: "student-uid-b",
    displayName: "Estudiante B",
    email: "b@alumnos.ubiobio.cl",
    photoURL: null,
  };

  registry.profile = {
    user: userA,
    isDev: false,
    existingProfile: true,
    failNextGetDoc: false,
    getDocCalls: 0,
    setDocCalls: 0,
    writtenPayloads: [],
    delayGetDocMs: 15,
  };

  const { PROFILE_SYNC_TTL_MS, syncProfile, resetSyncedProfile } = await loadProfileWithFakeSdk();
  assert.equal(PROFILE_SYNC_TTL_MS, 15 * 60 * 1000);

  const originalNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;

  try {
    // 1. Concurrent callers coalesce into a single getDoc + setDoc pair.
    const [r1, r2, r3] = await Promise.all([syncProfile(), syncProfile(), syncProfile()]);
    assert.equal(r1.uid, userA.uid);
    assert.equal(r2.uid, userA.uid);
    assert.equal(r3.uid, userA.uid);
    assert.equal(registry.profile.getDocCalls, 1);
    assert.equal(registry.profile.setDocCalls, 1);

    // 2. Subsequent call within the 15-minute TTL reuses cached sync with zero Firestore I/O.
    fakeNow += 5 * 60 * 1000;
    const r4 = await syncProfile();
    assert.equal(r4.uid, userA.uid);
    assert.equal(registry.profile.getDocCalls, 1);
    assert.equal(registry.profile.setDocCalls, 1);

    // 3. Explicit logout reset forces a fresh sync on next call.
    resetSyncedProfile();
    await syncProfile();
    assert.equal(registry.profile.getDocCalls, 2);
    assert.equal(registry.profile.setDocCalls, 2);

    // 4. Switching accounts (different UID) automatically syncs the new user without stale cache bleed.
    registry.profile.user = userB;
    const rB = await syncProfile();
    assert.equal(rB.uid, userB.uid);
    assert.equal(registry.profile.getDocCalls, 3);
    assert.equal(registry.profile.setDocCalls, 3);
    assert.equal(registry.profile.writtenPayloads.at(-1)?.path, "users/student-uid-b");

    // 5. Advancing past the 15-minute TTL triggers a refresh.
    fakeNow += PROFILE_SYNC_TTL_MS + 1;
    await syncProfile();
    assert.equal(registry.profile.getDocCalls, 4);
    assert.equal(registry.profile.setDocCalls, 4);

    // 6. Failed sync evicts the cached entry so the next attempt can recover.
    resetSyncedProfile();
    registry.profile.delayGetDocMs = 0;
    registry.profile.failNextGetDoc = true;
    await assert.rejects(() => syncProfile(), /simulated-firestore-unavailable/);
    assert.equal(registry.profile.getDocCalls, 5);
    assert.equal(registry.profile.setDocCalls, 4);

    await syncProfile();
    assert.equal(registry.profile.getDocCalls, 6);
    assert.equal(registry.profile.setDocCalls, 5);
  } finally {
    Date.now = originalNow;
    delete registry.profile;
  }
});

test("REQ-EVAL-01 / REQ-PERF-08: watchOwnSubmissions enforces sdk.limit(MAX_OWN_SUBMISSIONS = 100)", async () => {
  assert.equal(MAX_OWN_SUBMISSIONS, 100);

  const storageSource = await readFile(
    new URL("../lib/firebase/storage.ts", import.meta.url),
    "utf8"
  );
  const watchBlock = storageSource.slice(
    storageSource.indexOf("export function watchOwnSubmissions"),
    storageSource.indexOf("export const MAX_SECTION_SUBMISSIONS")
  );
  assert.match(watchBlock, /sdk\.where\("uid", "==", user\.uid\)/);
  assert.match(watchBlock, /sdk\.limit\(MAX_OWN_SUBMISSIONS\)/);

  const registry = harnessRegistry();
  registry.storage = {
    user: {
      uid: "student-uid-1",
      displayName: "Estudiante Uno",
      email: "uno@alumnos.ubiobio.cl",
      photoURL: null,
    },
    whereCalls: [],
    limitCalls: [],
    queryArgs: [],
  };

  try {
    const { watchOwnSubmissions } = await loadStorageWithFakeSdk();
    let changed = false;
    const stop = watchOwnSubmissions(
      "sec-2026-1",
      () => {
        changed = true;
      },
      (message) => {
        assert.fail(`unexpected error: ${message}`);
      }
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    stop();

    assert.equal(changed, true);
    assert.deepEqual(registry.storage.whereCalls, [["uid", "==", "student-uid-1"]]);
    assert.deepEqual(registry.storage.limitCalls, [100]);
    assert.equal(registry.storage.queryArgs.length, 1);
  } finally {
    delete registry.storage;
  }
});

test("REQ-PERF-08: usePortalCore debounces background listener detach, drops duplicate classroom gradebook watch, removes wasted loadMyCourses, and resets synced profile on logout", async () => {
  const source = await readFile(new URL("../app/usePortalCore.tsx", import.meta.url), "utf8");

  // Debounced background hide hook with 2-minute default delay.
  assert.match(source, /BACKGROUND_DETACH_DELAY_MS\s*=\s*120_000/);
  assert.match(
    source,
    /function useDelayedBackgroundHide\(\s*isVisible:\s*boolean,\s*delayMs\s*=\s*BACKGROUND_DETACH_DELAY_MS/
  );
  assert.match(source, /window\.setTimeout\(/);
  assert.match(source, /window\.clearTimeout\(/);

  // Portal listeners consume debounced subscriptionsActive rather than immediate isAppVisible.
  assert.match(source, /const subscriptionsActive = useDelayedBackgroundHide\(isAppVisible\)/);
  assert.match(
    source,
    /const needsGradebooks =\s*subscriptionsActive && \(screen === "calendar" \|\| screen === "courses"\)/
  );
  assert.doesNotMatch(source, /course !== null/);

  const activityBlock = source.slice(
    source.indexOf("watchCourseActivity"),
    source.indexOf("watchCommunications")
  );
  assert.match(activityBlock, /subscriptionsActive/);
  assert.doesNotMatch(activityBlock, /\bisAppVisible\b/);

  const commBlock = source.slice(
    source.indexOf("watchCommunications"),
    source.indexOf("watchGradebooks")
  );
  assert.match(commBlock, /subscriptionsActive/);
  assert.doesNotMatch(commBlock, /\bisAppVisible\b/);

  // Discarded loadMyCourses round-trip removed from usePortalCore.
  assert.doesNotMatch(source, /\bloadMyCourses\b/);

  // Logout clears cached profile sync state for clean account switching.
  const logoutBlock = source.slice(
    source.indexOf("const logout = useCallback"),
    source.indexOf("const finishSignedInWithSession")
  );
  assert.match(logoutBlock, /resetSyncedProfile\(\)/);
});

test("REQ-EVAL-04 / REQ-PERF-08: useClassroomHandlers throttles touchSectionPresence per (courseId, userId) with a 30-minute sessionStorage cooldown", async () => {
  const source = await readFile(
    new URL("../app/views/classroom/use-classroom-handlers.ts", import.meta.url),
    "utf8"
  );

  assert.match(source, /PRESENCE_COOLDOWN_MS\s*=\s*30 \* 60 \* 1000/);
  assert.match(source, /window\.sessionStorage\.getItem\(/);
  assert.match(source, /window\.sessionStorage\.setItem\(/);
  assert.match(source, /presenceStorageKey\(course\.id,\s*user\.id\)/);

  const presenceEffect = source.slice(
    source.indexOf("if (canTeach || readOnly) return;"),
    source.indexOf("const publish = useCallback")
  );
  assert.match(presenceEffect, /PRESENCE_COOLDOWN_MS/);
  assert.match(presenceEffect, /touchSectionPresence\(course\.id\)/);
  assert.match(presenceEffect, /\[course\.id,\s*user\.id,\s*canTeach,\s*readOnly\]/);
});
