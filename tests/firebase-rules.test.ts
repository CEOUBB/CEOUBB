import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { deleteObject, getBytes, listAll, ref, uploadBytes } from "firebase/storage";

const PROJECT_ID = "demo-ceoubb-rules";
const BUCKET_URL = "gs://" + PROJECT_ID + ".appspot.com";
const OPEN_PERIOD_ID = "2026-2";
const ENROLLED_SECTION_ID = "mat-2026-2-1";
const OTHER_SECTION_ID = "fis-2026-2-1";

const users = {
  student: {
    uid: "student-1",
    email: "student.1@alumnos.ubiobio.cl",
    role: "student",
  },
  otherStudent: {
    uid: "student-2",
    email: "student.2@alumnos.ubiobio.cl",
    role: "student",
  },
  teacher: {
    uid: "teacher-1",
    email: "teacher.1@ubiobio.cl",
    role: "teacher",
  },
  assistant: {
    uid: "assistant-1",
    email: "assistant.1@alumnos.ubiobio.cl",
    role: "student",
  },
  outsider: {
    uid: "outsider-1",
    email: "outsider.1@alumnos.ubiobio.cl",
    role: "student",
  },
  external: {
    uid: "external-1",
    email: "external@example.com",
    role: "student",
  },
  unverified: {
    uid: "unverified-1",
    email: "unverified.1@alumnos.ubiobio.cl",
    role: "student",
  },
} as const;

let testEnvironment: RulesTestEnvironment;

function authenticated(
  user: (typeof users)[keyof typeof users],
  emailVerified = true
): RulesTestContext {
  return testEnvironment.authenticatedContext(user.uid, {
    email: user.email,
    email_verified: emailVerified,
  });
}

async function seedBaseState(): Promise<void> {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    const userWrites = Object.values(users).map((user) =>
      setDoc(doc(database, "users", user.uid), { role: user.role })
    );

    await Promise.all([
      ...userWrites,
      setDoc(doc(database, "academicPeriods", OPEN_PERIOD_ID), { status: "abierto" }),
      setDoc(doc(database, "academicSections", ENROLLED_SECTION_ID), {
        periodoId: OPEN_PERIOD_ID,
      }),
      setDoc(doc(database, "academicSections", OTHER_SECTION_ID), {
        periodoId: OPEN_PERIOD_ID,
      }),
      setDoc(doc(database, "enrollments", users.student.uid, "sections", ENROLLED_SECTION_ID), {
        role: "student",
      }),
      setDoc(
        doc(database, "enrollments", users.otherStudent.uid, "sections", ENROLLED_SECTION_ID),
        { role: "student" }
      ),
      setDoc(doc(database, "enrollments", users.teacher.uid, "sections", ENROLLED_SECTION_ID), {
        role: "teacher",
      }),
      setDoc(doc(database, "enrollments", users.assistant.uid, "sections", ENROLLED_SECTION_ID), {
        role: "assistant",
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "posts", "welcome"), {
        authorId: users.teacher.uid,
        title: "Bienvenida",
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "gradebook"), {
        items: [{ id: "eval-1", name: "Informe", weight: 100, date: "2026-09-04" }],
      }),
      setDoc(doc(database, "courses", OTHER_SECTION_ID, "posts", "private"), {
        authorId: users.teacher.uid,
        title: "Otra sección",
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "classroom"), {
        title: "Álgebra",
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "grades", users.student.uid), {
        uid: users.student.uid,
        scores: { quiz1: 6.2 },
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "grades", users.otherStudent.uid), {
        uid: users.otherStudent.uid,
        scores: { quiz1: 5.8 },
      }),
      setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "submissions", "student-2-report"), {
        uid: users.otherStudent.uid,
      }),
    ]);
  });
}

before(async () => {
  const [firestoreRules, storageRules] = await Promise.all([
    readFile("firebase/firestore.rules", "utf8"),
    readFile("firebase/storage.rules", "utf8"),
  ]);

  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: firestoreRules,
    },
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: storageRules,
    },
  });
});

beforeEach(async () => {
  await Promise.all([testEnvironment.clearFirestore(), testEnvironment.clearStorage()]);
  // clearStorage() del SDK sólo elimina objetos en la raíz, no los prefijos anidados.
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const directory = ref(
      context.storage(BUCKET_URL),
      `courses/${ENROLLED_SECTION_ID}/submissions/eval-1/${users.student.uid}`
    );
    const files = await listAll(directory);
    await Promise.all(files.items.map((file) => deleteObject(file)));
  });
  await seedBaseState();
});

