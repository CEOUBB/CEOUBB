"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { Bell, Books, CalendarBlank, FolderSimple, House, Stack } from "@phosphor-icons/react";
import {
  isNativeShell,
  useAppVisibility,
  useExternalLinks,
  useHardwareBack,
  useIsMobileApp,
  useStatusBar,
} from "../lib/mobile-bridge";
import { COURSES, partitionAcademicCourses, type Course } from "../lib/courses";
import {
  SEEN_KEY,
  SETTINGS_SCREEN_LABEL,
  navItems,
  navReducer,
  readSeen,
  type Screen,
} from "./portal-types";
import {
  calendarEntries,
  forgetPhoto,
  loadArchivedAcademicSections,
  loadCurrentSession,
  loadEnrolledSectionMemberships,
  type SessionState,
  type User,
} from "../lib/portal-utils";
import {
  announcementCursorKey,
  deriveNotifications,
  firebaseUserId,
  threadCursorKey,
  unreadCommunicationCount,
  unreadCursorKeys,
  type NotificationItem,
} from "../lib/communications.ts";
import { forgetPreferences, useReducedMotionPreference } from "../lib/user-preferences";
import { portalSessionReducer } from "./portal-session";
import { buildCampusUrl, parseCampusUrl, screenAllowed } from "./portal-url";
import { transitionView } from "../lib/view-transition";
import { sectionRoleFor } from "../lib/section-roles";
import type { PaletteItem } from "./command-palette";
import type { MobileTab } from "./mobile-shell";

const DESKTOP_NAV = "(min-width: 901px)";
const BACKGROUND_DETACH_DELAY_MS = 120_000;

