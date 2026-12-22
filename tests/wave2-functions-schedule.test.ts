// Implements: REQ-PAGE-05, REQ-PAGE-06
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

interface TimestampLike {
  toMillis: () => number;
}

interface FakeDocSnapshot {
  id: string;
  ref: FakeDocRef;
  exists: boolean;
  data: () => Record<string, unknown> | undefined;
  get: (field: string) => unknown;
}

interface FakeDocRef {
  id: string;
  path: string;
  parent: FakeCollectionRef;
  collection: (name: string) => FakeCollectionRef;
  get: () => Promise<FakeDocSnapshot>;
}

interface FakeQuerySnapshot {
  docs: FakeDocSnapshot[];
  size: number;
  empty: boolean;
}

interface FakeQuery {
  where: (field: string, op: string, value: unknown) => FakeQuery;
  limit: (count: number) => FakeQuery;
  startAfter: (cursor: FakeDocSnapshot) => FakeQuery;
  get: () => Promise<FakeQuerySnapshot>;
}

interface FakeCollectionRef extends FakeQuery {
  id: string;
  path: string;
  parent: FakeDocRef | null;
  doc: (id: string) => FakeDocRef;
}

interface FakeTransaction {
  get: (ref: FakeDocRef) => Promise<FakeDocSnapshot>;
  getAll: (...refs: FakeDocRef[]) => Promise<FakeDocSnapshot[]>;
  set: (ref: FakeDocRef, data: Record<string, unknown>) => void;
  update: (ref: FakeDocRef, patch: Record<string, unknown>) => void;
  delete: (ref: FakeDocRef) => void;
}

interface FakeBulkWriter {
  delete: (ref: FakeDocRef) => void;
  close: () => Promise<void>;
}

interface FakeFirestore {
  collection: (name: string) => FakeCollectionRef;
  collectionGroup: (name: string) => FakeQuery;
  runTransaction: <T>(callback: (tx: FakeTransaction) => Promise<T>) => Promise<T>;
  bulkWriter: () => FakeBulkWriter;
}

interface FakeBucket {
  file: (filePath: string) => {
    delete: (options?: { ignoreNotFound?: boolean }) => Promise<void>;
  };
}

const require = createRequire(import.meta.url);
const { Timestamp } = require("firebase-admin/firestore") as {
  Timestamp: {
    fromMillis: (ms: number) => TimestampLike;
  };
};
const { runCoursePageSchedule, RETENTION_DAYS, TX_ITEM_BATCH_LIMIT } =
  require("../firebase/functions/course-page-schedule.js") as {
    runCoursePageSchedule: (
      db: FakeFirestore,
      bucket: FakeBucket,
      now: TimestampLike
    ) => Promise<{ sections: number; items: number; purged: number }>;
    RETENTION_DAYS: number;
    TX_ITEM_BATCH_LIMIT: number;
  };

const MAX_FIRESTORE_TX_WRITES = 500;
const DAY_MS = 86_400_000;

interface WhereFilter {
  field: string;
  op: string;
  value: unknown;
}

type StagedWrite =
  | { kind: "set"; path: string; data: Record<string, unknown> }
  | { kind: "update"; path: string; patch: Record<string, unknown> }
  | { kind: "delete"; path: string };

function isTimestampLike(value: unknown): value is TimestampLike {
  return (
    value !== null &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof (value as { toMillis?: unknown }).toMillis === "function"
  );
}

function matchesFilter(docData: Record<string, unknown>, filter: WhereFilter): boolean {
  const actual = docData[filter.field];
  if (filter.op === "==") return actual === filter.value;
  if (filter.op === "<=") {
    if (isTimestampLike(actual) && isTimestampLike(filter.value)) {
      return actual.toMillis() <= filter.value.toMillis();
    }
    if (typeof actual === "number" && typeof filter.value === "number") {
      return actual <= filter.value;
    }
    if (typeof actual === "string" && typeof filter.value === "string") {
      return actual <= filter.value;
    }
    return false;
  }
  if (filter.op === "array-contains") {
    return Array.isArray(actual) && actual.includes(filter.value);
  }
  throw new Error(`Unsupported query operator in test double: ${filter.op}`);
}