after(async () => {
  await testEnvironment.cleanup();
});

test("REQ-EMU-02: estudiante matriculado usa sólo su sección y su UID", async () => {
  const context = authenticated(users.student);
  const database = context.firestore();
  const storage = context.storage(BUCKET_URL);

  await assertSucceeds(getDoc(doc(database, "courses", ENROLLED_SECTION_ID, "posts", "welcome")));
  await assertFails(getDoc(doc(database, "courses", OTHER_SECTION_ID, "posts", "private")));
  await assertFails(
    setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "submissions", "forged-report"), {
      uid: users.otherStudent.uid,
    })
  );
  await assertSucceeds(
    uploadBytes(
      ref(
        storage,
        "courses/" +
          ENROLLED_SECTION_ID +
          "/submissions/eval-1/" +
          users.student.uid +
          "/report.pdf"
      ),
      new TextEncoder().encode("entrega"),
      { contentType: "application/pdf" }
    )
  );
  await assertFails(
    uploadBytes(
      ref(
        storage,
        "courses/" +
          ENROLLED_SECTION_ID +
          "/submissions/eval-1/" +
          users.otherStudent.uid +
          "/forged.pdf"
      ),
      new TextEncoder().encode("entrega"),
      { contentType: "application/pdf" }
    )
  );
  await assertSucceeds(
    setDoc(
      doc(database, "courses", ENROLLED_SECTION_ID, "submissions", `eval-1_${users.student.uid}`),
      submission()
    )
  );
});

function submission() {
  return {
    uid: users.student.uid,
    courseId: ENROLLED_SECTION_ID,
    evalId: "eval-1",
    evaluation: { id: "eval-1", name: "Informe", weight: 100, date: "2026-09-04" },
    authorName: "Estudiante",
    fileName: "report.pdf",
    contentType: "application/pdf",
    size: 7,
    storagePath: `courses/${ENROLLED_SECTION_ID}/submissions/eval-1/${users.student.uid}/report.pdf`,
    createdAt: serverTimestamp(),
  };
}

test("SEC-02/04: comprobante exige identidad, evaluación y fecha de servidor", async () => {
  const db = authenticated(users.student).firestore();
  const own = doc(db, "courses", ENROLLED_SECTION_ID, "submissions", `eval-1_${users.student.uid}`);
  await assertFails(setDoc(own, { uid: users.student.uid }));
  await assertFails(setDoc(own, { ...submission(), createdAt: Timestamp.fromMillis(1) }));
  await assertFails(
    setDoc(
      doc(db, "courses", ENROLLED_SECTION_ID, "submissions", `eval-1_${users.otherStudent.uid}`),
      submission()
    )
  );
  await assertFails(setDoc(own, { ...submission(), evalId: "missing" }));
  await assertFails(
    setDoc(own, {
      ...submission(),
      storagePath: `courses/${ENROLLED_SECTION_ID}/submissions/eval-1/${users.otherStudent.uid}/report.pdf`,
    })
  );
  await assertSucceeds(setDoc(own, submission()));
  await assertFails(updateDoc(own, { fileName: "nuevo.pdf" }));
  await assertSucceeds(setDoc(own, { ...submission(), fileName: "nuevo.pdf" }));
});

test("SEC-05: retirar matrícula impide leer y borrar entrega y progreso propios", async () => {
  const ctx = authenticated(users.student);
  const receipt = doc(
    ctx.firestore(),
    "courses",
    ENROLLED_SECTION_ID,
    "submissions",
    `eval-1_${users.student.uid}`
  );
  const progress = doc(
    ctx.firestore(),
    "courses",
    ENROLLED_SECTION_ID,
    "progress",
    users.student.uid
  );
  const file = ref(ctx.storage(BUCKET_URL), submission().storagePath);
  await assertSucceeds(setDoc(progress, { uid: users.student.uid }));
  await assertSucceeds(
    uploadBytes(file, new TextEncoder().encode("entrega"), { contentType: "application/pdf" })
  );
  await assertSucceeds(setDoc(receipt, submission()));
  await assertFails(
    uploadBytes(file, new TextEncoder().encode("sustitución"), { contentType: "application/pdf" })
  );
  await assertSucceeds(getBytes(file));
  await testEnvironment.withSecurityRulesDisabled((admin) =>
    deleteDoc(
      doc(admin.firestore(), "enrollments", users.student.uid, "sections", ENROLLED_SECTION_ID)
    )
  );
  for (const target of [receipt, progress]) {
    await assertFails(getDoc(target));
    await assertFails(deleteDoc(target));
  }
  await assertFails(getBytes(file));
  await assertFails(deleteObject(file));
});

