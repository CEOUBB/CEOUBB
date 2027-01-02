"use client";

import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Bell,
  CaretDown,
  ChalkboardTeacher,
  FolderSimple,
  Gear,
  Lifebuoy,
  MagnifyingGlass,
  PlugsConnected,
  SidebarSimple,
  SignOut,
} from "@phosphor-icons/react";
import type { Course } from "../lib/courses";
import {
  calendarEntries,
  firstName,
  getSantiagoDateISO,
  roleLabel,
  type User,
} from "../lib/portal-utils";
import { subscribeClock } from "../lib/hooks/use-clock";
import { afterExit, useNavigationTarget } from "../lib/view-transition";
import { longDate } from "./views/calendar/calendar-constants";
import { navItems, type Screen } from "./portal-types";
import { screenAllowed } from "./portal-url";
import type { CourseActivity, CourseGradebook } from "../lib/firebase-classroom-client";
import type { CommunicationReadCursor, MessageThreadSummary } from "../lib/communications.ts";
import type { ManagedCourse } from "../lib/course-management";
import { Avatar } from "./portal-ui";
import { ViewErrorBoundary } from "./components/ViewErrorBoundary";
import { NotificationList } from "./notification-panel";
import type { NotificationItem } from "../lib/communications.ts";
import { SiteFooter } from "./site-footer";
import { CoursesDashboard } from "./views/CoursesDashboard";
import type { SectionMembership, SectionRole } from "../lib/section-roles";

const loadNotificationsDrawer = () =>
  import("./portal-notifications-drawer").then((module) => ({
    default: module.MobileNotificationsDrawer,
  }));
const loadCommandPalette = () =>
  import("./command-palette").then((module) => ({ default: module.CommandPalette }));
const loadCoursesSheet = () =>
  import("./portal-sheets").then((module) => ({ default: module.MobileCoursesSheet }));

const MobileNotificationsDrawer = lazy(loadNotificationsDrawer);
export const CommandPalette = lazy(loadCommandPalette);
export const MobileCoursesSheet = lazy(loadCoursesSheet);

import {
  AdeccaSkeleton,
  AdminSkeleton,
  CalendarSkeleton,
  ClassroomSkeleton,
  CommunicationsSkeleton,
  ResourcesSkeleton,
  SettingsSkeleton,
  TeacherCoursesSkeleton,
} from "./views/ViewSkeletons";

const loadCalendar = () =>
  import("./views/calendar/CalendarView").then((module) => ({ default: module.CalendarView }));
const loadResources = () =>
  import("./views/resources/ResourcesView").then((module) => ({ default: module.ResourcesView }));
const loadCommunications = () =>
  import("./views/CommunicationsCenter").then((module) => ({
    default: module.CommunicationsCenter,
  }));
const loadClassroom = () => import("./Classroom");

const CalendarView = lazy(loadCalendar);
const ResourcesView = lazy(loadResources);
const CommunicationsCenter = lazy(loadCommunications);
const Classroom = lazy(loadClassroom);
const AdeccaView = lazy(() =>
  import("./views/adecca/AdeccaView").then((module) => ({ default: module.AdeccaView }))
);
const AdminView = lazy(() =>
  import("./views/AdminView").then((module) => ({ default: module.AdminView }))
);
const TeacherCoursesView = lazy(() =>
  import("./views/TeacherCoursesView").then((module) => ({
    default: module.TeacherCoursesView,
  }))
);
const SettingsView = lazy(() =>
  import("./views/SettingsView").then((module) => ({ default: module.SettingsView }))
);

// Implements: REQ-PERF-NAV-02
export async function preloadViews() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };

  if (connection?.saveData) return;

  for (const load of [
    loadClassroom,
    loadCalendar,
    loadCommunications,
    loadResources,
    loadCommandPalette,
    loadCoursesSheet,
    loadNotificationsDrawer,
  ])
    await load();
}

const FOCUSABLE_POPOVER_ITEMS = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const subscribeShortcut = () => () => {};
const shortcutSnapshot = () => (/mac|iphone|ipad/i.test(navigator.userAgent) ? "⌘K" : "Ctrl K");
const shortcutServerSnapshot = () => "Ctrl K";