class InMemoryFirestore implements FakeFirestore {
  readonly store = new Map<string, Record<string, unknown>>();
  readonly txWriteCounts: number[] = [];
  private readonly failCourseIds: Set<string>;

  constructor(
    initialDocs: Record<string, Record<string, unknown>> = {},
    options: { failCourseIds?: string[] } = {}
  ) {
    for (const [path, data] of Object.entries(initialDocs)) {
      this.store.set(path, { ...data });
    }
    this.failCourseIds = new Set(options.failCourseIds ?? []);
  }

  getDoc(path: string): Record<string, unknown> | undefined {
    const data = this.store.get(path);
    return data ? { ...data } : undefined;
  }

  listCollection(collectionPath: string): Array<{ id: string; data: Record<string, unknown> }> {
    const prefix = `${collectionPath}/`;
    const entries: Array<{ id: string; data: Record<string, unknown> }> = [];
    for (const [path, data] of this.store.entries()) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length);
      if (rest.includes("/")) continue;
      entries.push({ id: rest, data: { ...data } });
    }
    entries.sort((left, right) => left.id.localeCompare(right.id));
    return entries;
  }

  private makeDocRef(docPath: string): FakeDocRef {
    const segments = docPath.split("/");
    if (segments.length < 2 || segments.length % 2 !== 0) {
      throw new Error(`Invalid document path: ${docPath}`);
    }
    const id = segments[segments.length - 1];
    const parentCollectionPath = segments.slice(0, -1).join("/");
    const ref: FakeDocRef = {
      id,
      path: docPath,
      parent: this.makeCollectionRef(parentCollectionPath),
      collection: (name: string) => this.makeCollectionRef(`${docPath}/${name}`),
      get: async () => this.makeSnapshot(ref),
    };
    return ref;
  }

  private makeCollectionRef(collectionPath: string): FakeCollectionRef {
    const segments = collectionPath.split("/");
    const id = segments[segments.length - 1];
    const parentDocPath = segments.length > 1 ? segments.slice(0, -1).join("/") : null;
    const baseQuery = this.makeQuery({ kind: "collection", path: collectionPath }, [], null, null);
    return {
      ...baseQuery,
      id,
      path: collectionPath,
      parent: parentDocPath ? this.makeDocRef(parentDocPath) : null,
      doc: (docId: string) => this.makeDocRef(`${collectionPath}/${docId}`),
    };
  }

  private makeSnapshot(ref: FakeDocRef): FakeDocSnapshot {
    const existing = this.store.get(ref.path);
    const snapshotData = existing ? { ...existing } : undefined;
    return {
      id: ref.id,
      ref,
      exists: snapshotData !== undefined,
      data: () => (snapshotData ? { ...snapshotData } : undefined),
      get: (field: string) => (snapshotData ? snapshotData[field] : undefined),
    };
  }

  private makeQuery(
    source: { kind: "collection"; path: string } | { kind: "group"; name: string },
    filters: WhereFilter[],
    limitCount: number | null,
    cursor: FakeDocSnapshot | null
  ): FakeQuery {
    return {
      where: (field: string, op: string, value: unknown) =>
        this.makeQuery(source, [...filters, { field, op, value }], limitCount, cursor),
      limit: (count: number) => this.makeQuery(source, filters, count, cursor),
      startAfter: (nextCursor: FakeDocSnapshot) =>
        this.makeQuery(source, filters, limitCount, nextCursor),
      get: async () => {
        const matchedPaths: string[] = [];
        for (const [docPath, data] of this.store.entries()) {
          if (source.kind === "collection") {
            const prefix = `${source.path}/`;
            if (!docPath.startsWith(prefix)) continue;
            if (docPath.slice(prefix.length).includes("/")) continue;
          } else {
            const segments = docPath.split("/");
            if (segments.length < 2 || segments[segments.length - 2] !== source.name) continue;
          }
          if (filters.every((filter) => matchesFilter(data, filter))) {
            matchedPaths.push(docPath);
          }
        }
        matchedPaths.sort();
        const afterCursor = cursor
          ? matchedPaths.filter((docPath) => docPath > cursor.ref.path)
          : matchedPaths;
        const bounded = limitCount === null ? afterCursor : afterCursor.slice(0, limitCount);
        const docs = bounded.map((docPath) => this.makeSnapshot(this.makeDocRef(docPath)));
        return {
          docs,
          size: docs.length,
          empty: docs.length === 0,
        };
      },
    };
  }

  collection(name: string): FakeCollectionRef {
    return this.makeCollectionRef(name);
  }

  collectionGroup(name: string): FakeQuery {
    return this.makeQuery({ kind: "group", name }, [], null, null);
  }

  async runTransaction<T>(callback: (tx: FakeTransaction) => Promise<T>): Promise<T> {
    const writes: StagedWrite[] = [];
    const accessedPaths: string[] = [];

    const checkFaultInjection = (docPath: string) => {
      accessedPaths.push(docPath);
      const match = /^courses\/([^/]+)\//.exec(docPath);
      if (match && this.failCourseIds.has(match[1])) {
        throw new Error(`Simulated transaction failure for course ${match[1]}`);
      }
    };

    const tx: FakeTransaction = {
      get: async (ref: FakeDocRef) => {
        checkFaultInjection(ref.path);
        return this.makeSnapshot(ref);
      },
      getAll: async (...refs: FakeDocRef[]) => {
        for (const ref of refs) checkFaultInjection(ref.path);
        return refs.map((ref) => this.makeSnapshot(ref));
      },
      set: (ref: FakeDocRef, data: Record<string, unknown>) => {
        checkFaultInjection(ref.path);
        writes.push({ kind: "set", path: ref.path, data: { ...data } });
      },
      update: (ref: FakeDocRef, patch: Record<string, unknown>) => {
        checkFaultInjection(ref.path);
        writes.push({ kind: "update", path: ref.path, patch: { ...patch } });
      },
      delete: (ref: FakeDocRef) => {
        checkFaultInjection(ref.path);
        writes.push({ kind: "delete", path: ref.path });
      },
    };

    const result = await callback(tx);

    if (writes.length > MAX_FIRESTORE_TX_WRITES) {
      throw new Error(
        `Firestore transaction write limit exceeded: ${writes.length} > ${MAX_FIRESTORE_TX_WRITES}`
      );
    }

    for (const op of writes) {
      if (op.kind === "set") {
        this.store.set(op.path, { ...op.data });
      } else if (op.kind === "update") {
        const existing = this.store.get(op.path);
        if (!existing) throw new Error(`Cannot update missing document: ${op.path}`);
        this.store.set(op.path, { ...existing, ...op.patch });
      } else {
        this.store.delete(op.path);
      }
    }

    if (writes.length > 0) {
      this.txWriteCounts.push(writes.length);
    }

    return result;
  }

  bulkWriter(): FakeBulkWriter {
    const deletions: string[] = [];
    return {
      delete: (ref: FakeDocRef) => {
        deletions.push(ref.path);
      },
      close: async () => {
        for (const docPath of deletions) {
          this.store.delete(docPath);
        }
      },
    };
  }
}

