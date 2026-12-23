const { initializeApp } = require("firebase-admin/app");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { setGlobalOptions } = require("firebase-functions/v2");
const { onDocumentCreated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { projectCourseActivity } = require("./activity-projection");
const { runCoursePageSchedule } = require("./course-page-schedule");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { getStorage } = require("firebase-admin/storage");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { authenticationIsActive } = require("./auth-access");
const {
  MAX_CONCURRENT_TRANSACTIONS,
  GradeAuditInputError,
  actorFromAuth,
  canEditSection,
  diffFeedback,
  diffScores,
  groupRowsByTeam,
  mergeReplicatedScores,
  normalizeFeedbackRequest,
  normalizeGradebookRequest,
  normalizeScoreRequest,
  normalizeTeamSubmissionRequest,
  storedFeedbackMap,
  storedGradebook,
  storedScoreMap,
} = require("./grade-audit");
const {
  QuizInputError,
  normalizePublishRequest,
  normalizeQuizRequest,
  scoreQuizAnswers,
} = require("./quiz-engine");

initializeApp();
setGlobalOptions({ region: "southamerica-west1", maxInstances: 50, concurrency: 40 });
const APP_CHECK_OBSERVATION_OPTIONS = { enforceAppCheck: false };

function text(value, fallback, limit) {
  const normalized = typeof value === "string" ? value.trim() : "";
  return (normalized || fallback).slice(0, limit);
}

function callableError(cause) {
  if (cause instanceof HttpsError) return cause;
  if (cause instanceof GradeAuditInputError || cause instanceof QuizInputError) {
    return new HttpsError("invalid-argument", cause.message);
  }
  console.error("[callable] Error inesperado:", cause);
  return new HttpsError("internal", "No fue posible completar la operación.");
}

const CLOSED_SECTION_MESSAGE = "El período de esta sección está cerrado o no está sincronizado.";

async function assertSectionWritable(db, courseId, transaction) {
  const sectionRef = db.collection("academicSections").doc(courseId);
  const section = await (transaction ? transaction.get(sectionRef) : sectionRef.get());
  const periodId = section.exists ? section.get("periodoId") : "";
  const periodRef = periodId ? db.collection("academicPeriods").doc(periodId) : null;
  const period = periodRef
    ? await (transaction ? transaction.get(periodRef) : periodRef.get())
    : null;

  if (!period || !period.exists || period.get("status") !== "abierto") {
    throw new HttpsError("failed-precondition", CLOSED_SECTION_MESSAGE);
  }
}

async function readWritableSectionWith(db, courseId, transaction, refs) {
  const sectionRef = db.collection("academicSections").doc(courseId);
  const section = await transaction.get(sectionRef);
  const periodId = section.exists ? section.get("periodoId") : "";

  if (!periodId) {
    throw new HttpsError("failed-precondition", CLOSED_SECTION_MESSAGE);
  }

  const periodRef = db.collection("academicPeriods").doc(periodId);
  const [period, snapshots] = await Promise.all([
    transaction.get(periodRef),
    refs.length > 0 ? transaction.getAll(...refs) : Promise.resolve([]),
  ]);

  if (!period.exists || period.get("status") !== "abierto") {
    throw new HttpsError("failed-precondition", CLOSED_SECTION_MESSAGE);
  }

  return snapshots;
}

async function loadAuthorizedContext(request, db, courseId, uid, allowOwnerRole) {
  const [[profile, marker, enrollment], sectionError] = await Promise.all([
    db.getAll(
      db.collection("users").doc(uid),
      db.collection("authRevocations").doc(uid),
      db.collection("enrollments").doc(uid).collection("sections").doc(courseId)
    ),
    (async () => {
      try {
        await assertSectionWritable(db, courseId);
        return null;
      } catch (error) {
        return error;
      }
    })(),
  ]);
  const role = profile.exists ? profile.get("role") : "";

  if (
    !authenticationIsActive(
      request.auth,
      marker.exists ? marker.data() : null,
      allowOwnerRole ? role : undefined
    )
  ) {
    throw new HttpsError("unauthenticated", "Vuelve a autenticarte con tu cuenta institucional.");
  }

  if (sectionError) {
    throw sectionError;
  }

  return { profile, role, enrollment };
}

async function authorizedGradeActor(request, db, courseId) {
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión con una cuenta verificada.");
  }

  const actor = actorFromAuth(request.auth);
  const { role, enrollment } = await loadAuthorizedContext(
    request,
    db,
    courseId,
    actor.actorUid,
    true
  );
  const teaches = enrollment.exists && ["teacher", "coordinator"].includes(enrollment.get("role"));
  const enrolled = role === "teacher" && teaches;

  if (!canEditSection(role, enrolled)) {
    throw new HttpsError(
      "permission-denied",
      "No tienes permisos para editar notas en esta sección."
    );
  }

  return actor;
}

/* Estudiante con matrícula activa en una sección abierta. El motivo viaja en el
   mensaje porque el mismo control sirve para rendir y para entregar. */
