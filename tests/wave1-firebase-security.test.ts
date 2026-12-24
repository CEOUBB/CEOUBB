import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { Timestamp } = require("firebase-admin/firestore") as {
  Timestamp: { fromMillis: (ms: number) => { toMillis: () => number } };
};
const { isCourseMaterialPath, runCoursePageSchedule } =
  require("../firebase/functions/course-page-schedule.js") as {
    isCourseMaterialPath: (courseId: unknown, storagePath: unknown) => boolean;
    runCoursePageSchedule: (
      db: unknown,
      bucket: unknown,
      now: { toMillis: () => number }
    ) => Promise<{ sections: number; items: number; purged: number }>;
  };

const read = (relativePath: string) =>
  readFile(new URL(`../${relativePath}`, import.meta.url), "utf8");

// Implements: REQ-PAGE-06
test("isCourseMaterialPath accepts 4-segment course material paths and rejects submissions and traversal", () => {
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/guia.pdf"), true);
  assert.equal(
    isCourseMaterialPath("mat-101-2026-2-s1", "courses/mat-101-2026-2-s1/u1/1_a.pdf"),
    true
  );

  assert.equal(
    isCourseMaterialPath("sec-1", "courses/sec-1/submissions/eval1/uid2/file.pdf"),
    false
  );
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/submissions/file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/../other/file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/./file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/.."), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/."), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/nested/file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1//file.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-2/uid-1/guia.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", "courses/sec-1/uid-1/bad\\name.pdf"), false);
  assert.equal(isCourseMaterialPath("sec-1", ""), false);
  assert.equal(isCourseMaterialPath("sec-1", null), false);
  assert.equal(isCourseMaterialPath("", "courses//uid-1/guia.pdf"), false);
});

// Implements: REQ-PAGE-06
test("purgeExpiredTrash deletes only unreferenced 4-segment course materials and never submissions", async () => {
  const deletedFiles: string[] = [];
  const deletedDocs: string[] = [];

  const emptyQuery = {
    where: () => emptyQuery,
    limit: () => emptyQuery,
    get: async () => ({ empty: true, size: 0, docs: [] }),
  };

  const course = {
    id: "sec-1",
    path: "courses/sec-1",
    collection: () => emptyQuery,
  };

  const trashDoc = {
    ref: {
      path: "courses/sec-1/trash/entry-1",
      parent: { parent: course },
    },
    data: () => ({
      storagePath: "courses/sec-1/submissions/eval1/uid2/entrega.pdf",
      attachments: [
        { storagePath: "courses/sec-1/uid-1/guia.pdf" },
        { storagePath: "courses/sec-1/../other/secret.pdf" },
        { storagePath: "courses/sec-1/submissions/eval1/uid3/otro.pdf" },
      ],
    }),
  };

  const db = {
    collectionGroup: (name: string) => ({
      where: () => ({
        limit: () => ({
          get: async () =>
            name === "trash" ? { size: 1, docs: [trashDoc] } : { size: 0, docs: [] },
        }),
      }),
    }),
    bulkWriter: () => ({
      delete: (ref: { path: string }) => {
        deletedDocs.push(ref.path);
      },
      close: async () => undefined,
    }),
  };

  const bucket = {
    file: (filePath: string) => ({
      delete: async () => {
        deletedFiles.push(filePath);
      },
    }),
  };

  const result = await runCoursePageSchedule(db, bucket, Timestamp.fromMillis(1_760_000_000_000));
  assert.equal(result.purged, 1);
  assert.deepEqual(deletedDocs, ["courses/sec-1/trash/entry-1"]);
  assert.deepEqual(deletedFiles, ["courses/sec-1/uid-1/guia.pdf"]);
});