class InMemoryBucket implements FakeBucket {
  readonly deletedPaths: string[] = [];
  readonly files: Set<string>;

  constructor(initialFiles: string[] = []) {
    this.files = new Set(initialFiles);
  }

  file(filePath: string) {
    return {
      delete: async (_options?: { ignoreNotFound?: boolean }) => {
        this.deletedPaths.push(filePath);
        this.files.delete(filePath);
      },
    };
  }
}

test("REQ-PAGE-05: due hidden section in open period publishes visible items to posts silently and unhides section", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const dueAt = Timestamp.fromMillis(now.toMillis() - 60_000);
  const futureAt = Timestamp.fromMillis(now.toMillis() + 3_600_000);

  const db = new InMemoryFirestore({
    "academicPeriods/2026-2": { status: "abierto" },
    "academicSections/c1": { periodoId: "2026-2" },
    "courses/c1/pageSections/sec-due": {
      title: "Unidad 1",
      hidden: true,
      publishAt: dueAt,
    },
    "courses/c1/pageSections/sec-future": {
      title: "Unidad 2",
      hidden: true,
      publishAt: futureAt,
    },
    "courses/c1/hiddenItems/item-visible-1": {
      sectionId: "sec-due",
      title: "Guía 1",
      hidden: false,
      publishAt: null,
      notifyStudents: true,
    },
    "courses/c1/hiddenItems/item-visible-2": {
      sectionId: "sec-due",
      title: "Apuntes 1",
      hidden: false,
      publishAt: null,
    },
    "courses/c1/hiddenItems/item-kept-hidden": {
      sectionId: "sec-due",
      title: "Pauta docente",
      hidden: true,
      publishAt: null,
    },
    "courses/c1/hiddenItems/item-future": {
      sectionId: "sec-future",
      title: "Guía 2",
      hidden: false,
      publishAt: null,
    },
  });
  const bucket = new InMemoryBucket();

  const result = await runCoursePageSchedule(db, bucket, now);

  assert.deepEqual(result, { sections: 1, items: 0, purged: 0 });

  const publishedSection = db.getDoc("courses/c1/pageSections/sec-due");
  assert.equal(publishedSection?.hidden, false);
  assert.equal(publishedSection?.publishAt, null);
  assert.equal(publishedSection?.updatedBy, "scheduler");

  const futureSection = db.getDoc("courses/c1/pageSections/sec-future");
  assert.equal(futureSection?.hidden, true);
  assert.equal(futureSection?.publishAt, futureAt);

  for (const itemId of ["item-visible-1", "item-visible-2"]) {
    const moved = db.getDoc(`courses/c1/posts/${itemId}`);
    assert.ok(moved, `Expected ${itemId} to be published into posts`);
    assert.equal(moved.notifyStudents, false);
    assert.equal(moved.hidden, false);
    assert.equal(moved.publishAt, null);
    assert.equal(moved.updatedBy, "scheduler");
    assert.equal(db.getDoc(`courses/c1/hiddenItems/${itemId}`), undefined);
  }

  assert.equal(db.getDoc("courses/c1/posts/item-kept-hidden"), undefined);
  assert.equal(db.getDoc("courses/c1/hiddenItems/item-kept-hidden")?.hidden, true);
  assert.equal(db.getDoc("courses/c1/posts/item-future"), undefined);
  assert.ok(db.getDoc("courses/c1/hiddenItems/item-future"));
});