async function authorizedSectionStudent(
  request,
  db,
  courseId,
  purpose = "rendir este cuestionario"
) {
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión con una cuenta verificada.");
  }

  const { profile, enrollment } = await loadAuthorizedContext(
    request,
    db,
    courseId,
    request.auth.uid,
    false
  );

  if (
    !profile.exists ||
    profile.get("role") !== "student" ||
    !enrollment.exists ||
    enrollment.get("role") !== "student"
  ) {
    throw new HttpsError(
      "permission-denied",
      `Debes estar matriculado como estudiante para ${purpose}.`
    );
  }

  return actorFromAuth(request.auth);
}

async function authorizedQuizPublisher(request, db, courseId) {
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión con una cuenta verificada.");
  }

  const actor = actorFromAuth(request.auth);
  const { role, enrollment } = await loadAuthorizedContext(
    request,
    db,
    courseId,
    actor.actorUid,
    true
  );

  if (role === "owner") return actor;

  if (
    role !== "teacher" ||
    !enrollment.exists ||
    !["teacher", "coordinator"].includes(enrollment.get("role"))
  ) {
    throw new HttpsError(
      "permission-denied",
      "No tienes permisos docentes para publicar cuestionarios en esta sección."
    );
  }

  return actor;
}

function timestampIso(value) {
  return value && typeof value.toDate === "function" ? value.toDate().toISOString() : "";
}

function quizResultDto(value) {
  return {
    quizId: value.quizId,
    userId: value.userId,
    earnedPoints: value.earnedPoints,
    totalPoints: value.totalPoints,
    grade: value.grade,
    corrections: Array.isArray(value.corrections) ? value.corrections : [],
    submittedAt: timestampIso(value.submittedAt),
  };
}

exports.publishQuiz = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const next = normalizePublishRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedQuizPublisher(request, db, next.courseId);
    const courseRef = db.collection("courses").doc(next.courseId);
    const duplicate = await courseRef
      .collection("quizzes")
      .where("gradeItemId", "==", next.gradeItemId)
      .limit(1)
      .get();
    if (!duplicate.empty) {
      throw new HttpsError(
        "failed-precondition",
        "Ese ítem del libro de notas ya está vinculado a otro cuestionario."
      );
    }
    const gradebookRef = courseRef.collection("meta").doc("gradebook");
    const lockRef = courseRef.collection("quizGradeItems").doc(next.gradeItemId);
    const quizRef = courseRef.collection("quizzes").doc();
    const keyRef = courseRef.collection("quizKeys").doc(quizRef.id);
    const catalogRef = courseRef.collection("meta").doc("quizzes");
    await db.runTransaction(async (transaction) => {
      await assertSectionWritable(db, next.courseId, transaction);
      const [gradebook, lock] = await transaction.getAll(gradebookRef, lockRef);
      const items =
        gradebook.exists && Array.isArray(gradebook.get("items")) ? gradebook.get("items") : [];
      if (!items.some((item) => item && item.id === next.gradeItemId)) {
        throw new HttpsError(
          "failed-precondition",
          "El ítem seleccionado ya no existe en el libro de notas."
        );
      }
      if (lock.exists) {
        throw new HttpsError(
          "failed-precondition",
          "Ese ítem del libro de notas ya está vinculado a otro cuestionario."
        );
      }
      const createdAt = FieldValue.serverTimestamp();
      transaction.create(lockRef, {
        quizId: quizRef.id,
        gradeItemId: next.gradeItemId,
        createdAt,
      });
      transaction.create(quizRef, {
        courseId: next.courseId,
        title: next.title,
        description: next.description,
        durationMinutes: next.durationMinutes,
        gradeItemId: next.gradeItemId,
        status: "published",
        questions: next.questions,
        totalPoints: next.totalPoints,
        createdBy: actor.actorUid,
        createdAt,
      });
      // Implements: REQ-QUIZ-03
      transaction.set(
        catalogRef,
        {
          items: {
            [quizRef.id]: {
              title: next.title,
              description: next.description,
              durationMinutes: next.durationMinutes,
              gradeItemId: next.gradeItemId,
              questionCount: next.questions.length,
              createdAt,
            },
          },
        },
        { merge: true }
      );
      transaction.create(keyRef, {
        courseId: next.courseId,
        quizId: quizRef.id,
        answers: next.answers,
        createdBy: actor.actorUid,
        createdAt,
      });
    });
    return { quizId: quizRef.id };
  } catch (cause) {
    throw callableError(cause);
  }
});