// Implements: REQ-SEC-02, REQ-PAGE-06, REQ-PAGE-08, REQ-PAGE-13
test("firestore.rules enforces per-section teaching roles, content integrity, and trash path constraints", async () => {
  const rules = await read("firebase/firestore.rules");

  assert.match(
    rules,
    /function hasTeachingRole\(seccionId\) \{\s*return isOwner\(\) \|\| sectionRole\(seccionId\) in \['teacher', 'coordinator'\];\s*\}/
  );
  assert.match(
    rules,
    /function managesSectionContent\(seccionId\) \{\s*let account = role\(\);\s*let section = sectionRole\(seccionId\);\s*return account == 'owner'\s*\|\| account == 'teacher' && isTeacherEmail\(\) && section in \['teacher', 'coordinator', 'assistant'\]\s*\|\| account == 'student' && isStudent\(\) && section == 'assistant';\s*\}/
  );

  const block = (matchPath: string) => {
    const start = rules.indexOf(`match ${matchPath}`);
    assert.ok(start >= 0, `missing match ${matchPath}`);
    return rules.slice(start).split("\n    }")[0];
  };

  assert.match(
    block("/courses/{courseId}/progress/{userId}"),
    /allow read: if isOwner\(\) \|\| teachesSection\(courseId\) && hasTeachingRole\(courseId\)/
  );
  assert.match(
    block("/courses/{courseId}/meta/{documentId}"),
    /allow write: if teachesSection\(courseId\) && validCourse\(courseId\) && hasTeachingRole\(courseId\)/
  );
  assert.match(
    block("/courses/{courseId}/grades/{userId}"),
    /allow read: if isOwner\(\) \|\| teachesSection\(courseId\) && hasTeachingRole\(courseId\)/
  );
  assert.match(
    block("/courses/{courseId}/gradeAudit/{auditId}"),
    /allow read: if teachesSection\(courseId\) && hasTeachingRole\(courseId\)/
  );
  assert.match(
    block("/courses/{courseId}/submissions/{submissionId}"),
    /allow read: if isOwner\(\) \|\| teachesSection\(courseId\) && hasTeachingRole\(courseId\)/
  );

  const validContentStart = rules.indexOf("function validCourseContent(");
  const validContentBlock = rules.slice(
    validContentStart,
    rules.indexOf("\n    }", validContentStart)
  );
  assert.match(validContentBlock, /data\.get\('updatedBy', ''\) == request\.auth\.uid/);
  assert.match(
    validContentBlock,
    /!\('authorId' in data\) \|\| data\.authorId == request\.auth\.uid \|\| data\.get\('trashKind', ''\) != ''/
  );
  assert.match(
    validContentBlock,
    /\(data\.get\('placement', 'page'\) == 'notice' \|\| data\.get\('notifyStudents', false\) == false\)/
  );

  const validTrashStart = rules.indexOf("function validTrashEntry(");
  assert.ok(validTrashStart >= 0, "missing validTrashEntry helper");
  const validTrashBlock = rules.slice(validTrashStart, rules.indexOf("\n    }", validTrashStart));
  assert.match(validTrashBlock, /data\.get\('deletedAt', null\) == request\.time/);
  assert.match(validTrashBlock, /data\.get\('deletedBy', ''\) == request\.auth\.uid/);
  assert.match(validTrashBlock, /submissions/);

  const trashBlock = block("/courses/{courseId}/trash/{entryId}");
  assert.match(trashBlock, /allow create:[^;]+&& validTrashEntry\(courseId\);/);
  assert.match(trashBlock, /allow update:[^;]+&& validTrashEntry\(courseId\);/);

  assert.equal((rules.match(/^\s*allow /gm) ?? []).length, 56);
  assert.equal((rules.match(/validCourse\(courseId\)/g) ?? []).length, 8);
});

// Implements: REQ-SEC-02
test("storage.rules enforces sectionRole inside teachesSection and preserves validCourse count", async () => {
  const rules = await read("firebase/storage.rules");

  assert.match(
    rules,
    /function teachesSection\(seccionId\) \{\s*return isOwner\(\) \|\| isTeacher\(\) && isEnrolled\(seccionId\) && \(sectionRole\(seccionId\) == 'teacher' \|\| sectionRole\(seccionId\) == 'coordinator'\);\s*\}/
  );
  assert.equal((rules.match(/validCourse\(courseId\)/g) ?? []).length, 3);
});

// Implements: REQ-AUDIT-04, REQ-TEAM-02, REQ-PAGE-08
test("functions index enforces section teaching roles, App Check options, team_free receipt protection, and notice-only push", async () => {
  const source = await read("firebase/functions/index.js");

  const gradeActorBlock = source.slice(
    source.indexOf("async function authorizedGradeActor"),
    source.indexOf("async function authorizedSectionStudent")
  );
  assert.match(
    gradeActorBlock,
    /enrollment\.exists && \["teacher", "coordinator"\]\.includes\(enrollment\.get\("role"\)\)/
  );

  assert.match(
    source,
    /exports\.saveAuditedGradeFeedback = onCall\(\{\s*\.\.\.APP_CHECK_OBSERVATION_OPTIONS\s*\}, async \(request\) =>/
  );

  const teamSubmissionBlock = source.slice(
    source.indexOf("exports.registerTeamSubmission"),
    source.indexOf("exports.saveAuditedGradebook")
  );
  assert.match(teamSubmissionBlock, /segments\.length !== 6/);
  assert.match(teamSubmissionBlock, /fileSegment\.includes\("\.\."\)/);
  assert.match(teamSubmissionBlock, /transaction\.getAll\(\.\.\.memberRefs\)/);
  assert.match(teamSubmissionBlock, /item\.submissionMode === "team_free"/);
  assert.match(teamSubmissionBlock, /existingTeamId !== next\.teamId \|\| !includesActor/);
  assert.match(teamSubmissionBlock, /new HttpsError\(\s*"failed-precondition"/);

  const notifyBlock = source.slice(
    source.indexOf("exports.notifyStudentsOnCoursePost"),
    source.indexOf("exports.deleteMyAccount")
  );
  assert.match(notifyBlock, /if \(post\.notifyStudents === false\) return;/);
  assert.match(notifyBlock, /if \(post\.placement && post\.placement !== "notice"\) return;/);
});