test("SEC-02: un comprobante previo no permite cargar contenido posteriormente con su fecha", async () => {
  const ctx = authenticated(users.student);
  await assertSucceeds(
    setDoc(
      doc(
        ctx.firestore(),
        "courses",
        ENROLLED_SECTION_ID,
        "submissions",
        `eval-1_${users.student.uid}`
      ),
      submission()
    )
  );
  await assertFails(
    uploadBytes(
      ref(ctx.storage(BUCKET_URL), submission().storagePath),
      new TextEncoder().encode("tardío"),
      { contentType: "application/pdf" }
    )
  );
});

test("SEC-01: ID token anterior pierde Firestore y Storage, sólo reautenticación restaura acceso", async () => {
  const authTime = Math.floor(Date.now() / 1000) - 10;
  const old = testEnvironment.authenticatedContext(users.student.uid, {
    email: users.student.email,
    email_verified: true,
    auth_time: authTime,
  });
  const filePath = submission().storagePath;
  await assertSucceeds(
    uploadBytes(ref(old.storage(BUCKET_URL), filePath), new TextEncoder().encode("entrega"), {
      contentType: "application/pdf",
    })
  );
  await testEnvironment.withSecurityRulesDisabled((admin) =>
    setDoc(doc(admin.firestore(), "authRevocations", users.student.uid), {
      revokedAt: authTime,
      disabled: false,
    })
  );
  await assertFails(
    getDoc(doc(old.firestore(), "courses", ENROLLED_SECTION_ID, "posts", "welcome"))
  );
  await assertFails(getBytes(ref(old.storage(BUCKET_URL), filePath)));
  await assertFails(
    setDoc(doc(old.firestore(), "authRevocations", users.student.uid), {
      revokedAt: 0,
      disabled: false,
    })
  );
  const fresh = testEnvironment.authenticatedContext(users.student.uid, {
    email: users.student.email,
    email_verified: true,
    auth_time: authTime + 1,
  });
  await assertSucceeds(
    getDoc(doc(fresh.firestore(), "courses", ENROLLED_SECTION_ID, "posts", "welcome"))
  );
  await assertSucceeds(getBytes(ref(fresh.storage(BUCKET_URL), filePath)));
  await testEnvironment.withSecurityRulesDisabled((admin) =>
    setDoc(doc(admin.firestore(), "authRevocations", users.student.uid), {
      revokedAt: authTime,
      disabled: true,
    })
  );
  await assertFails(
    getDoc(doc(fresh.firestore(), "courses", ENROLLED_SECTION_ID, "posts", "welcome"))
  );
  await assertFails(getBytes(ref(fresh.storage(BUCKET_URL), filePath)));
});

test("REQ-EMU-03: docente administra el aula sin escribir notas directamente", async () => {
  const context = authenticated(users.teacher);
  const database = context.firestore();

  await assertSucceeds(
    setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "posts", "teacher-post"), {
      authorId: users.teacher.uid,
      title: "Aviso docente",
    })
  );
  await assertSucceeds(
    updateDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "classroom"), {
      title: "Álgebra actualizada",
    })
  );
  await assertSucceeds(
    getDoc(doc(database, "courses", ENROLLED_SECTION_ID, "grades", users.student.uid))
  );
  await assertFails(
    updateDoc(doc(database, "courses", ENROLLED_SECTION_ID, "grades", users.student.uid), {
      scores: { quiz1: 7 },
    })
  );
  await assertFails(
    setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "gradebook"), {
      items: [],
    })
  );
  await assertFails(
    setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "gradeAudit", "forged"), {
      studentId: users.student.uid,
      targetType: "score",
    })
  );
});

test("REQ-EMU-04: ayudante gestiona contenido sin privilegios docentes", async () => {
  const context = authenticated(users.assistant);
  const database = context.firestore();
  const storage = context.storage(BUCKET_URL);

  await assertSucceeds(
    setDoc(doc(database, "courses", ENROLLED_SECTION_ID, "posts", "assistant-post"), {
      authorId: users.assistant.uid,
      title: "Material de ayudantía",
    })
  );
  await assertSucceeds(
    uploadBytes(
      ref(storage, "courses/" + ENROLLED_SECTION_ID + "/" + users.assistant.uid + "/guia.pdf"),
      new TextEncoder().encode("guía"),
      { contentType: "application/pdf" }
    )
  );
  await assertFails(
    updateDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "classroom"), {
      title: "Cambio indebido",
    })
  );
  await assertFails(
    getDoc(doc(database, "courses", ENROLLED_SECTION_ID, "grades", users.otherStudent.uid))
  );
  await assertFails(
    getDoc(doc(database, "courses", ENROLLED_SECTION_ID, "submissions", "student-2-report"))
  );
});