exports.startQuizAttempt = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const next = normalizeQuizRequest(request.data);
    const db = getFirestore();
    await authorizedSectionStudent(request, db, next.courseId);
    const quizRef = db
      .collection("courses")
      .doc(next.courseId)
      .collection("quizzes")
      .doc(next.quizId);
    const draftRef = quizRef.collection("drafts").doc(request.auth.uid);
    const resultRef = quizRef.collection("results").doc(request.auth.uid);
    const outcome = await db.runTransaction(async (transaction) => {
      const [quiz, draft, result] = await readWritableSectionWith(db, next.courseId, transaction, [
        quizRef,
        draftRef,
        resultRef,
      ]);
      if (!quiz.exists || quiz.get("status") !== "published") {
        throw new HttpsError("not-found", "El cuestionario no está disponible.");
      }
      if (result.exists) return { status: "submitted", result: quizResultDto(result.data()) };
      if (draft.exists) {
        return {
          status: "active",
          attempt: {
            quizId: next.quizId,
            userId: request.auth.uid,
            answers: draft.get("answers") || {},
            startedAt: timestampIso(draft.get("startedAt")),
            expiresAt: timestampIso(draft.get("expiresAt")),
            submittedAt: null,
          },
        };
      }
      const startedAt = Timestamp.now();
      const durationMinutes = Number(quiz.get("durationMinutes"));
      const expiresAt = Timestamp.fromMillis(startedAt.toMillis() + durationMinutes * 60 * 1000);
      transaction.create(draftRef, {
        courseId: next.courseId,
        quizId: next.quizId,
        userId: request.auth.uid,
        answers: {},
        startedAt,
        expiresAt,
        submittedAt: null,
        updatedAt: startedAt,
      });
      return {
        status: "active",
        attempt: {
          quizId: next.quizId,
          userId: request.auth.uid,
          answers: {},
          startedAt: startedAt.toDate().toISOString(),
          expiresAt: expiresAt.toDate().toISOString(),
          submittedAt: null,
        },
      };
    });
    return outcome;
  } catch (cause) {
    throw callableError(cause);
  }
});

exports.submitQuizAttempt = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const next = normalizeQuizRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedSectionStudent(request, db, next.courseId);
    const quizRef = db
      .collection("courses")
      .doc(next.courseId)
      .collection("quizzes")
      .doc(next.quizId);
    const keyRef = db
      .collection("courses")
      .doc(next.courseId)
      .collection("quizKeys")
      .doc(next.quizId);
    const draftRef = quizRef.collection("drafts").doc(request.auth.uid);
    const resultRef = quizRef.collection("results").doc(request.auth.uid);
    const gradebookRef = db
      .collection("courses")
      .doc(next.courseId)
      .collection("meta")
      .doc("gradebook");
    const gradeRef = db
      .collection("courses")
      .doc(next.courseId)
      .collection("grades")
      .doc(request.auth.uid);
    const result = await db.runTransaction(async (transaction) => {
      const [quiz, key, draft, existingResult, gradebook, grade] = await readWritableSectionWith(
        db,
        next.courseId,
        transaction,
        [quizRef, keyRef, draftRef, resultRef, gradebookRef, gradeRef]
      );
      if (existingResult.exists) return quizResultDto(existingResult.data());
      if (!quiz.exists || quiz.get("status") !== "published") {
        throw new HttpsError("not-found", "El cuestionario no está disponible.");
      }
      if (!key.exists || !draft.exists) {
        throw new HttpsError(
          "failed-precondition",
          "Debes iniciar el cuestionario antes de entregarlo."
        );
      }
      if (draft.get("submittedAt")) {
        throw new HttpsError("failed-precondition", "Este cuestionario ya fue entregado.");
      }
      const gradeItemId = quiz.get("gradeItemId");
      const gradeItems =
        gradebook.exists && Array.isArray(gradebook.get("items")) ? gradebook.get("items") : [];
      if (!gradeItems.some((item) => item && item.id === gradeItemId)) {
        throw new HttpsError(
          "failed-precondition",
          "El cuestionario ya no está vinculado a un ítem válido del libro de notas."
        );
      }
      const scored = scoreQuizAnswers(
        quiz.get("questions"),
        key.get("answers"),
        draft.get("answers") || {}
      );
      const submittedAt = Timestamp.now();
      const resultData = {
        courseId: next.courseId,
        quizId: next.quizId,
        userId: request.auth.uid,
        gradeItemId,
        ...scored,
        submittedAt,
      };
      transaction.create(resultRef, resultData);
      transaction.update(draftRef, { submittedAt, updatedAt: submittedAt });
      const previousScores = storedScoreMap(grade.exists ? grade.get("scores") : {});
      const previousFeedback = storedFeedbackMap(grade.exists ? grade.get("feedback") : {});
      const previousValue = Object.hasOwn(previousScores, gradeItemId)
        ? previousScores[gradeItemId]
        : null;
      transaction.set(gradeRef, {
        uid: request.auth.uid,
        courseId: next.courseId,
        scores: { ...previousScores, [gradeItemId]: scored.grade },
        feedback: previousFeedback,
        updatedBy: actor.actorUid,
        updatedAt: submittedAt,
      });
      if (previousValue !== scored.grade) {
        const auditRef = db.collection("courses").doc(next.courseId).collection("gradeAudit").doc();
        transaction.create(auditRef, {
          targetType: "score",
          source: "quiz",
          courseId: next.courseId,
          quizId: next.quizId,
          studentId: request.auth.uid,
          gradeItemId,
          previousValue,
          newValue: scored.grade,
          ...actor,
          changedAt: submittedAt,
        });
      }
      return quizResultDto(resultData);
    });
    return result;
  } catch (cause) {
    throw callableError(cause);
  }
});