test("REQ-PAGE-05: section with > 200 items publishes cleanly across multiple transactions under 500 writes each", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const dueAt = Timestamp.fromMillis(now.toMillis() - 120_000);
  const visibleItemCount = 260;

  assert.equal(TX_ITEM_BATCH_LIMIT, 200);

  const seed: Record<string, Record<string, unknown>> = {
    "academicPeriods/2026-2": { status: "abierto" },
    "academicSections/c-large": { periodoId: "2026-2" },
    "courses/c-large/pageSections/sec-big": {
      title: "Repositorio completo",
      hidden: true,
      publishAt: dueAt,
    },
  };

  for (let index = 1; index <= visibleItemCount; index += 1) {
    const id = `item-${String(index).padStart(3, "0")}`;
    seed[`courses/c-large/hiddenItems/${id}`] = {
      sectionId: "sec-big",
      title: `Material ${index}`,
      hidden: false,
      publishAt: null,
    };
  }

  for (const hiddenId of ["item-050-hidden", "item-150-hidden", "item-250-hidden"]) {
    seed[`courses/c-large/hiddenItems/${hiddenId}`] = {
      sectionId: "sec-big",
      title: `Borrador ${hiddenId}`,
      hidden: true,
      publishAt: null,
    };
  }

  const db = new InMemoryFirestore(seed);
  const bucket = new InMemoryBucket();

  const result = await runCoursePageSchedule(db, bucket, now);

  assert.deepEqual(result, { sections: 1, items: 0, purged: 0 });
  assert.ok(
    db.txWriteCounts.length >= 2,
    `Expected multiple transactions for ${visibleItemCount} items, got ${db.txWriteCounts.length}`
  );
  for (const writeCount of db.txWriteCounts) {
    assert.ok(
      writeCount <= MAX_FIRESTORE_TX_WRITES,
      `Transaction wrote ${writeCount} documents, exceeding ${MAX_FIRESTORE_TX_WRITES}`
    );
  }

  const publishedPosts = db.listCollection("courses/c-large/posts");
  assert.equal(publishedPosts.length, visibleItemCount);
  assert.ok(publishedPosts.every((entry) => entry.data.notifyStudents === false));
  assert.ok(publishedPosts.every((entry) => entry.data.hidden === false));

  const remainingHidden = db.listCollection("courses/c-large/hiddenItems");
  assert.deepEqual(
    remainingHidden.map((entry) => entry.id),
    ["item-050-hidden", "item-150-hidden", "item-250-hidden"]
  );

  const section = db.getDoc("courses/c-large/pageSections/sec-big");
  assert.equal(section?.hidden, false);
  assert.equal(section?.publishAt, null);
});