test("REQ-EMU-05: sesiones ajenas o incompletas reciben rechazo predeterminado", async () => {
  const deniedActors = [
    { context: testEnvironment.unauthenticatedContext(), uid: "anonymous" },
    { context: authenticated(users.outsider), uid: users.outsider.uid },
    { context: authenticated(users.external), uid: users.external.uid },
    { context: authenticated(users.unverified, false), uid: users.unverified.uid },
  ];

  for (const { context, uid } of deniedActors) {
    await assertFails(
      getDoc(doc(context.firestore(), "courses", ENROLLED_SECTION_ID, "posts", "welcome"))
    );
    await assertFails(
      uploadBytes(
        ref(
          context.storage(BUCKET_URL),
          "courses/" + ENROLLED_SECTION_ID + "/submissions/eval-1/" + uid + "/blocked.pdf"
        ),
        new TextEncoder().encode("bloqueado"),
        { contentType: "application/pdf" }
      )
    );
  }
});

// Implements: REQ-SEC-02, REQ-CFG-04
test("REQ-SEC-02: nadie se matricula ni cambia sus canales desde el cliente", async () => {
  for (const user of [users.outsider, users.teacher]) {
    const database = authenticated(user).firestore();
    await assertFails(
      setDoc(doc(database, "enrollments", user.uid, "sections", OTHER_SECTION_ID), {
        role: "student",
      })
    );
    await assertFails(
      setDoc(doc(database, "users", user.uid, "settings", "preferences"), { reducedMotion: true })
    );
    await assertFails(updateDoc(doc(database, "users", user.uid), { pushChannels: {} }));
  }
});

// Implements: REQ-CFG-02
test("REQ-CFG-02: cada usuario sube sólo su propia foto, con formato y tamaño acotados", async () => {
  const upload = (context: RulesTestContext, uid: string, contentType: string, size = 16) =>
    uploadBytes(
      ref(context.storage(BUCKET_URL), `avatars/${uid}/profile.png`),
      new Uint8Array(size),
      { contentType }
    );
  const student = authenticated(users.student);
  await assertSucceeds(upload(student, users.student.uid, "image/png"));
  await assertFails(upload(student, users.otherStudent.uid, "image/png"));
  await assertFails(upload(student, users.student.uid, "image/svg+xml"));
  await assertFails(upload(student, users.student.uid, "image/png", 2 * 1024 * 1024 + 1));
  await assertFails(upload(authenticated(users.external), users.external.uid, "image/png"));
});