function assertEnrollmentSnapshots(snapshots) {
  if (snapshots.some((snapshot) => !snapshot.exists || snapshot.get("role") !== "student")) {
    throw new HttpsError(
      "failed-precondition",
      "Todas las filas deben pertenecer a estudiantes matriculados en la sección."
    );
  }
}

async function assertStudentsEnrolled(db, courseId, rows, reader = db) {
  if (rows.length === 0) return;

  const refs = rows.map((row) =>
    db.collection("enrollments").doc(row.userId).collection("sections").doc(courseId)
  );
  const snapshots = await reader.getAll(...refs);
  assertEnrollmentSnapshots(snapshots);
}

async function inConcurrentGroups(items, limit, operation) {
  const results = [];
  for (let index = 0; index < items.length; index += limit) {
    results.push(...(await Promise.all(items.slice(index, index + limit).map(operation))));
  }
  return results;
}

/*
  Techo de comprobantes leídos al resolver los equipos de una corrección. Es el
  mismo de la bandeja docente: ninguna sección de la universidad supera esa
  cantidad de entregas por evaluación, y el límite evita que un dato corrupto
  abra una consulta sin fondo.
*/
// Implements: REQ-TEAM-02
const MAX_TEAM_LOOKUP_SUBMISSIONS = 500;
const EVAL_ID_QUERY_BATCH = 30;

/*
  Equipos vigentes de cada evaluación grupal que participa en esta corrección.

  Se cruzan dos fuentes. La nómina publicada en el libro describe la intención
  del docente en la modalidad de equipos fijos; los comprobantes describen quién
  firmó realmente el trabajo, y son los que mandan, porque la nota debe seguir a
  la entrega que se corrigió y no a una lista editada después.

  Si ninguna evaluación involucrada es grupal la función no consulta nada: la
  corrección individual no paga por una funcionalidad que no usa.
*/
// Implements: REQ-TEAM-02
async function teamsByItemFor(db, courseId, gradeItemIds) {
  const teamsByItem = new Map();
  if (gradeItemIds.length === 0) return teamsByItem;

  const gradebook = await db
    .collection("courses")
    .doc(courseId)
    .collection("meta")
    .doc("gradebook")
    .get();
  const stored = gradebook.exists ? storedGradebook(gradebook.data()) : null;
  const requested = new Set(gradeItemIds);
  const teamItems = (stored?.items ?? []).filter(
    (item) => item.submissionMode !== "individual" && requested.has(item.id)
  );
  if (teamItems.length === 0) return teamsByItem;

  for (const item of teamItems) {
    teamsByItem.set(
      item.id,
      (item.teams ?? []).map((team) => [...team.memberIds])
    );
  }

  const ids = teamItems.map((item) => item.id);
  const snapshots = await inConcurrentGroups(chunk(ids, EVAL_ID_QUERY_BATCH), 4, (batch) =>
    db
      .collection("courses")
      .doc(courseId)
      .collection("submissions")
      .where("evalId", "in", batch)
      .limit(MAX_TEAM_LOOKUP_SUBMISSIONS)
      .get()
  );

  for (const snapshot of snapshots) {
    for (const document of snapshot.docs) {
      const evalId = document.get("evalId");
      const memberIds = document.get("memberIds");

      if (!teamsByItem.has(evalId)) continue;

      if (!Array.isArray(memberIds) || memberIds.length < 2) continue;
      const members = memberIds.filter((member) => typeof member === "string" && member);

      if (members.length < 2) continue;
      /* Cada integrante tiene su propia fila con la misma nómina: reemplazar
         todo equipo que comparta gente deja una sola copia por entrega. */
      const memberSet = new Set(members);
      const remaining = teamsByItem
        .get(evalId)
        .filter((team) => !team.some((member) => memberSet.has(member)));
      remaining.push(members);
      teamsByItem.set(evalId, remaining);
    }
  }
  return teamsByItem;
}