test("REQ-PAGE-05: due items publish to posts in visible sections and stay staged when parent section is still hidden", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const dueAt = Timestamp.fromMillis(now.toMillis() - 30_000);
  const futureAt = Timestamp.fromMillis(now.toMillis() + 3_600_000);

  const db = new InMemoryFirestore({
    "academicPeriods/2026-2": { status: "abierto" },
    "academicSections/c1": { periodoId: "2026-2" },
    "courses/c1/pageSections/sec-open": { title: "Abierta", hidden: false, publishAt: null },
    "courses/c1/pageSections/sec-closed": { title: "Oculta", hidden: true, publishAt: futureAt },
    "courses/c1/hiddenItems/due-open": {
      sectionId: "sec-open",
      title: "Guía lista",
      hidden: true,
      publishAt: dueAt,
    },
    "courses/c1/hiddenItems/due-in-hidden-sec": {
      sectionId: "sec-closed",
      title: "Guía esperando sección",
      hidden: true,
      publishAt: dueAt,
    },
  });
  const bucket = new InMemoryBucket();

  const result = await runCoursePageSchedule(db, bucket, now);

  assert.deepEqual(result, { sections: 0, items: 2, purged: 0 });
  assert.equal(db.getDoc("courses/c1/posts/due-open")?.notifyStudents, false);
  assert.equal(db.getDoc("courses/c1/hiddenItems/due-open"), undefined);

  assert.equal(db.getDoc("courses/c1/posts/due-in-hidden-sec"), undefined);
  const staged = db.getDoc("courses/c1/hiddenItems/due-in-hidden-sec");
  assert.equal(staged?.hidden, false);
  assert.equal(staged?.publishAt, null);
});