function calendarEvent(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    userId,
    title: "Bloque de estudio",
    detail: "Preparación para certamen",
    date: "2026-09-10",
    startTime: "09:00",
    endTime: "10:30",
    courseId: ENROLLED_SECTION_ID,
    kind: "study",
    completed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

test("CAL-01: usuario autenticado puede leer (get y list) sus propios bloques de calendario", async () => {
  const context = authenticated(users.student);
  const database = context.firestore();
  const eventRef = doc(database, "users", users.student.uid, "calendar_events", "event-read");

  await testEnvironment.withSecurityRulesDisabled(async (adminContext) => {
    await setDoc(
      doc(adminContext.firestore(), "users", users.student.uid, "calendar_events", "event-read"),
      calendarEvent(users.student.uid)
    );
  });

  await assertSucceeds(getDoc(eventRef));
  await assertSucceeds(
    getDocs(collection(database, "users", users.student.uid, "calendar_events"))
  );
});

test("CAL-02: usuario autenticado puede crear bloques con kind 'study', 'personal' y 'task'", async () => {
  const context = authenticated(users.student);
  const database = context.firestore();

  for (const kind of ["study", "personal", "task"] as const) {
    const eventRef = doc(database, "users", users.student.uid, "calendar_events", `event-${kind}`);
    await assertSucceeds(setDoc(eventRef, calendarEvent(users.student.uid, { kind })));
  }
});

test("CAL-03: un usuario ajeno NO puede leer ni escribir en el calendario de otro usuario", async () => {
  const targetUid = users.student.uid;
  const otherContext = authenticated(users.otherStudent);
  const otherDatabase = otherContext.firestore();

  await testEnvironment.withSecurityRulesDisabled(async (adminContext) => {
    await setDoc(
      doc(adminContext.firestore(), "users", targetUid, "calendar_events", "target-event"),
      calendarEvent(targetUid)
    );
  });

  const foreignDocRef = doc(otherDatabase, "users", targetUid, "calendar_events", "target-event");
  const foreignColRef = collection(otherDatabase, "users", targetUid, "calendar_events");
  const foreignNewDocRef = doc(
    otherDatabase,
    "users",
    targetUid,
    "calendar_events",
    "injected-event"
  );

  // Lecturas denegadas (get y list)
  await assertFails(getDoc(foreignDocRef));
  await assertFails(getDocs(foreignColRef));

  // Escrituras denegadas (create, update, delete)
  await assertFails(setDoc(foreignNewDocRef, calendarEvent(targetUid)));
  await assertFails(setDoc(foreignNewDocRef, calendarEvent(users.otherStudent.uid)));
  await assertFails(updateDoc(foreignDocRef, { title: "Modificación no autorizada" }));
  await assertFails(deleteDoc(foreignDocRef));
});

test("CAL-04: no se puede crear un bloque con un kind no válido o campos prohibidos", async () => {
  const context = authenticated(users.student);
  const database = context.firestore();

  const invalidKindRef = doc(
    database,
    "users",
    users.student.uid,
    "calendar_events",
    "event-invalid-kind"
  );
  await assertFails(setDoc(invalidKindRef, calendarEvent(users.student.uid, { kind: "invalido" })));
  await assertFails(setDoc(invalidKindRef, calendarEvent(users.student.uid, { kind: "party" })));

  const forbiddenFieldsRef = doc(
    database,
    "users",
    users.student.uid,
    "calendar_events",
    "event-forbidden-fields"
  );
  await assertFails(
    setDoc(forbiddenFieldsRef, calendarEvent(users.student.uid, { isAdmin: true }))
  );
  await assertFails(
    setDoc(forbiddenFieldsRef, calendarEvent(users.student.uid, { role: "admin" }))
  );
  await assertFails(
    setDoc(forbiddenFieldsRef, calendarEvent(users.student.uid, { maliciousPayload: "xyz" }))
  );
});

// Implements: REQ-PAGE-05, REQ-PAGE-06, REQ-PAGE-08, REQ-PAGE-13
test("REQ-PAGE: la página oculta lo reservado al estudiante y deja coeditar al equipo docente", async () => {
  const coTeacher = { uid: "teacher-2", email: "teacher.2@ubiobio.cl", role: "teacher" } as const;
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    const course = (path: string, id: string) =>
      doc(database, "courses", ENROLLED_SECTION_ID, path, id);
    await Promise.all([
      setDoc(doc(database, "users", coTeacher.uid), { role: "teacher" }),
      setDoc(doc(database, "enrollments", coTeacher.uid, "sections", ENROLLED_SECTION_ID), {
        role: "teacher",
      }),
      setDoc(course("pageSections", "visible"), {
        title: "Unidad 1",
        position: 1024,
        hidden: false,
        publishAt: null,
        updatedBy: users.teacher.uid,
      }),
      setDoc(course("pageSections", "reserved"), {
        title: "Pautas",
        position: 2048,
        hidden: true,
        publishAt: null,
        updatedBy: users.teacher.uid,
      }),
      setDoc(course("hiddenItems", "pauta"), {
        authorId: users.teacher.uid,
        title: "Pauta del certamen",
        placement: "page",
        sectionId: "reserved",
      }),
      setDoc(course("trash", "old"), {
        authorId: users.teacher.uid,
        title: "Material retirado",
        trashKind: "item",
      }),
      setDoc(course("posts", "guide"), {
        authorId: users.teacher.uid,
        title: "Guía 1",
        placement: "page",
        sectionId: "visible",
        position: 1024,
      }),
    ]);
  });

  const student = authenticated(users.student).firestore();
  const studentSections = collection(student, "courses", ENROLLED_SECTION_ID, "pageSections");
  await assertSucceeds(getDocs(query(studentSections, where("hidden", "==", false), limit(100))));
  await assertFails(getDocs(query(studentSections, limit(100))));
  await assertFails(getDoc(doc(studentSections, "reserved")));
  await assertFails(getDoc(doc(student, "courses", ENROLLED_SECTION_ID, "hiddenItems", "pauta")));
  await assertFails(getDoc(doc(student, "courses", ENROLLED_SECTION_ID, "trash", "old")));
  await assertFails(
    setDoc(doc(studentSections, "forged"), {
      title: "Sección falsa",
      position: 1,
      hidden: false,
      publishAt: null,
      updatedBy: users.student.uid,
    })
  );
  await assertFails(
    setDoc(doc(student, "courses", ENROLLED_SECTION_ID, "hiddenItems", "forged"), {
      authorId: users.student.uid,
      title: "Contenido falso",
    })
  );

  const coContext = testEnvironment.authenticatedContext(coTeacher.uid, {
    email: coTeacher.email,
    email_verified: true,
  });
  const co = coContext.firestore();
  const guide = doc(co, "courses", ENROLLED_SECTION_ID, "posts", "guide");
  await assertFails(updateDoc(guide, { title: "Cambio sin firma" }));
  await assertFails(updateDoc(guide, { authorId: coTeacher.uid, updatedBy: coTeacher.uid }));
  await assertFails(updateDoc(guide, { secreto: "x", updatedBy: coTeacher.uid }));
  await assertFails(updateDoc(guide, { placement: "otro", updatedBy: coTeacher.uid }));
  await assertSucceeds(updateDoc(guide, { title: "Guía 1 corregida", updatedBy: coTeacher.uid }));
  await assertSucceeds(getDoc(doc(co, "courses", ENROLLED_SECTION_ID, "hiddenItems", "pauta")));
  await assertSucceeds(
    setDoc(doc(co, "courses", ENROLLED_SECTION_ID, "trash", "guide"), {
      authorId: users.teacher.uid,
      title: "Guía 1 corregida",
      placement: "page",
      sectionId: "visible",
      position: 1024,
      trashKind: "item",
      trashedWithSection: "",
      sectionTitle: "Unidad 1",
      deletedAt: serverTimestamp(),
      deletedBy: coTeacher.uid,
      updatedBy: coTeacher.uid,
    })
  );
  await assertSucceeds(deleteDoc(guide));
  await assertFails(
    setDoc(doc(co, "courses", ENROLLED_SECTION_ID, "trash", "unsigned"), {
      authorId: users.teacher.uid,
      title: "Sin firma",
    })
  );
  await assertSucceeds(
    setDoc(
      doc(
        authenticated(users.assistant).firestore(),
        "courses",
        ENROLLED_SECTION_ID,
        "pageSections",
        "lab"
      ),
      {
        title: "Laboratorio",
        position: 3072,
        hidden: false,
        publishAt: null,
        createdBy: users.assistant.uid,
        updatedBy: users.assistant.uid,
      }
    )
  );

  const filePath = `courses/${ENROLLED_SECTION_ID}/${users.teacher.uid}/pauta.pdf`;
  await assertSucceeds(
    uploadBytes(
      ref(authenticated(users.teacher).storage(BUCKET_URL), filePath),
      new TextEncoder().encode("pauta"),
      {
        contentType: "application/pdf",
      }
    )
  );
  await assertFails(deleteObject(ref(authenticated(users.student).storage(BUCKET_URL), filePath)));
  await assertSucceeds(deleteObject(ref(coContext.storage(BUCKET_URL), filePath)));
});