// Implements: REQ-AUDIT-01, REQ-AUDIT-02, REQ-AUDIT-04, REQ-AUDIT-06
exports.saveAuditedStudentScores = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const { courseId, rows } = normalizeScoreRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedGradeActor(request, db, courseId);
    /*
      La nota de una evaluación grupal pertenece al equipo, no a quien el docente
      abrió en la bandeja. Se expande antes de escribir y cada equipo viaja en su
      propia transacción: o quedan todos con la misma nota o no queda ninguna, y
      la corrección individual conserva exactamente el camino de siempre porque
      una fila sin equipo forma un grupo de una.
    */
    // Implements: REQ-TEAM-02
    const gradeItemIds = [...new Set(rows.flatMap((row) => Object.keys(row.scores)))];
    const teamsByItem = await teamsByItemFor(db, courseId, gradeItemIds);
    const groups = groupRowsByTeam(rows, teamsByItem);
    await assertStudentsEnrolled(db, courseId, groups.flat());
    const changesByGroup = await inConcurrentGroups(
      groups,
      MAX_CONCURRENT_TRANSACTIONS,
      async (group) =>
        db.runTransaction(async (transaction) => {
          const gradeRefs = group.map((row) =>
            db.collection("courses").doc(courseId).collection("grades").doc(row.userId)
          );
          const snapshots = await readWritableSectionWith(db, courseId, transaction, gradeRefs);
          const pending = [];
          for (const [index, row] of group.entries()) {
            const current = snapshots[index];
            const previousScores = storedScoreMap(current.exists ? current.get("scores") : {});
            const previousFeedback = storedFeedbackMap(
              current.exists ? current.get("feedback") : {}
            );
            /*
              Una fila nacida de la réplica sólo describe las evaluaciones del
              equipo. Escribirla tal cual sobre el expediente reemplazaría el
              libro completo del compañero por esa única nota y la auditoría
              registraría el resto como borrado.
            */
            // Implements: REQ-TEAM-02
            const nextScores = mergeReplicatedScores(previousScores, row);
            const changes = diffScores(previousScores, nextScores);
            if (changes.length === 0) continue;
            const nextFeedback = { ...previousFeedback };
            const feedbackChanges = changes.flatMap((change) => {
              if (change.newValue !== null) return [];
              const feedbackChange = diffFeedback(previousFeedback, change.gradeItemId, null);
              if (!feedbackChange) return [];
              delete nextFeedback[change.gradeItemId];
              return [{ gradeItemId: change.gradeItemId, ...feedbackChange }];
            });
            pending.push({
              row,
              ref: gradeRefs[index],
              nextScores,
              nextFeedback,
              changes,
              feedbackChanges,
            });
          }
          if (pending.length === 0) return 0;
          let changedCount = 0;
          for (const entry of pending) {
            transaction.set(entry.ref, {
              uid: entry.row.userId,
              courseId,
              scores: entry.nextScores,
              feedback: entry.nextFeedback,
              updatedBy: actor.actorUid,
              updatedAt: FieldValue.serverTimestamp(),
            });
            for (const change of entry.changes) {
              const auditRef = db
                .collection("courses")
                .doc(courseId)
                .collection("gradeAudit")
                .doc();
              transaction.create(auditRef, {
                targetType: "score",
                courseId,
                studentId: entry.row.userId,
                ...change,
                ...actor,
                changedAt: FieldValue.serverTimestamp(),
              });
            }
            for (const change of entry.feedbackChanges) {
              const auditRef = db
                .collection("courses")
                .doc(courseId)
                .collection("gradeAudit")
                .doc();
              transaction.create(auditRef, {
                targetType: "feedback",
                courseId,
                studentId: entry.row.userId,
                ...change,
                ...actor,
                changedAt: FieldValue.serverTimestamp(),
              });
            }
            changedCount += entry.changes.length + entry.feedbackChanges.length;
          }
          return changedCount;
        })
    );
    return { changedCount: changesByGroup.reduce((total, count) => total + count, 0) };
  } catch (cause) {
    throw callableError(cause);
  }
});