test("REQ-PAGE-05: due sections and items in an archived period are NOT published", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const dueAt = Timestamp.fromMillis(now.toMillis() - 60_000);

  const db = new InMemoryFirestore({
    "academicPeriods/2025-1": { status: "archivado" },
    "academicSections/c-arch": { periodoId: "2025-1" },
    "courses/c-arch/pageSections/sec-arch": {
      title: "Unidad archivada",
      hidden: true,
      publishAt: dueAt,
    },
    "courses/c-arch/hiddenItems/item-in-sec": {
      sectionId: "sec-arch",
      title: "Guía en sección archivada",
      hidden: false,
      publishAt: null,
    },
    "courses/c-arch/hiddenItems/item-due": {
      sectionId: "",
      title: "Guía programada en período archivado",
      hidden: true,
      publishAt: dueAt,
    },
  });
  const bucket = new InMemoryBucket();

  const result = await runCoursePageSchedule(db, bucket, now);

  assert.deepEqual(result, { sections: 0, items: 0, purged: 0 });
  assert.equal(db.listCollection("courses/c-arch/posts").length, 0);
  assert.equal(db.getDoc("courses/c-arch/pageSections/sec-arch")?.hidden, true);
  assert.ok(db.getDoc("courses/c-arch/hiddenItems/item-in-sec"));
  assert.ok(db.getDoc("courses/c-arch/hiddenItems/item-due"));
});

test("REQ-PAGE-05, REQ-PAGE-06: failing transaction in one course does not abort other courses or block purgeExpiredTrash", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const dueAt = Timestamp.fromMillis(now.toMillis() - 60_000);
  const expiredAt = Timestamp.fromMillis(now.toMillis() - (RETENTION_DAYS + 1) * DAY_MS);

  const db = new InMemoryFirestore(
    {
      "academicPeriods/2026-2": { status: "abierto" },
      "academicSections/c-broken": { periodoId: "2026-2" },
      "academicSections/c-healthy": { periodoId: "2026-2" },
      "courses/c-broken/pageSections/sec-1": { title: "Rota", hidden: true, publishAt: dueAt },
      "courses/c-broken/hiddenItems/item-broken": {
        sectionId: "",
        title: "No debe abortar otros cursos",
        hidden: true,
        publishAt: dueAt,
      },
      "courses/c-healthy/pageSections/sec-1": { title: "Sana", hidden: true, publishAt: dueAt },
      "courses/c-healthy/hiddenItems/item-in-sec": {
        sectionId: "sec-1",
        title: "Publicada con éxito",
        hidden: false,
        publishAt: null,
      },
      "courses/c-healthy/hiddenItems/item-standalone": {
        sectionId: "",
        title: "Individual publicada",
        hidden: true,
        publishAt: dueAt,
      },
      "courses/c-healthy/trash/expired-1": {
        deletedAt: expiredAt,
        storagePath: "courses/c-healthy/u1/expirado.pdf",
        attachmentPaths: ["courses/c-healthy/u1/expirado.pdf"],
      },
    },
    { failCourseIds: ["c-broken"] }
  );
  const bucket = new InMemoryBucket(["courses/c-healthy/u1/expirado.pdf"]);

  const loggedErrors: string[] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    loggedErrors.push(args.map((entry) => String(entry)).join(" "));
  };

  let result: { sections: number; items: number; purged: number };
  try {
    result = await runCoursePageSchedule(db, bucket, now);
  } finally {
    console.error = originalError;
  }

  assert.deepEqual(result, { sections: 1, items: 1, purged: 1 });
  assert.ok(loggedErrors.some((line) => line.includes("c-broken")));

  assert.equal(db.getDoc("courses/c-healthy/pageSections/sec-1")?.hidden, false);
  assert.ok(db.getDoc("courses/c-healthy/posts/item-in-sec"));
  assert.ok(db.getDoc("courses/c-healthy/posts/item-standalone"));
  assert.equal(db.getDoc("courses/c-healthy/trash/expired-1"), undefined);
  assert.deepEqual(bucket.deletedPaths, ["courses/c-healthy/u1/expirado.pdf"]);

  assert.equal(db.getDoc("courses/c-broken/pageSections/sec-1")?.hidden, true);
  assert.equal(db.listCollection("courses/c-broken/posts").length, 0);
});