/*
  Firestore corta la evaluación a las 1000 expresiones y responde como si
  faltara permiso. El caso más caro es una cuenta que ya cerró una sesión: cada
  comprobación de identidad consulta además su revocación.
*/
// Implements: REQ-AUTH-08, REQ-PAGE-06, REQ-PAGE-08
for (const [label, user, sectionRole] of [
  ["docente", users.teacher, "teacher"],
  ["coordinador", users.teacher, "coordinator"],
  ["docente que ayuda en otra sección", users.teacher, "assistant"],
  ["ayudante", users.assistant, "assistant"],
] as const) {
  test(`REQ-AUTH-08: ${label} edita todo el contenido después de cerrar una sesión`, async () => {
    const revokedAt = Math.floor(Date.now() / 1000) - 10;
    const colleague = "teacher-2";
    const at = Timestamp.fromMillis(Date.now());
    const directory = `courses/${ENROLLED_SECTION_ID}/${colleague}`;
    const content = {
      authorId: colleague,
      authorName: "Colega",
      authorEmail: "teacher.2@ubiobio.cl",
      courseId: ENROLLED_SECTION_ID,
      title: "t".repeat(300),
      body: "b".repeat(2000),
      kind: "material",
      folder: "Unidad 1",
      dueDate: null,
      fileUrl: "https://ceoubb.com/guia.pdf",
      linkUrl: null,
      fileName: "guia.pdf",
      storagePath: `${directory}/guia.pdf`,
      contentType: "application/pdf",
      fileSize: 1024,
      attachments: Array.from({ length: 6 }, (_, index) => ({ name: `anexo-${index}.pdf` })),
      attachmentPaths: Array.from({ length: 7 }, (_, index) => `${directory}/anexo-${index}.pdf`),
      notifyStudents: false,
      createdAt: at,
      updatedAt: at,
      updatedBy: colleague,
      placement: "page",
      sectionId: "unidad-1",
      position: 1024,
      itemType: "file",
      hidden: true,
      publishAt: at,
    };
    const removal = {
      trashKind: "item",
      trashedWithSection: "unidad-1",
      sectionTitle: "Unidad 1",
      itemCount: 1,
    };
    await testEnvironment.withSecurityRulesDisabled(async (admin) => {
      const database = admin.firestore();
      const entry = (path: string) => doc(database, "courses", ENROLLED_SECTION_ID, path, "ajeno");
      await Promise.all([
        setDoc(doc(database, "authRevocations", user.uid), { revokedAt, disabled: false }),
        setDoc(doc(database, "enrollments", user.uid, "sections", ENROLLED_SECTION_ID), {
          role: sectionRole,
        }),
        setDoc(entry("posts"), content),
        setDoc(entry("hiddenItems"), content),
        setDoc(entry("trash"), { ...content, ...removal, deletedAt: at, deletedBy: colleague }),
      ]);
    });

    const context = (authTime: number) =>
      testEnvironment.authenticatedContext(user.uid, {
        email: user.email,
        email_verified: true,
        auth_time: authTime,
      });
    const entry = (database: ReturnType<RulesTestContext["firestore"]>, path: string, id: string) =>
      doc(database, "courses", ENROLLED_SECTION_ID, path, id);
    const current = context(revokedAt + 1);
    const database = current.firestore();
    const closed = context(revokedAt).firestore();
    const own = { ...content, authorId: user.uid, updatedBy: user.uid };
    const change = { title: "Título corregido", updatedBy: user.uid };

    for (const path of ["posts", "hiddenItems"]) {
      await assertFails(setDoc(entry(closed, path, "propio"), own));
      await assertFails(updateDoc(entry(closed, path, "ajeno"), change));
      await assertSucceeds(setDoc(entry(database, path, "propio"), own));
      await assertSucceeds(updateDoc(entry(database, path, "ajeno"), change));
    }

    const retired = { ...content, ...removal, deletedAt: serverTimestamp() };
    await assertFails(
      setDoc(entry(closed, "trash", "retirado"), {
        ...retired,
        updatedBy: user.uid,
        deletedBy: user.uid,
      })
    );
    await assertSucceeds(
      setDoc(entry(database, "trash", "retirado"), {
        ...retired,
        updatedBy: user.uid,
        deletedBy: user.uid,
      })
    );
    await assertSucceeds(updateDoc(entry(database, "trash", "ajeno"), change));
    await assertSucceeds(
      setDoc(entry(database, "pageSections", "unidad-1"), {
        title: "Unidad 1",
        position: 1024,
        hidden: false,
        publishAt: at,
        createdAt: at,
        createdBy: user.uid,
        updatedAt: at,
        updatedBy: user.uid,
      })
    );

    for (const path of ["posts", "hiddenItems", "trash"]) {
      await assertFails(deleteDoc(entry(closed, path, "ajeno")));
      await assertSucceeds(deleteDoc(entry(database, path, "ajeno")));
    }

    const file = `courses/${ENROLLED_SECTION_ID}/${user.uid}/guia.pdf`;
    const upload = (session: RulesTestContext) =>
      uploadBytes(ref(session.storage(BUCKET_URL), file), new TextEncoder().encode("guía"), {
        contentType: "application/pdf",
      });
    await assertFails(upload(context(revokedAt)));
    await assertSucceeds(upload(current));
    await assertSucceeds(deleteObject(ref(current.storage(BUCKET_URL), file)));
  });
}