exports.saveAuditedGradeFeedback = onCall({ ...APP_CHECK_OBSERVATION_OPTIONS }, async (request) => {
  try {
    const next = normalizeFeedbackRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedGradeActor(request, db, next.courseId);
    /*
      La retroalimentación de un trabajo en equipo es una sola y la reciben todos
      sus integrantes: escribirla en un expediente y no en los demás dejaría a
      parte del equipo sin la explicación de su propia nota. La transacción es la
      misma, sólo que ahora abarca al equipo completo.
    */
    // Implements: REQ-TEAM-02, REQ-FEEDBACK-01
    const teamsByItem = await teamsByItemFor(db, next.courseId, [next.gradeItemId]);
    const team = (teamsByItem.get(next.gradeItemId) ?? []).find((members) =>
      members.includes(next.userId)
    );
    const targets = team && team.length > 1 ? team : [next.userId];
    await assertStudentsEnrolled(
      db,
      next.courseId,
      targets.map((userId) => ({ userId }))
    );
    const changedCount = await db.runTransaction(async (transaction) => {
      const gradeRefs = targets.map((userId) =>
        db.collection("courses").doc(next.courseId).collection("grades").doc(userId)
      );
      const snapshots = await readWritableSectionWith(db, next.courseId, transaction, gradeRefs);
      const owner = snapshots[targets.indexOf(next.userId)];
      const ownerScores = storedScoreMap(owner.exists ? owner.get("scores") : {});
      if (!Object.hasOwn(ownerScores, next.gradeItemId)) {
        throw new HttpsError(
          "failed-precondition",
          "La evaluación debe tener una nota oficial antes de recibir retroalimentación."
        );
      }
      const writes = [];
      for (const [index, userId] of targets.entries()) {
        const current = snapshots[index];
        const scores = storedScoreMap(current.exists ? current.get("scores") : {});
        /* Un integrante sin nota oficial todavía no puede recibirla: la regla
           que protege al expediente individual también protege al del equipo. */
        if (!Object.hasOwn(scores, next.gradeItemId)) continue;
        const previousFeedback = storedFeedbackMap(current.exists ? current.get("feedback") : {});
        const change = diffFeedback(previousFeedback, next.gradeItemId, next.feedback);
        if (!change) continue;
        const nextFeedback = { ...previousFeedback };
        if (next.feedback === null) delete nextFeedback[next.gradeItemId];
        else {
          if (
            !Object.hasOwn(nextFeedback, next.gradeItemId) &&
            Object.keys(nextFeedback).length >= 100
          ) {
            throw new GradeAuditInputError("Una fila admite como máximo 100 retroalimentaciones.");
          }
          nextFeedback[next.gradeItemId] = next.feedback;
        }
        writes.push({ userId, ref: gradeRefs[index], nextFeedback, change });
      }
      for (const write of writes) {
        transaction.set(
          write.ref,
          {
            feedback: write.nextFeedback,
            updatedBy: actor.actorUid,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        const auditRef = db.collection("courses").doc(next.courseId).collection("gradeAudit").doc();
        transaction.create(auditRef, {
          targetType: "feedback",
          courseId: next.courseId,
          studentId: write.userId,
          gradeItemId: next.gradeItemId,
          ...write.change,
          ...actor,
          changedAt: FieldValue.serverTimestamp(),
        });
      }
      return writes.length;
    });
    return { changedCount };
  } catch (cause) {
    throw callableError(cause);
  }
});

/*
  Comprobante de una entrega en equipo.

  El archivo ya viajó a la carpeta de quien lo subió, que es la única que las
  reglas de Storage le permiten escribir. Lo que ningún estudiante puede hacer
  desde el cliente es crear el comprobante de sus compañeros: las reglas exigen
  `uid == request.auth.uid` y así debe seguir siendo. Por eso la fila de cada
  integrante la escribe el servidor, y las escribe todas en un mismo lote: el
  equipo entero queda con entrega registrada o no queda ninguna, sin estados
  intermedios en los que la mitad del grupo aparezca como no entregada.
*/
// Implements: REQ-TEAM-02, REQ-TEAM-03, REQ-TEAM-04
exports.registerTeamSubmission = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const next = normalizeTeamSubmissionRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedSectionStudent(
      request,
      db,
      next.courseId,
      "entregar en esta sección"
    );
    if (!next.memberIds.includes(actor.actorUid)) {
      throw new HttpsError(
        "permission-denied",
        "Sólo puedes entregar por un equipo del que formes parte."
      );
    }

    /* La ruta debe apuntar al archivo que este estudiante acaba de subir: sin
       esta comprobación un comprobante podría señalar la entrega de otro. */
    const expectedPrefix = `courses/${next.courseId}/submissions/${next.evalId}/${actor.actorUid}/`;
    const fileSegment = next.storagePath.startsWith(expectedPrefix)
      ? next.storagePath.slice(expectedPrefix.length)
      : "";
    const segments = next.storagePath.split("/");
    if (
      !next.storagePath.startsWith(expectedPrefix) ||
      !fileSegment ||
      fileSegment.includes("/") ||
      fileSegment === "." ||
      fileSegment.includes("..") ||
      segments.length !== 6
    ) {
      throw new HttpsError("permission-denied", "La ruta del archivo no corresponde a tu entrega.");
    }

    await db.runTransaction(async (transaction) => {
      const gradebookRef = db
        .collection("courses")
        .doc(next.courseId)
        .collection("meta")
        .doc("gradebook");
      const enrollmentRefs = next.memberIds.map((userId) =>
        db.collection("enrollments").doc(userId).collection("sections").doc(next.courseId)
      );
      const [gradebook, ...enrollmentSnapshots] = await readWritableSectionWith(
        db,
        next.courseId,
        transaction,
        [gradebookRef, ...enrollmentRefs]
      );
      const item = (gradebook.exists ? storedGradebook(gradebook.data()).items : []).find(
        (candidate) => candidate.id === next.evalId
      );

      if (!item || item.submissionMode === "individual") {
        throw new HttpsError(
          "failed-precondition",
          "Esta evaluación no admite entregas en equipo."
        );
      }

      if (item.submissionMode === "team_fixed") {
        const published = (item.teams ?? []).find((team) =>
          team.memberIds.includes(actor.actorUid)
        );

        if (!published || published.id !== next.teamId) {
          throw new HttpsError(
            "failed-precondition",
            "El equipo indicado no coincide con el que publicó el docente."
          );
        }

        const sameTeam =
          published.memberIds.length === next.memberIds.length &&
          published.memberIds.every((member) => next.memberIds.includes(member));

        if (!sameTeam) {
          throw new HttpsError(
            "failed-precondition",
            "La entrega debe incluir exactamente a los integrantes publicados por el docente."
          );
        }
      }

      assertEnrollmentSnapshots(enrollmentSnapshots);

      const memberRefs = next.memberIds.map((userId) =>
        db
          .collection("courses")
          .doc(next.courseId)
          .collection("submissions")
          .doc(`${next.evalId}_${userId}`)
      );
      const existingReceipts = await transaction.getAll(...memberRefs);
      if (item.submissionMode === "team_free") {
        for (const [index, snapshot] of existingReceipts.entries()) {
          const userId = next.memberIds[index];
          if (userId === actor.actorUid || !snapshot.exists) continue;
          const existingTeamId = snapshot.get("teamId");
          const existingMembers = snapshot.get("memberIds");
          const includesActor =
            Array.isArray(existingMembers) && existingMembers.includes(actor.actorUid);
          if (existingTeamId !== next.teamId || !includesActor) {
            throw new HttpsError(
              "failed-precondition",
              "Uno de los integrantes ya tiene una entrega registrada con otro equipo."
            );
          }
        }
      }

      const createdAt = FieldValue.serverTimestamp();
      for (const [index, userId] of next.memberIds.entries()) {
        transaction.set(memberRefs[index], {
          uid: userId,
          courseId: next.courseId,
          evalId: next.evalId,
          authorName: actor.actorName,
          fileName: next.fileName,
          storagePath: next.storagePath,
          contentType: next.contentType,
          size: next.size,
          sha256: next.sha256,
          submittedBy: actor.actorUid,
          submittedByName: actor.actorName,
          teamId: next.teamId,
          memberIds: next.memberIds,
          createdAt,
        });
      }
    });
    return { memberCount: next.memberIds.length };
  } catch (cause) {
    throw callableError(cause);
  }
});