/*
  Un solo descarte para los dos desplegables del header: cierre por puntero
  fuera, cierre con `Escape` devolviendo el foco al disparador, y ciclado de
  `Tab` dentro del contenido abierto para que el teclado no se escape a la
  vista que quedó detrás.
*/
// Implements: REQ-NOTIF-08 REQ-CFG-01
function useDismissablePopovers(
  first: React.RefObject<HTMLDetailsElement | null>,
  second: React.RefObject<HTMLDetailsElement | null>
) {
  useEffect(() => {
    const menus = [first, second];
    const openMenu = () => menus.map((ref) => ref.current).find((menu) => menu?.open);

    const close = (menu: HTMLDetailsElement) => {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (target.closest?.(".notification-popover")) return;
      for (const ref of menus) {
        const menu = ref.current;
        if (menu?.open && !menu.contains(target)) menu.open = false;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const menu = openMenu();
      if (!menu) return;
      if (event.key === "Escape") {
        close(menu);
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...menu.querySelectorAll<HTMLElement>(FOCUSABLE_POPOVER_ITEMS)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === menu.querySelector("summary"))) {
        event.preventDefault();
        last.focus();
        return;
      }
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [first, second]);
}

function HeaderDate() {
  const today = useSyncExternalStore(subscribeClock, getSantiagoDateISO, () => "");
  return (
    <time className="header-date" dateTime={today || undefined}>
      {today && longDate(today)}
    </time>
  );
}

export const PortalHeader = memo(function PortalHeader({
  showDate,
  sidebarOpen,
  user,
  onLogout,
  onHome,
  onCommunications,
  onSettings,
  onManageCourses,
  onAdministration,
  onAdecca,
  onSearch,
  onOpenNotification,
  onMarkAllNotifications,
  notifications,
  notificationsLoading,
  unreadCommunications,
  mobile,
  toggleSidebar,
}: {
  showDate: boolean;
  sidebarOpen: boolean;
  user: User;
  onLogout: () => void;
  onHome: () => void;
  onCommunications: () => void;
  onSettings: () => void;
  onManageCourses?: () => void;
  onAdministration?: () => void;
  onAdecca?: () => void;
  onSearch: () => void;
  onOpenNotification: (item: NotificationItem) => void;
  onMarkAllNotifications: () => void;
  notifications: readonly NotificationItem[];
  notificationsLoading: boolean;
  unreadCommunications: number;
  mobile: boolean;
  toggleSidebar: () => void;
}) {
  // Implements: REQ-PERF-LOAD-02
  const shortcut = useSyncExternalStore(
    subscribeShortcut,
    shortcutSnapshot,
    shortcutServerSnapshot
  );
  const account = useRef<HTMLDetailsElement>(null);
  const notificationsMenu = useRef<HTMLDetailsElement>(null);
  const notificationsPanel = useRef<HTMLDivElement>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsMounted, setNotificationsMounted] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useDismissablePopovers(account, notificationsMenu);

  const menuOpen = notificationsOpen || accountOpen;

  useEffect(() => {
    const main = document.getElementById("contenido-principal");

    if (!main) return;
    main.inert = menuOpen;
    return () => {
      main.inert = false;
    };
  }, [menuOpen]);

  const closeNotifications = useCallback(() => {
    const menu = notificationsMenu.current;
    if (menu) menu.open = false;
  }, []);

  const closeAccount = useCallback(() => {
    const menu = account.current;
    if (menu) menu.open = false;
  }, []);

  const handleNotificationsToggle = () => {
    const open = notificationsMenu.current?.open ?? false;
    setNotificationsOpen(open);

    if (open) {
      setNotificationsMounted(true);
      return;
    }

    if (!notificationsPanel.current) return;
    afterExit(notificationsPanel.current, () => {
      if (!notificationsMenu.current?.open) setNotificationsMounted(false);
    });
  };

  const notificationContent = notificationsMounted ? (
    <NotificationList
      items={notifications}
      loading={notificationsLoading}
      onMarkAll={onMarkAllNotifications}
      onOpen={(item) => {
        closeNotifications();
        onOpenNotification(item);
      }}
      onSeeAll={() => {
        closeNotifications();
        onCommunications();
      }}
    />
  ) : null;

  return (
    <header className="app-header" data-menu-open={menuOpen ? "true" : undefined}>
      <button
        aria-controls="portal-sidebar"
        aria-expanded={sidebarOpen}
        aria-label={sidebarOpen ? "Cerrar el menú" : "Abrir el menú"}
        className="icon-button menu-button"
        onClick={toggleSidebar}
        type="button"
      >
        <SidebarSimple size={21} weight={sidebarOpen ? "fill" : "regular"} aria-hidden="true" />
      </button>
      <button
        aria-label="Centro de Estudio UBB, ir al inicio"
        className="app-brand"
        onClick={onHome}
        type="button"
      >
        <Image
          src="/brand/access/ubb-shield-header.webp"
          alt=""
          aria-hidden="true"
          width={84}
          height={129}
          unoptimized
        />
        <strong>Centro de Estudio UBB</strong>
      </button>
      {showDate && <HeaderDate />}
      {/* El rótulo se oculta en pantallas angostas: el nombre accesible tiene que sobrevivir a eso. */}
      <button
        aria-keyshortcuts="Control+K Meta+K"
        aria-label="Buscar ramos y vistas"
        className="header-search"
        onClick={onSearch}
        type="button"
      >
        <MagnifyingGlass size={17} aria-hidden="true" />
        <span aria-hidden="true">Buscar ramos y vistas</span>
        <kbd aria-hidden="true">{shortcut}</kbd>
      </button>
      <div className="header-actions">
        <details
          className="notifications-menu"
          data-requirement="Implements: REQ-NOTIF-01 REQ-NOTIF-08 REQ-COMM-02 REQ-COMM-08"
          onToggle={handleNotificationsToggle}
          ref={notificationsMenu}
        >
          <summary
            aria-expanded={notificationsOpen}
            aria-haspopup="menu"
            aria-label={`Notificaciones${unreadCommunications > 0 ? `, ${unreadCommunications} sin leer` : ""}`}
            className="header-notifications"
          >
            <Bell
              aria-hidden="true"
              size={20}
              weight={unreadCommunications > 0 ? "fill" : "regular"}
            />
            {unreadCommunications > 0 && (
              <span className="header-notification-count num" key={unreadCommunications}>
                {unreadCommunications > 99 ? "99+" : unreadCommunications}
              </span>
            )}
          </summary>
          {notificationsMounted && !mobile && (
            <div
              aria-labelledby="notification-panel-title"
              className="notification-popover"
              ref={notificationsPanel}
              role="group"
            >
              {notificationContent}
            </div>
          )}
        </details>
        {mobile && notificationsMounted && (
          <Suspense fallback={null}>
            <MobileNotificationsDrawer onClose={closeNotifications} open={notificationsOpen}>
              {notificationContent}
            </MobileNotificationsDrawer>
          </Suspense>
        )}
        <details
          className="account-menu"
          onToggle={(event) => setAccountOpen(event.currentTarget.open)}
          ref={account}
        >
          <summary aria-haspopup="menu" aria-label={`Cuenta de ${user.name}`}>
            <Avatar email={user.email} name={user.name} photoUrl={user.photoUrl} />
            <span className="account-copy">
              <strong>{firstName(user.name)}</strong>
            </span>
            <CaretDown className="account-caret" size={13} weight="bold" aria-hidden="true" />
          </summary>
          <div className="account-popover">
            <strong>{user.name}</strong>
            <span>{roleLabel(user.role)}</span>
            <span>{user.email}</span>
            {onManageCourses && (
              <button
                onClick={() => {
                  closeAccount();
                  onManageCourses();
                }}
                type="button"
              >
                <ChalkboardTeacher aria-hidden="true" size={16} /> Administrar ramos
              </button>
            )}
            {onAdministration && (
              <button
                onClick={() => {
                  closeAccount();
                  onAdministration();
                }}
                type="button"
              >
                <Gear aria-hidden="true" size={16} /> Administración
              </button>
            )}
            {onAdecca && (
              <button
                data-requirement="Implements: REQ-ADECCA-30"
                onClick={() => {
                  closeAccount();
                  onAdecca();
                }}
                type="button"
              >
                <PlugsConnected aria-hidden="true" size={16} /> ADECCA
              </button>
            )}
            <button
              data-requirement="Implements: REQ-CFG-01"
              onClick={() => {
                closeAccount();
                onSettings();
              }}
              type="button"
            >
              <Gear aria-hidden="true" size={16} />
              Configuración
            </button>
            <button onClick={onLogout} type="button">
              <SignOut aria-hidden="true" size={16} />
              Cerrar sesión
            </button>
          </div>
        </details>
      </div>
    </header>
  );
});

export const PortalSidebar = memo(function PortalSidebar({
  open,
  screen,
  courses,
  openCourseId,
  user,
  setScreen,
  openCourse,
}: {
  open: boolean;
  screen: Screen;
  courses: Course[];
  openCourseId?: string;
  user: User;
  setScreen: (screen: Screen) => void;
  openCourse: (course: Course) => void;
}) {
  const coursesByName = Map.groupBy(courses, (course) => course.name);
  const [target, navigateTo] = useNavigationTarget(
    screen === "course" ? (openCourseId ?? "") : screen
  );
  const views = navItems.filter((item) => screenAllowed(item.key, user.role));
  return (
    // Con el menú plegado el panel sigue en el DOM para animar: `inert` lo saca del foco y del lector.
    <aside className="app-sidebar" id="portal-sidebar" inert={!open ? true : undefined}>
      <nav aria-label="Navegación principal" className="side-nav">
        {views.map(({ key, label, Icon }) => {
          const active = target === key;
          return (
            <button
              aria-current={active ? "page" : undefined}
              className={active ? "side-item active" : "side-item"}
              key={key}
              onClick={() => navigateTo(key, () => setScreen(key))}
              type="button"
            >
              <span aria-hidden="true" className="side-icon">
                <Icon size={20} weight={active ? "fill" : "regular"} />
              </span>
              <span className="side-label">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Implements: REQ-DELIB-08 */}
      <div className="side-group">
        <span className="side-group-title">Mis ramos</span>
        {courses.length === 0 && (
          <p className="side-empty">
            Sin ramos en este período. Aparecerán aquí al quedar inscritos.
          </p>
        )}
        {courses.map((course) => {
          const active = target === course.id;
          return (
            <button
              aria-current={active ? "page" : undefined}
              className={active ? "side-item active" : "side-item"}
              key={course.id}
              title={`${course.name}, ${course.code}, sección ${course.section}`}
              onClick={() => navigateTo(course.id, () => openCourse(course))}
              style={{ "--course-tone": course.tone } as React.CSSProperties}
              type="button"
            >
              <span aria-hidden="true" className="side-icon tone">
                <FolderSimple size={18} weight="fill" />
              </span>
              <span className="side-label">
                <span className="side-name">{course.name}</span>
                {(coursesByName.get(course.name)?.length ?? 0) > 1 && (
                  <small>
                    {course.code}, sección {course.section}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/*
        El grupo se ancla abajo. Ayuda y contacto es una fila de navegación
        igual que las de arriba, porque lleva a una vista más de la plataforma.
        El pie completo del sitio vive en Configuración y en las páginas públicas.
      */}
      <div className="side-foot-group">
        <Link className="side-item" href="/contacto">
          <span aria-hidden="true" className="side-icon">
            <Lifebuoy size={18} />
          </span>
          <span className="side-label">Ayuda y contacto</span>
        </Link>
        <p className="side-note">Plataforma estudiantil independiente, no oficial de la UBB.</p>
        <div aria-hidden="true" className="side-art" />
      </div>
    </aside>
  );
});

export function PortalMainView({
  screen,
  context,
  openedCourse,
  user,
  courses,
  archivedCourses,
  archivedHasMore,
  archivedLoading,
  activity,
  communicationCursors,
  communicationError,
  communicationsReady,
  retryCommunications,
  communicationThreads,
  focusThread,
  gradebooks,
  onLogout,
  onPhotoChange,
  memberships,
  seen,
  sectionRole,
  entries,
  openCourse,
  onLoadMoreArchived,
  onCoursesChanged,
  setScreen,
}: {
  screen: Screen;
  context: string;
  openedCourse: Course | null;
  user: User;
  courses: Course[];
  archivedCourses: Course[];
  archivedHasMore: boolean;
  archivedLoading: boolean;
  activity: CourseActivity[];
  communicationCursors: CommunicationReadCursor[];
  communicationError: string;
  communicationsReady: boolean;
  retryCommunications: () => void;
  communicationThreads: MessageThreadSummary[];
  focusThread: string;
  onLogout: () => void;
  onPhotoChange: (photoUrl: string | null) => void;
  gradebooks: CourseGradebook[];
  memberships: SectionMembership[];
  seen: Record<string, string>;
  sectionRole: SectionRole | null;
  entries: ReturnType<typeof calendarEntries>;
  openCourse: (course: Course) => void;
  onLoadMoreArchived: () => void;
  onCoursesChanged: () => Promise<void>;
  setScreen: (screen: Screen) => void;
}) {
  return (
    <main
      aria-labelledby="portal-view-title"
      className="app-main"
      data-requirement="Implements: REQ-A11Y-01 REQ-A11Y-02"
      id="contenido-principal"
      tabIndex={-1}
    >
      <p
        aria-atomic="true"
        aria-live="polite"
        className="sr-only"
        id="portal-view-title"
        role="status"
      >
        Vista actual: {context}
      </p>
      <ViewErrorBoundary
        key={screen === "course" && openedCourse ? `course-${openedCourse.id}` : screen}
      >
        {screen === "course" && openedCourse ? (
          <div className="screen">
            <Suspense
              fallback={
                <ClassroomSkeleton course={openedCourse} sectionRole={sectionRole} user={user} />
              }
            >
              <Classroom
                course={openedCourse}
                user={user}
                sectionRole={sectionRole}
                goBack={() => setScreen("courses")}
              />
            </Suspense>
          </div>
        ) : (
          <div className="portal-main screen">
            {screen === "courses" && (
              <CoursesDashboard
                ready={communicationsReady}
                courses={courses}
                archivedCourses={archivedCourses}
                archivedHasMore={archivedHasMore}
                archivedLoading={archivedLoading}
                activity={activity}
                seen={seen}
                entries={entries}
                onCalendar={() => setScreen("calendar")}
                manageCourses={
                  user.role === "teacher" || user.role === "owner"
                    ? () => setScreen("teacher")
                    : undefined
                }
                openCourse={openCourse}
                onLoadMoreArchived={onLoadMoreArchived}
              />
            )}
            {screen === "calendar" && (
              <Suspense fallback={<CalendarSkeleton courses={courses} />}>
                <CalendarView
                  courses={courses}
                  gradebooks={gradebooks}
                  activity={activity}
                  openCourse={openCourse}
                />
              </Suspense>
            )}
            {screen === "notifications" && (
              <Suspense fallback={<CommunicationsSkeleton />}>
                <CommunicationsCenter
                  activity={activity}
                  connectionError={communicationError}
                  ready={communicationsReady}
                  retry={retryCommunications}
                  courses={courses}
                  cursors={communicationCursors}
                  focusThread={focusThread}
                  memberships={memberships}
                  openCourse={openCourse}
                  threads={communicationThreads}
                  user={user}
                />
              </Suspense>
            )}
            {screen === "settings" && (
              <Suspense fallback={<SettingsSkeleton user={user} />}>
                <SettingsView onLogout={onLogout} onPhotoChange={onPhotoChange} user={user} />
              </Suspense>
            )}
            {screen === "resources" && (
              <Suspense fallback={<ResourcesSkeleton />}>
                <ResourcesView />
              </Suspense>
            )}
            {screen === "adecca" && screenAllowed("adecca", user.role) && (
              <Suspense fallback={<AdeccaSkeleton />}>
                <AdeccaView />
              </Suspense>
            )}
            {screen === "teacher" && (user.role === "teacher" || user.role === "owner") && (
              <Suspense fallback={<TeacherCoursesSkeleton />}>
                <TeacherCoursesView
                  onCoursesChanged={onCoursesChanged}
                  openCourse={(course: ManagedCourse) => openCourse(course)}
                />
              </Suspense>
            )}
            {screen === "admin" && user.role === "owner" && (
              <Suspense fallback={<AdminSkeleton />}>
                <AdminView />
              </Suspense>
            )}
            {screen === "settings" && <SiteFooter />}
          </div>
        )}
      </ViewErrorBoundary>
    </main>
  );
}
