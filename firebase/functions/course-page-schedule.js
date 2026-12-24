const { FieldValue, Timestamp } = require("firebase-admin/firestore");

const RETENTION_DAYS = 30;
const DUE_LIMIT = 200;
const TX_ITEM_BATCH_LIMIT = 200;
const MAX_SECTION_BATCHES = 50;
const CONCURRENCY = 1;
const MAX_REFERENCE_CHECKS = 8;
const CONTENT_COLLECTIONS = ["posts", "hiddenItems", "trash"];

function attachmentPaths(data) {
  const paths = new Set();
  if (typeof data.storagePath === "string" && data.storagePath) paths.add(data.storagePath);
  if (Array.isArray(data.attachments)) {
    for (const entry of data.attachments) {
      if (entry && typeof entry.storagePath === "string" && entry.storagePath)
        paths.add(entry.storagePath);
    }
  }
  return [...paths];
}

// Implements: REQ-PAGE-06
function isCourseMaterialPath(courseId, storagePath) {
  if (typeof courseId !== "string" || !courseId || typeof storagePath !== "string") return false;
  if (!storagePath.startsWith(`courses/${courseId}/`)) return false;
  if (storagePath.startsWith(`courses/${courseId}/submissions/`)) return false;
  const segments = storagePath.split("/");
  if (segments.length !== 4) return false;
  if (segments[0] !== "courses" || segments[1] !== courseId) return false;
  if (segments[2] === "submissions") return false;
  return segments.every(
    (segment) => Boolean(segment) && segment !== "." && segment !== ".." && !segment.includes("\\")
  );
}

function isDue(value, now) {
  const isTimestamp =
    value instanceof Timestamp ||
    (value !== null && typeof value === "object" && typeof value.toMillis === "function");
  return isTimestamp && value.toMillis() <= now.toMillis();
}

function published() {
  return {
    hidden: false,
    publishAt: null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: "scheduler",
  };
}

async function runBounded(items, limit, worker) {
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index], index);
    }
  }
  const slots = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: slots }, () => next()));
}

// Implements: REQ-CF-05
function shuffled(items) {
  return items
    .map((item) => ({ item, order: Math.random() }))
    .sort((left, right) => left.order - right.order)
    .map(({ item }) => item);
}

async function sectionIsOpen(db, courseId, transaction) {
  const sectionRef = db.collection("academicSections").doc(courseId);
  const section = await (transaction ? transaction.get(sectionRef) : sectionRef.get());
  if (!section.exists) return false;
  const periodId = section.get("periodoId");
  if (typeof periodId !== "string" || !periodId) return false;
  const periodRef = db.collection("academicPeriods").doc(periodId);
  const period = await (transaction ? transaction.get(periodRef) : periodRef.get());
  return period.exists && period.get("status") === "abierto";
}

// Implements: REQ-PAGE-05
async function publishDueSections(db, now, closed) {
  const due = await db
    .collectionGroup("pageSections")
    .where("publishAt", "<=", now)
    .limit(DUE_LIMIT)
    .get();
  let publishedCount = 0;
  await runBounded(shuffled(due.docs), CONCURRENCY, async (section) => {
    const course = section.ref.parent.parent;
    if (!course || closed.has(course.id)) return;
    try {
      let cursor = null;
      let sectionPublished = false;
      for (let batch = 0; batch < MAX_SECTION_BATCHES; batch += 1) {
        let query = course
          .collection("hiddenItems")
          .where("sectionId", "==", section.id)
          .limit(TX_ITEM_BATCH_LIMIT);
        if (cursor && typeof query.startAfter === "function") {
          query = query.startAfter(cursor);
        }
        const members = await query.get();
        const count = typeof members.size === "number" ? members.size : members.docs.length;
        const isFinal = count < TX_ITEM_BATCH_LIMIT;
        const outcome = await db.runTransaction(async (transaction) => {
          if (!(await sectionIsOpen(db, course.id, transaction))) {
            closed.add(course.id);
            return "stop";
          }
          const fresh = await transaction.get(section.ref);
          if (!fresh.exists || !isDue(fresh.get("publishAt"), now)) return "stop";
          const items =
            members.docs.length > 0
              ? await transaction.getAll(...members.docs.map((member) => member.ref))
              : [];
          for (const item of items) {
            if (!item.exists || item.get("hidden") === true) continue;
            transaction.set(course.collection("posts").doc(item.id), {
              ...item.data(),
              ...published(),
              notifyStudents: false,
            });
            transaction.delete(item.ref);
          }
          if (isFinal) {
            transaction.update(section.ref, published());
            return "done";
          }
          return "continue";
        });
        if (outcome === "done") {
          sectionPublished = true;
          break;
        }
        if (outcome === "stop") break;
        cursor = members.docs[members.docs.length - 1] ?? null;
        if (!cursor) break;
      }
      if (sectionPublished) publishedCount += 1;
    } catch (cause) {
      console.error(
        `[course-page-schedule] Error publicando sección ${section.id} en ${course.id}:`,
        cause
      );
    }
  });
  return publishedCount;
}