// Implements: REQ-AUDIT-02, REQ-AUDIT-04, REQ-AUDIT-07
exports.saveAuditedGradebook = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  try {
    const next = normalizeGradebookRequest(request.data);
    const db = getFirestore();
    const actor = await authorizedGradeActor(request, db, next.courseId);
    const changedCount = await db.runTransaction(async (transaction) => {
      const gradebookRef = db
        .collection("courses")
        .doc(next.courseId)
        .collection("meta")
        .doc("gradebook");
      const [current] = await readWritableSectionWith(db, next.courseId, transaction, [
        gradebookRef,
      ]);
      const previousValue = current.exists ? storedGradebook(current.data()) : null;
      const newValue = { items: next.items, exemption: next.exemption };
      if (JSON.stringify(previousValue) === JSON.stringify(newValue)) return 0;
      transaction.set(gradebookRef, {
        courseId: next.courseId,
        ...newValue,
        updatedBy: actor.actorUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const auditRef = db.collection("courses").doc(next.courseId).collection("gradeAudit").doc();
      transaction.create(auditRef, {
        targetType: "gradebook",
        courseId: next.courseId,
        studentId: null,
        previousValue,
        newValue,
        ...actor,
        changedAt: FieldValue.serverTimestamp(),
      });
      return 1;
    });
    return { changedCount };
  } catch (cause) {
    throw callableError(cause);
  }
});

/*
  Envío dirigido por token. El envío anterior iba a un topic
  `course_{id}_students`, y un topic no deja consultar la preferencia de cada
  destinatario: quien apagara los avisos de sección en Configuración los seguiría
  recibiendo. Ahora se resuelve la matrícula activa de la sección, se leen token y
  preferencia en un solo viaje por lote y se envía sólo a los dispositivos que
  quedan autorizados.

  El costo se acota en cada paso: la consulta de matrículas viaja con `select()`
  y no trae campos, los perfiles se piden con `getAll` y máscara de dos campos en
  lugar de un documento por viaje, los lotes van en paralelo, y un token que FCM
  declara muerto se borra en el acto para que la próxima publicación no vuelva a
  pagarlo.
*/
// Implements: REQ-CFG-04
const PROFILE_BATCH = 300;
const MULTICAST_BATCH = 500;
const DEAD_TOKEN_ERRORS = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