// Implements: REQ-PERF-08
function useDelayedBackgroundHide(
  isVisible: boolean,
  delayMs = BACKGROUND_DETACH_DELAY_MS
): boolean {
  const [detached, setDetached] = useState(!isVisible);

  useEffect(() => {
    if (isVisible || detached) return;
    const timer = window.setTimeout(() => {
      setDetached(true);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isVisible, detached, delayMs]);

  if (isVisible && detached) {
    setDetached(false);
  }

  return isVisible || !detached;
}
function subscribeDesktopNav(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_NAV);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const desktopNavSnapshot = () => window.matchMedia(DESKTOP_NAV).matches;
const serverDesktopNav = () => false;

// Implements: REQ-QMD-01
export function usePortalCore(initialSession?: SessionState) {
  const router = useRouter();
  const [sessionState, dispatchSession] = useReducer(portalSessionReducer, {
    user: initialSession !== undefined ? initialSession.user : null,
    checking: initialSession === undefined,
    memberships: initialSession ? initialSession.memberships : [],
    academicSections: initialSession ? initialSession.sections : null,
    archivedNextCursor: initialSession ? initialSession.archivedNextCursor : null,
    archivedLoading: false,
    activity: [],
    gradebooks: [],
    communications: { threads: [], cursors: [] },
    communicationError: "",
  });

  const {
    user,
    checking,
    memberships,
    academicSections,
    archivedNextCursor,
    archivedLoading,
    activity,
    gradebooks,
    communications,
    communicationError,
  } = sessionState;

  const [activitySync, setActivitySync] = useState({ key: "", ready: false, error: "" });
  const [communicationRetry, setCommunicationRetry] = useState(0);
  const retryCommunications = useCallback(() => setCommunicationRetry((value) => value + 1), []);

  const [navState, dispatchNav] = useReducer(navReducer, {
    screen: "courses",
    course: null,
    coursesSheet: false,
    preview: null,
    focusThread: "",
  });
  const { screen, course, preview, coursesSheet, focusThread } = navState;
  const setScreen = useCallback(
    (s: Screen) => transitionView(() => dispatchNav({ type: "SET_SCREEN", screen: s })),
    []
  );
  const setCoursesSheet = useCallback(
    (open: boolean) => dispatchNav({ type: "SET_COURSES_SHEET", open }),
    []
  );
  const setPreview = useCallback(
    (p: Course | null) => dispatchNav({ type: "SET_PREVIEW", preview: p }),
    []
  );
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [seen, setSeen] = useState<Record<string, string>>(() => readSeen());
  const previousView = useRef<string | null>(null);
  const [appliedSession, setAppliedSession] = useState(initialSession);
  const sessionRequests = useRef(0);

  // Implements: REQ-PERF-LOAD-02
  if (initialSession !== undefined && initialSession !== appliedSession) {
    setAppliedSession(initialSession);
    dispatchSession({ type: "LOGOUT" });
    dispatchSession({ type: "SIGN_IN_SESSION", session: initialSession });
    dispatchNav({ type: "LOGOUT" });
    setActivitySync({ key: "", ready: false, error: "" });
    setSearchOpen(false);
    setSeen({});
  }

  useEffect(() => {
    sessionRequests.current += 1;

    return () => {
      sessionRequests.current += 1;
    };
  }, [initialSession, user?.id]);

  const mobile = useIsMobileApp();
  const desktopNav = useSyncExternalStore(
    subscribeDesktopNav,
    desktopNavSnapshot,
    serverDesktopNav
  );
  const sidebarOpen = sidebarPreference ?? (desktopNav && !mobile);
  const sidebarMode = sidebarPreference === null ? "auto" : sidebarOpen ? "open" : "closed";
  const setSidebarOpen = useCallback(
    (value: boolean | ((open: boolean) => boolean)) =>
      setSidebarPreference((previous) =>
        typeof value === "function" ? value(previous ?? (desktopNav && !mobile)) : value
      ),
    [desktopNav, mobile]
  );
  // Implements: REQ-CFG-05
  const prefersReducedMotion = useReducedMotionPreference(user !== null);
  useStatusBar(user !== null ? "canvas" : "hero");
  useExternalLinks();

  const handleHardwareBack = useCallback(() => {
    const dialog = document.querySelector("dialog[open]");
    if (dialog instanceof HTMLDialogElement) {
      dialog.close();
      return true;
    }
    const headerMenu = document.querySelector(".app-header details[open]");
    if (headerMenu instanceof HTMLDetailsElement) {
      headerMenu.open = false;
      return true;
    }
    /*
      Una vista a pantalla completa dentro de una pantalla del portal —hoy el
      estudio de publicación— publica su propio botón de salida. El gesto atrás
      lo activa antes de abandonar la pantalla que la contiene, para que el
      docente no pierda lo que estaba escribiendo.
    */
    // Implements: REQ-CAP-15 REQ-PUB-01
    const nested = document.querySelector<HTMLElement>("[data-hardware-back]");
    if (nested) {
      nested.click();
      return true;
    }
    if (coursesSheet) {
      setCoursesSheet(false);
      return true;
    }
    if (preview) {
      setPreview(null);
      return true;
    }
    if (searchOpen) {
      setSearchOpen(false);
      return true;
    }
    if (sidebarOpen) {
      setSidebarOpen(false);
      return true;
    }
    if (screen !== "courses") {
      setScreen("courses");
      return true;
    }
    return false;
  }, [
    coursesSheet,
    preview,
    searchOpen,
    sidebarOpen,
    screen,
    setCoursesSheet,
    setPreview,
    setScreen,
    setSidebarOpen,
  ]);

  useHardwareBack(handleHardwareBack);

  const refreshCourses = useCallback(async () => {
    const requestVersion = sessionRequests.current;
    const session = await loadCurrentSession();

    if (requestVersion !== sessionRequests.current) return;
    if (session.sections) {
      dispatchSession({ type: "SET_ACADEMIC_SECTIONS", sections: session.sections });
    }
  }, []);

  useEffect(() => {
    if (initialSession !== undefined) return;
    let alive = true;
    const requestVersion = sessionRequests.current;
    loadCurrentSession()
      .then(
        ({
          user: current,
          memberships: currentMemberships,
          sections,
          archivedNextCursor: nextArchivedCursor,
        }) => {
          if (!alive || requestVersion !== sessionRequests.current) return;
          dispatchSession({
            type: "SESSION_LOADED",
            user: current,
            memberships: currentMemberships,
            sections,
            archivedNextCursor: nextArchivedCursor,
          });
        }
      )
      .catch(() => {
        if (!alive || requestVersion !== sessionRequests.current) return;
        dispatchSession({
          type: "SESSION_LOADED",
          user: null,
          memberships: [],
          sections: null,
          archivedNextCursor: null,
        });
      });
    return () => {
      alive = false;
    };
  }, [initialSession]);

  const { current, archived } = useMemo(
    () =>
      academicSections === null
        ? { current: COURSES, archived: [] }
        : partitionAcademicCourses(academicSections),
    [academicSections]
  );
  const courses = current;
  const archivedCourses = archived;
  const sectionIds = useMemo(() => current.map((item) => item.id), [current]);
  const sectionKey = useMemo(() => sectionIds.join(","), [sectionIds]);

  const loadMoreArchived = useCallback(async () => {
    if (!archivedNextCursor || archivedLoading) return;
    const requestVersion = sessionRequests.current;
    dispatchSession({ type: "SET_ARCHIVED_LOADING", loading: true });
    const page = await loadArchivedAcademicSections(archivedNextCursor);

    if (requestVersion !== sessionRequests.current) return;
    dispatchSession({
      type: "APPEND_ARCHIVED_SECTIONS",
      sections: page.sections,
      nextCursor: page.nextCursor,
    });
  }, [archivedLoading, archivedNextCursor]);

  // Implements: REQ-PERF-01, REQ-ASST-01, REQ-ASST-02
  useEffect(() => {
    if (!user || memberships.length > 0) return;
    let alive = true;
    loadEnrolledSectionMemberships().then((currentMemberships) => {
      if (alive && currentMemberships.length > 0) {
        dispatchSession({ type: "SET_MEMBERSHIPS", memberships: currentMemberships });
      }
    });
    return () => {
      alive = false;
    };
  }, [user, memberships.length]);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const isAppVisible = useAppVisibility();
  const subscriptionsActive = useDelayedBackgroundHide(isAppVisible);
  const needsGradebooks = subscriptionsActive && (screen === "calendar" || screen === "courses");

  // Implements: REQ-PERF-08
  useEffect(() => {
    if (!userId || sectionIds.length === 0 || !subscriptionsActive) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    import("../lib/firebase/posts").then(({ watchCourseActivity }) => {
      if (!alive) return;
      unsub = watchCourseActivity(
        sectionIds,
        (act, ready) => {
          if (!alive) return;
          dispatchSession({ type: "SET_ACTIVITY", activity: act });
          setActivitySync((current) => ({
            ...current,
            key: `${userId}:${sectionKey}`,
            ready: ready === true,
          }));
        },
        (error) => {
          if (alive)
            setActivitySync((current) => ({
              ...current,
              key: `${userId}:${sectionKey}`,
              ready: error ? false : current.ready,
              error,
            }));
        }
      );
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, [userId, sectionIds, sectionKey, subscriptionsActive, communicationRetry]);

  // Implements: REQ-PERF-08
  useEffect(() => {
    if (!userId || !userRole || memberships.length === 0 || !subscriptionsActive) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    import("../lib/firebase/communications").then(({ watchCommunications }) => {
      if (!alive) return;
      unsub = watchCommunications(
        memberships,
        userRole,
        (state) => {
          if (!alive) return;
          dispatchSession({
            type: "SET_COMMUNICATIONS",
            communications: state,
          });
        },
        (error) => {
          if (!alive) return;
          dispatchSession({ type: "SET_COMMUNICATION_ERROR", error });
        }
      );
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, [userId, userRole, memberships, subscriptionsActive, communicationRetry]);

  // Implements: REQ-PERF-08
  useEffect(() => {
    if (!userId || sectionIds.length === 0 || !needsGradebooks) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    import("../lib/firebase/grades").then(({ watchGradebooks }) => {
      if (!alive) return;
      unsub = watchGradebooks(
        sectionIds,
        (gb) => {
          if (alive) dispatchSession({ type: "SET_GRADEBOOKS", gradebooks: gb });
        },
        () => {}
      );
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, [userId, sectionIds, needsGradebooks]);

  useEffect(() => {
    if (!userId || !isNativeShell()) return;
    import("../lib/push-notifications").then(({ registerPushNotifications }) => {
      registerPushNotifications().catch(() => {});
    });
  }, [userId]);

  useLayoutEffect(() => {
    if (!user) {
      previousView.current = null;
      return;
    }
    const view = [screen, course?.id ?? ""].join(":");
    if (previousView.current === null) {
      previousView.current = view;
      return;
    }
    if (previousView.current === view) return;
    previousView.current = view;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    document.querySelector<HTMLElement>("#contenido-principal")?.focus({ preventScroll: true });
  }, [course?.id, screen, user]);

  const unreadCommunications = useMemo(
    () =>
      user
        ? unreadCommunicationCount(
            activity,
            communications.threads,
            communications.cursors,
            firebaseUserId(user.id)
          )
        : 0,
    [activity, communications, user]
  );
  // Implements: REQ-NOTIF-02
  const notifications = useMemo(
    () =>
      user
        ? deriveNotifications(
            activity,
            communications.threads,
            communications.cursors,
            firebaseUserId(user.id),
            courses
          )
        : [],
    [activity, communications, courses, user]
  );
  const activityCurrent = activitySync.key === `${user?.id ?? ""}:${sectionKey}`;
  const communicationsReady =
    (sectionIds.length === 0 || (activityCurrent && activitySync.ready)) &&
    (memberships.length === 0 || communications.ready === true);
  const combinedCommunicationError =
    (activityCurrent ? activitySync.error : "") || communicationError;
  const notificationsLoading = !combinedCommunicationError && !communicationsReady;

  const enterCourse = useCallback(
    (next: Course) => {
      const latest = activity.find((item) => item.courseId === next.id)?.createdAt;
      const merged = latest ? { ...seen, [next.id]: latest } : seen;
      try {
        window.localStorage.setItem(SEEN_KEY, JSON.stringify(merged));
      } catch {
        // sin almacenamiento local los avisos se vuelven a marcar como nuevos
      }
      transitionView(() => {
        setSeen(merged);
        dispatchNav({ type: "ENTER_COURSE", course: next });
      });
    },
    [activity, seen]
  );

  const openCourse = useCallback(
    (next: Course) => (mobile ? setPreview(next) : enterCourse(next)),
    [enterCourse, mobile, setPreview]
  );

  const urlHydrated = useRef(false);
  const coursesReady = academicSections !== null;

  // Implements: REQ-NAV-URL-01
  useEffect(() => {
    if (!user || !urlHydrated.current) return;
    const { pathname, search, hash, href } = window.location;

    if (pathname !== "/campus" && pathname !== "/") return;
    const next = buildCampusUrl(href, {
      screen,
      courseId: screen === "course" ? (course?.id ?? null) : null,
    });

    if (next !== `${pathname}${search}${hash}`) window.history.pushState(null, "", next);
  }, [course?.id, screen, user]);

  // Implements: REQ-NAV-URL-01
  useEffect(() => {
    if (!user) {
      urlHydrated.current = false;
      return;
    }

    if (!coursesReady) return;
    const syncFromUrl = () => {
      urlHydrated.current = true;
      const target = parseCampusUrl(window.location.search);
      const match =
        target.screen === "course"
          ? [...courses, ...archivedCourses].find((item) => item.id === target.courseId)
          : undefined;

      if (match) {
        dispatchNav({ type: "ENTER_COURSE", course: match });
        return;
      }

      const allowed = target.screen !== "course" && screenAllowed(target.screen, user.role);
      dispatchNav({ type: "SET_SCREEN", screen: allowed ? target.screen : "courses" });
    };

    if (!urlHydrated.current) syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [archivedCourses, courses, coursesReady, user]);

  const persistRead = useCallback((keys: readonly string[]) => {
    if (keys.length === 0) return;
    void import("../lib/firebase/communications").then(({ markCommunicationRead }) =>
      markCommunicationRead(keys).catch(() => {
        dispatchSession({
          type: "SET_COMMUNICATION_ERROR",
          error: "No se pudo actualizar el estado de lectura.",
        });
      })
    );
  }, []);

  // Implements: REQ-NOTIF-03
  const openNotification = useCallback(
    (item: NotificationItem) => {
      if (item.source === "announcement") {
        persistRead([announcementCursorKey(item.courseId)]);
        const target = courses.find((c) => c.id === item.courseId);
        if (target) enterCourse(target);
        return;
      }
      const threadId = item.threadId ?? "";
      persistRead([threadCursorKey(item.courseId, threadId)]);
      transitionView(() =>
        dispatchNav({ type: "OPEN_THREAD", key: `${item.courseId}:${threadId}` })
      );
    },
    [courses, enterCourse, persistRead]
  );

  // Implements: REQ-NOTIF-04
  const markAllNotifications = useCallback(() => {
    persistRead(unreadCursorKeys(notifications));
  }, [notifications, persistRead]);

  const logout = useCallback(async () => {
    try {
      const results = await Promise.allSettled([
        import("../lib/firebase-client.ts").then(({ signOutOfFirebase }) => signOutOfFirebase()),
        fetch("/api/auth/logout", { method: "POST" }).then((response) => {
          if (!response.ok) throw new Error("No se pudo cerrar la sesión del portal.");
        }),
      ]);

      if (results.some((result) => result.status === "rejected")) {
        throw new Error("No se pudo cerrar la sesión.");
      }

      await import("../lib/firebase/profile.ts")
        .then(({ resetSyncedProfile }) => resetSyncedProfile())
        .catch(() => undefined);
      forgetPhoto();
      forgetPreferences();
      dispatchSession({ type: "LOGOUT" });
      dispatchNav({ type: "LOGOUT" });
      router.refresh();
    } catch {
      const { toast } = await import("../lib/toast.ts");
      toast.error("No se pudo completar el cierre de sesión. Intenta nuevamente.");
    }
  }, [router]);

  const finishSignedInWithSession = useCallback((session: SessionState) => {
    dispatchSession({ type: "SIGN_IN_SESSION", session });
  }, []);

  const finishSignedIn = useCallback(async (signedInUser: User) => {
    dispatchSession({ type: "SET_CHECKING", checking: true });
    const session = await loadCurrentSession();
    dispatchSession({
      type: "SESSION_LOADED",
      user: session.user ?? signedInUser,
      memberships: session.memberships,
      sections: session.sections ?? [],
      archivedNextCursor: session.archivedNextCursor,
    });
  }, []);

  const onPhotoChange = useCallback((photoUrl: string | null) => {
    dispatchSession({ type: "SET_USER_PHOTO", photoUrl: photoUrl ?? undefined });
  }, []);

  const openedCourse = course ?? courses[0] ?? archivedCourses[0] ?? null;
  const openedSectionRole = openedCourse
    ? (openedCourse.sectionRole ?? sectionRoleFor(memberships, openedCourse.id))
    : null;
  const views = useMemo(
    () =>
      user
        ? navItems.filter(
            (item) =>
              (item.key !== "admin" || user.role === "owner") &&
              (item.key !== "teacher" || user.role === "teacher" || user.role === "owner")
          )
        : [],
    [user]
  );
  const context =
    screen === "course" && openedCourse
      ? openedCourse.name
      : screen === "settings"
        ? SETTINGS_SCREEN_LABEL
        : (views.find((item) => item.key === screen)?.label ?? "Área personal");

  const paletteItems: PaletteItem[] = useMemo(
    () => [
      ...views.map(({ key, label, Icon }) => ({
        id: `view-${key}`,
        group: "Ir a",
        label,
        icon: <Icon size={18} />,
        run: () => setScreen(key),
      })),
      ...courses.map((item) => ({
        id: `course-${item.id}`,
        group: "Mis ramos",
        label: item.name,
        hint: item.code,
        tone: item.tone,
        icon: <FolderSimple size={20} weight="fill" />,
        run: () => openCourse(item),
      })),
    ],
    [courses, openCourse, setScreen, views]
  );

  const mobileTabs: MobileTab[] = useMemo(
    () => [
      {
        key: "courses",
        label: "Inicio",
        Icon: House,
        active: screen === "courses",
        onSelect: () => setScreen("courses"),
      },
      {
        key: "list",
        label: "Cursos",
        Icon: Stack,
        active: screen === "course",
        onSelect: () => setCoursesSheet(true),
      },
      {
        key: "notifications",
        label: "Avisos",
        Icon: Bell,
        active: screen === "notifications",
        onSelect: () => setScreen("notifications"),
      },
      {
        key: "calendar",
        label: "Calendario",
        Icon: CalendarBlank,
        active: screen === "calendar",
        onSelect: () => setScreen("calendar"),
      },
      {
        key: "resources",
        label: "Recursos",
        Icon: Books,
        active: screen === "resources",
        onSelect: () => setScreen("resources"),
      },
    ],
    [screen, setCoursesSheet, setScreen]
  );

  const entries = useMemo(
    () => calendarEntries(courses, gradebooks, activity),
    [courses, gradebooks, activity]
  );

  // Implements: REQ-PERF-06
  return useMemo(
    () => ({
      user,
      checking,
      courses,
      archivedCourses,
      archivedNextCursor,
      archivedLoading,
      loadMoreArchived,
      refreshCourses,
      activity,
      gradebooks,
      memberships,
      communications,
      communicationError: combinedCommunicationError,
      communicationsReady,
      retryCommunications,
      screen,
      course,
      preview,
      coursesSheet,
      focusThread,
      setScreen,
      setCoursesSheet,
      setPreview,
      sidebarOpen,
      sidebarMode,
      setSidebarOpen,
      searchOpen,
      setSearchOpen,
      seen,
      mobile,
      prefersReducedMotion,
      notifications,
      notificationsLoading,
      unreadCommunications,
      enterCourse,
      openCourse,
      openNotification,
      markAllNotifications,
      logout,
      finishSignedIn,
      finishSignedInWithSession,
      onPhotoChange,
      openedCourse,
      openedSectionRole,
      context,
      paletteItems,
      mobileTabs,
      entries,
    }),
    [
      user,
      checking,
      courses,
      archivedCourses,
      archivedNextCursor,
      archivedLoading,
      loadMoreArchived,
      refreshCourses,
      activity,
      gradebooks,
      memberships,
      communications,
      combinedCommunicationError,
      communicationsReady,
      retryCommunications,
      screen,
      course,
      preview,
      coursesSheet,
      focusThread,
      setScreen,
      setCoursesSheet,
      setPreview,
      sidebarOpen,
      sidebarMode,
      setSidebarOpen,
      searchOpen,
      setSearchOpen,
      seen,
      mobile,
      prefersReducedMotion,
      notifications,
      notificationsLoading,
      unreadCommunications,
      enterCourse,
      openCourse,
      openNotification,
      markAllNotifications,
      logout,
      finishSignedIn,
      finishSignedInWithSession,
      onPhotoChange,
      openedCourse,
      openedSectionRole,
      context,
      paletteItems,
      mobileTabs,
      entries,
    ]
  );
}