// Implements: REQ-AUTH-08
test("REQ-AUTH-08: mensajes, entregas y cuestionarios siguen disponibles después de cerrar una sesión", async () => {
  const revokedAt = Math.floor(Date.now() / 1000) - 10;
  const createdAt = Timestamp.fromMillis(Date.now());
  const course = (database: ReturnType<RulesTestContext["firestore"]>, ...path: string[]) =>
    doc(database, "courses", ENROLLED_SECTION_ID, ...path);
  const thread = {
    courseId: ENROLLED_SECTION_ID,
    studentId: users.student.uid,
    studentName: "Estudiante",
    studentEmail: users.student.email,
    latestBody: "Consulta",
    latestAuthorId: users.student.uid,
    latestAuthorName: "Estudiante",
    createdAt,
    updatedAt: createdAt,
  };
  const draft = {
    courseId: ENROLLED_SECTION_ID,
    quizId: "control-1",
    userId: users.student.uid,
    answers: {},
    startedAt: createdAt,
    expiresAt: Timestamp.fromMillis(Date.now() + 600_000),
    submittedAt: null,
    updatedAt: createdAt,
  };
  await testEnvironment.withSecurityRulesDisabled(async (admin) => {
    const database = admin.firestore();
    await Promise.all([
      ...[users.student, users.teacher].map((user) =>
        setDoc(doc(database, "authRevocations", user.uid), { revokedAt, disabled: false })
      ),
      setDoc(course(database, "messageThreads", users.student.uid), thread),
      setDoc(course(database, "quizzes", "control-1", "drafts", users.student.uid), draft),
    ]);
  });
  const session = (user: (typeof users)[keyof typeof users]) =>
    testEnvironment
      .authenticatedContext(user.uid, {
        email: user.email,
        email_verified: true,
        auth_time: revokedAt + 1,
      })
      .firestore();
  const student = session(users.student);
  const teacher = session(users.teacher);

  await assertSucceeds(
    setDoc(course(student, "submissions", `eval-1_${users.student.uid}`), submission())
  );
  await assertSucceeds(
    setDoc(course(student, "progress", users.student.uid), { uid: users.student.uid })
  );
  await assertSucceeds(
    updateDoc(course(student, "quizzes", "control-1", "drafts", users.student.uid), {
      answers: { q1: "true" },
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(course(teacher, "meta", "live-class"), {
      courseId: ENROLLED_SECTION_ID,
      url: "https://ubiobio.zoom.us/j/123456789",
      provider: "zoom",
      updatedBy: users.teacher.uid,
      updatedAt: serverTimestamp(),
    })
  );

  for (const [database, user] of [
    [student, users.student],
    [teacher, users.teacher],
  ] as const) {
    const batch = writeBatch(database);
    batch.update(course(database, "messageThreads", users.student.uid), {
      latestBody: "Respuesta",
      latestAuthorId: user.uid,
      latestAuthorName: "Autor",
      updatedAt: serverTimestamp(),
    });
    batch.set(course(database, "messageThreads", users.student.uid, "messages", user.uid), {
      courseId: ENROLLED_SECTION_ID,
      threadId: users.student.uid,
      authorId: user.uid,
      authorName: "Autor",
      body: "Respuesta",
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());
  }
});

// Implements: REQ-SEC-02, REQ-ARCH-02
test("REQ-ARCH-02: sin sección, período abierto o pauta registrada no hay escritura", async () => {
  const write = () =>
    setDoc(
      doc(authenticated(users.teacher).firestore(), "courses", ENROLLED_SECTION_ID, "posts", "n"),
      { authorId: users.teacher.uid, title: "Aviso" }
    );
  const upload = () =>
    uploadBytes(
      ref(
        authenticated(users.teacher).storage(BUCKET_URL),
        `courses/${ENROLLED_SECTION_ID}/${users.teacher.uid}/guia.pdf`
      ),
      new TextEncoder().encode("guía"),
      { contentType: "application/pdf" }
    );
  const submit = () =>
    setDoc(
      doc(
        authenticated(users.student).firestore(),
        "courses",
        ENROLLED_SECTION_ID,
        "submissions",
        `eval-1_${users.student.uid}`
      ),
      submission()
    );
  const change = (action: (database: ReturnType<RulesTestContext["firestore"]>) => Promise<void>) =>
    testEnvironment.withSecurityRulesDisabled((admin) => action(admin.firestore()));

  await change((database) =>
    deleteDoc(doc(database, "courses", ENROLLED_SECTION_ID, "meta", "gradebook"))
  );
  await assertFails(submit());
  await change((database) =>
    setDoc(doc(database, "academicPeriods", OPEN_PERIOD_ID), { status: "archivado" })
  );
  await assertFails(write());
  await assertFails(upload());
  await change((database) => deleteDoc(doc(database, "academicPeriods", OPEN_PERIOD_ID)));
  await assertFails(write());
  await assertFails(upload());
  await seedBaseState();
  await change((database) => deleteDoc(doc(database, "academicSections", ENROLLED_SECTION_ID)));
  await assertFails(write());
  await assertFails(upload());
  await assertFails(submit());
});