function chunk(items, size) {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

/**
 * Devuelve los uid con matrícula activa de estudiante en la sección. Las
 * matrículas retiradas no dejan documento: la proyección las borra en vez de
 * marcarlas, así que basta filtrar por sección y rango.
 */
async function enrolledStudentIds(db, courseId) {
  const snapshot = await db
    .collectionGroup("sections")
    .where("seccionId", "==", courseId)
    .where("role", "==", "student")
    .limit(1000)
    .select()
    .get();
  const ids = [];
  for (const document of snapshot.docs) {
    const uid = document.ref.parent.parent && document.ref.parent.parent.id;
    if (uid) ids.push(uid);
  }
  return ids;
}

/**
 * Token de cada estudiante que no haya apagado el canal de publicaciones de
 * sección. La ausencia de preferencia significa canal activo: una cuenta que
 * nunca abrió Configuración recibe sus avisos igual.
 */
async function authorizedTokens(db, uids, channel) {
  const batches = chunk(uids, PROFILE_BATCH);
  const results = await Promise.all(
    batches.map((batch) =>
      db.getAll(...batch.map((uid) => db.collection("users").doc(uid)), {
        fieldMask: ["fcmToken", "pushChannels"],
      })
    )
  );
  const tokens = new Map();
  for (const snapshot of results.flat()) {
    if (!snapshot.exists) continue;
    const token = snapshot.get("fcmToken");
    if (typeof token !== "string" || !token) continue;
    const channels = snapshot.get("pushChannels");
    if (channels && channels[channel] === false) continue;
    tokens.set(token, snapshot.ref);
  }
  return tokens;
}

/** Borra los tokens que FCM declaró muertos para no reenviarles nunca más. */
async function pruneDeadTokens(db, refsByToken, tokens, responses) {
  const dead = [];
  responses.forEach((response, index) => {
    if (response.success) return;
    const code = response.error && response.error.code;
    if (DEAD_TOKEN_ERRORS.has(code)) dead.push(tokens[index]);
  });
  if (dead.length === 0) return 0;
  const writer = db.bulkWriter();
  for (const token of dead) {
    const ref = refsByToken.get(token);
    if (ref) writer.update(ref, { fcmToken: FieldValue.delete() });
  }
  await writer.close();
  return dead.length;
}

// Implements: REQ-PERF-LOAD-03
exports.projectCoursePostActivity = onDocumentWritten(
  {
    document: "courses/{courseId}/posts/{postId}",
    retry: true,
    maxInstances: 20,
    concurrency: 10,
  },
  async (event) => {
    await projectCourseActivity(getFirestore(), event.params.courseId, event.params.postId);
  }
);

// Implements: REQ-PAGE-05, REQ-PAGE-06
exports.publishScheduledCourseContent = onSchedule(
  {
    schedule: "every 5 minutes",
    timeZone: "America/Santiago",
    retryCount: 0,
    timeoutSeconds: 300,
    maxInstances: 1,
    concurrency: 1,
  },
  async () => {
    const result = await runCoursePageSchedule(getFirestore(), getStorage().bucket());
    console.log(
      `[publishScheduledCourseContent] ${result.sections} secciones, ${result.items} elementos publicados, ${result.purged} entradas purgadas.`
    );
  }
);

exports.notifyStudentsOnCoursePost = onDocumentCreated(
  {
    document: "courses/{courseId}/posts/{postId}",
    maxInstances: 20,
    concurrency: 10,
  },
  async (event) => {
    if (!event.data) return;
    const post = event.data.data();
    if (!post) return;
    if (post.notifyStudents === false) return;
    if (post.placement && post.placement !== "notice") return;
    const courseId = event.params.courseId;
    const postId = event.params.postId;
    const db = getFirestore();

    const uids = await enrolledStudentIds(db, courseId);
    if (uids.length === 0) return;

    const refsByToken = await authorizedTokens(db, uids, "sectionPublications");
    if (refsByToken.size === 0) return;

    const title = text(post.title, "Nuevo material del curso", 100);
    const body = text(post.body, "Tu profesor publicó un aviso o archivo nuevo.", 240);
    const message = {
      data: {
        title,
        body,
        courseId,
        postId,
        kind: text(post.kind, "material", 40),
        target: `course:${courseId}`,
      },
      android: {
        priority: "high",
        notification: {
          channelId: "course_updates",
          sound: "default",
        },
      },
      apns: {
        payload: {
          aps: {
            alert: { title, body },
            sound: "default",
          },
        },
      },
    };

    // Implements: REQ-QA-02, REQ-QA-11
    // Messaging has no emulator: record the local contract without contacting FCM.
    if (process.env.CEOUBB_QA === "1") {
      if (
        process.env.FUNCTIONS_EMULATOR !== "true" ||
        !/^demo-ceoubb-qa(?:-[a-z0-9]+)*$/.test(process.env.GCLOUD_PROJECT ?? "")
      )
        throw new Error("QA_CONFIG_INVALID: FCM capture requires the local demo emulator.");
      await db.collection("_qa_outbox").doc(postId).set({
        provider: "fcm",
        courseId,
        message,
        recipientCount: refsByToken.size,
        deliveryVerified: false,
      });
      return;
    }

    const messaging = getMessaging();
    const batches = chunk([...refsByToken.keys()], MULTICAST_BATCH);
    const outcomes = await Promise.all(
      batches.map(async (tokens) => {
        const result = await messaging.sendEachForMulticast({ ...message, tokens });
        const pruned = await pruneDeadTokens(db, refsByToken, tokens, result.responses);
        return { sent: result.successCount, pruned };
      })
    );

    const sent = outcomes.reduce((total, outcome) => total + outcome.sent, 0);
    const pruned = outcomes.reduce((total, outcome) => total + outcome.pruned, 0);
    console.log(
      `[notifyStudentsOnCoursePost] ${courseId}: ${uids.length} matriculados, ${refsByToken.size} dispositivos autorizados, ${sent} entregados, ${pruned} tokens dados de baja.`
    );
  }
);

// Implements: REQ-PERF-09, REQ-SEC-01, REQ-SEC-13
exports.deleteMyAccount = onCall(APP_CHECK_OBSERVATION_OPTIONS, async (request) => {
  const uid = request.auth && request.auth.uid;
  if (!uid)
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para eliminar tu cuenta.");

  const db = getFirestore();

  // Bloqueo incondicional de eliminación de la cuenta propietaria institucional
  const userProfile = await db.collection("users").doc(uid).get();
  if (userProfile.exists && userProfile.get("role") === "owner") {
    throw new HttpsError("failed-precondition", "La cuenta propietaria no puede eliminarse.");
  }

  // El portal usa DELETE /api/auth/me, que coordina Turso y Firebase.
  throw new HttpsError(
    "failed-precondition",
    "Elimina tu cuenta desde Configuración en el portal para completar la limpieza en ambos sistemas."
  );
});