// Implements: REQ-PAGE-05
async function publishDueItems(db, now, closed) {
  const due = await db
    .collectionGroup("hiddenItems")
    .where("publishAt", "<=", now)
    .limit(DUE_LIMIT)
    .get();
  let publishedCount = 0;
  await runBounded(shuffled(due.docs), CONCURRENCY, async (candidate) => {
    const course = candidate.ref.parent.parent;
    if (!course || closed.has(course.id)) return;
    try {
      const didPublish = await db.runTransaction(async (transaction) => {
        if (!(await sectionIsOpen(db, course.id, transaction))) {
          closed.add(course.id);
          return false;
        }
        const item = await transaction.get(candidate.ref);
        if (!item.exists || !isDue(item.get("publishAt"), now)) return false;
        const sectionId = typeof item.get("sectionId") === "string" ? item.get("sectionId") : "";
        const section = sectionId
          ? await transaction.get(course.collection("pageSections").doc(sectionId))
          : null;
        if (section?.exists && section.get("hidden") === true) {
          transaction.update(item.ref, published());
          return true;
        }
        transaction.set(course.collection("posts").doc(item.id), {
          ...item.data(),
          ...published(),
          notifyStudents: false,
        });
        transaction.delete(item.ref);
        return true;
      });
      if (didPublish) publishedCount += 1;
    } catch (cause) {
      console.error(
        `[course-page-schedule] Error publicando elemento ${candidate.id} en ${course.id}:`,
        cause
      );
    }
  });
  return publishedCount;
}

async function referenced(course, path) {
  const matches = await Promise.all(
    CONTENT_COLLECTIONS.map((name) =>
      course.collection(name).where("attachmentPaths", "array-contains", path).limit(1).get()
    )
  );
  return matches.some((snapshot) => !snapshot.empty);
}

// Implements: REQ-PAGE-06
async function purgeExpiredTrash(db, bucket, now) {
  const cutoff = Timestamp.fromMillis(now.toMillis() - RETENTION_DAYS * 86_400_000);
  const expired = await db
    .collectionGroup("trash")
    .where("deletedAt", "<=", cutoff)
    .limit(DUE_LIMIT)
    .get();
  const filesByCourse = new Map();
  const writer = db.bulkWriter();
  let checks = 0;
  let purged = 0;
  for (const entry of expired.docs) {
    const course = entry.ref.parent.parent;
    if (!course) continue;
    const entryPaths = attachmentPaths(entry.data());

    // Implements: REQ-CF-05
    if (checks > 0 && checks + entryPaths.length > MAX_REFERENCE_CHECKS) break;
    checks += entryPaths.length;
    purged += 1;
    const files = filesByCourse.get(course.path) ?? { course, paths: new Set() };
    for (const path of entryPaths) {
      if (path.startsWith(`courses/${course.id}/`) && isCourseMaterialPath(course.id, path)) {
        files.paths.add(path);
      }
    }
    filesByCourse.set(course.path, files);
    writer.delete(entry.ref);
  }
  await writer.close();
  await runBounded([...filesByCourse.values()], CONCURRENCY, async ({ course, paths }) => {
    for (const path of paths) {
      try {
        if (await referenced(course, path)) continue;
        await bucket.file(path).delete({ ignoreNotFound: true });
      } catch (cause) {
        console.error(
          `[course-page-schedule] Error eliminando archivo expirado ${path} en ${course.id}:`,
          cause
        );
      }
    }
  });
  return purged;
}

// Implements: REQ-PAGE-05, REQ-PAGE-06
async function runCoursePageSchedule(db, bucket, now = Timestamp.now()) {
  const purged = await purgeExpiredTrash(db, bucket, now);
  const closed = new Set();
  const sections = await publishDueSections(db, now, closed);
  const items = await publishDueItems(db, now, closed);
  return { sections, items, purged };
}

module.exports = {
  attachmentPaths,
  isCourseMaterialPath,
  runCoursePageSchedule,
  sectionIsOpen,
  RETENTION_DAYS,
  TX_ITEM_BATCH_LIMIT,
};