test("REQ-PAGE-06: purgeExpiredTrash deletes unreferenced material files, preserves referenced files, and never deletes submissions", async () => {
  const now = Timestamp.fromMillis(1_770_000_000_000);
  const expiredAt = Timestamp.fromMillis(now.toMillis() - (RETENTION_DAYS + 2) * DAY_MS);
  const recentAt = Timestamp.fromMillis(now.toMillis() - 5 * DAY_MS);

  const unreferencedFile = "courses/c1/u1/doc.pdf";
  const postReferencedFile = "courses/c1/u1/shared-post.pdf";
  const hiddenReferencedFile = "courses/c1/u1/shared-hidden.pdf";
  const freshTrashReferencedFile = "courses/c1/u1/shared-trash.pdf";
  const submissionSixSeg = "courses/c1/submissions/eval-1/u2/entrega.pdf";
  const submissionFourSeg = "courses/c1/submissions/entrega.pdf";
  const traversalPath = "courses/c1/../c2/u1/secret.pdf";
  const crossCoursePath = "courses/c2/u1/other.pdf";

  const db = new InMemoryFirestore({
    "courses/c1/posts/p-live": {
      title: "Duplicado activo",
      attachmentPaths: [postReferencedFile],
    },
    "courses/c1/hiddenItems/h-live": {
      title: "Duplicado oculto",
      attachmentPaths: [hiddenReferencedFile],
    },
    "courses/c1/trash/t-recent": {
      deletedAt: recentAt,
      storagePath: freshTrashReferencedFile,
      attachmentPaths: [freshTrashReferencedFile],
    },
    "courses/c1/trash/t-expired-1": {
      deletedAt: expiredAt,
      storagePath: unreferencedFile,
      attachments: [
        { storagePath: postReferencedFile },
        { storagePath: hiddenReferencedFile },
        { storagePath: freshTrashReferencedFile },
      ],
      attachmentPaths: [
        unreferencedFile,
        postReferencedFile,
        hiddenReferencedFile,
        freshTrashReferencedFile,
      ],
    },
    "courses/c1/trash/t-expired-2": {
      deletedAt: expiredAt,
      storagePath: submissionSixSeg,
      attachments: [
        { storagePath: submissionFourSeg },
        { storagePath: traversalPath },
        { storagePath: crossCoursePath },
      ],
      attachmentPaths: [submissionSixSeg, submissionFourSeg, traversalPath, crossCoursePath],
    },
  });

  const bucket = new InMemoryBucket([
    unreferencedFile,
    postReferencedFile,
    hiddenReferencedFile,
    freshTrashReferencedFile,
    submissionSixSeg,
    submissionFourSeg,
    traversalPath,
    crossCoursePath,
  ]);

  const result = await runCoursePageSchedule(db, bucket, now);

  assert.deepEqual(result, { sections: 0, items: 0, purged: 2 });
  assert.equal(db.getDoc("courses/c1/trash/t-expired-1"), undefined);
  assert.equal(db.getDoc("courses/c1/trash/t-expired-2"), undefined);
  assert.ok(db.getDoc("courses/c1/trash/t-recent"), "Non-expired trash entry must remain");

  assert.deepEqual(bucket.deletedPaths, [unreferencedFile]);
  assert.equal(bucket.files.has(unreferencedFile), false);
  assert.equal(bucket.files.has(postReferencedFile), true);
  assert.equal(bucket.files.has(hiddenReferencedFile), true);
  assert.equal(bucket.files.has(freshTrashReferencedFile), true);
  assert.equal(bucket.files.has(submissionSixSeg), true);
  assert.equal(bucket.files.has(submissionFourSeg), true);
  assert.equal(bucket.files.has(traversalPath), true);
  assert.equal(bucket.files.has(crossCoursePath), true);
});
