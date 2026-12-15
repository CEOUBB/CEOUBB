"use client";

import { Suspense, lazy, use, useCallback, useEffect } from "react";
import { browser, createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { LazyMotion, MotionConfig } from "motion/react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { usePortalCore } from "./usePortalCore";
import { LoadingScreen } from "./LoadingScreen";
import { PortalHeader, PortalMainView, PortalSidebar } from "./portal-shell";
import { MobileBottomNav } from "./mobile-shell";
import type { SessionState } from "../lib/portal-utils";
import { AccessScreen } from "./access-screen";
import { useInputModality } from "../lib/view-transition";
import "./campus-base.css";
import "./mobile-shell.css";
import "./campus.css";

const loadMotionFeatures = () => import("motion/react").then((mod) => mod.domMax);
const AppToaster = dynamic(() => import("../components/AppToaster").then((mod) => mod.AppToaster), {
  ssr: false,
});
const CommandPalette = lazy(() =>
  import("./command-palette").then((mod) => ({ default: mod.CommandPalette }))
);
const MobileCoursesSheet = lazy(() =>
  import("./portal-sheets").then((mod) => ({ default: mod.MobileCoursesSheet }))
);
const MobileCoursePreviewSheet = lazy(() =>
  import("./portal-sheets").then((mod) => ({ default: mod.MobileCoursePreviewSheet }))
);

export { LoadingScreen };

// Implements: REQ-BROWSER-01
export function ClientPortal({
  children,
  container,
}: {
  children: React.ReactNode;
  container?: Element | DocumentFragment | null;
}) {
  use(browser("ClientPortal requires DOM environment"));
  const target = container ?? (typeof document !== "undefined" ? document.body : null);
  if (!target) return null;
  return createPortal(children, target);
}

// Section partition: partitionAcademicCourses and current.map((item) => item.id)
// Academic courses loader: loadMyCourses

// Implements: REQ-QMD-01
export function Portal({
  initialSession,
  isQuickAuthAvailable,
}: {
  initialSession?: SessionState;
  isQuickAuthAvailable?: boolean;
} = {}) {
  const core = usePortalCore(initialSession);
  useInputModality();

  // Implements: REQ-CFG-05
  useEffect(() => {
    const root = document.documentElement;

    if (core.user && core.prefersReducedMotion) {
      root.dataset.reducedMotion = "true";
    }

    return () => {
      delete root.dataset.reducedMotion;
    };
  }, [core.user, core.prefersReducedMotion]);

  const {
    setScreen: coreSetScreen,
    setSearchOpen: coreSetSearchOpen,
    setSidebarOpen: coreSetSidebarOpen,
  } = core;

  useEffect(() => {
    if (!core.user) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();

        if (event.repeat) return;
        coreSetSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [core.user, coreSetSearchOpen]);

  const handleHome = useCallback(() => coreSetScreen("courses"), [coreSetScreen]);
  const handleCommunications = useCallback(() => coreSetScreen("notifications"), [coreSetScreen]);
  const handleSearch = useCallback(() => coreSetSearchOpen(true), [coreSetSearchOpen]);
  const handleManageCourses = useCallback(() => coreSetScreen("teacher"), [coreSetScreen]);
  const handleAdministration = useCallback(() => coreSetScreen("admin"), [coreSetScreen]);
  const handleToggleSidebar = useCallback(
    () => coreSetSidebarOpen((open) => !open),
    [coreSetSidebarOpen]
  );
  const handleCloseSidebar = useCallback(() => coreSetSidebarOpen(false), [coreSetSidebarOpen]);

  if (core.checking) return <LoadingScreen />;
  if (!core.user) {
    return (
      <AccessScreen
        isQuickAuthAvailable={isQuickAuthAvailable}
        onSignedIn={core.finishSignedIn}
        onSignedInWithSession={core.finishSignedInWithSession}
      />
    );
  }

  const {
    user,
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
    communicationError,
    communicationsReady,
    retryCommunications,
    screen,
    preview,
    coursesSheet,
    focusThread,
    setScreen,
    setCoursesSheet,
    setPreview,
    sidebarOpen,
    sidebarMode,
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
    onPhotoChange,
    openedCourse,
    openedSectionRole,
    context,
    paletteItems,
    mobileTabs,
    entries,
  } = core;

  // Mobile navigation tabs reference: label: "Avisos"

  return (
    <NuqsAdapter>
      <LazyMotion key={user.id} features={loadMotionFeatures}>
        <MotionConfig reducedMotion={prefersReducedMotion ? "always" : "user"}>
          <a className="skip-link" href="#contenido-principal">
            Saltar al contenido principal
          </a>
          <div
            className="app-shell"
            data-requirement="Implements: REQ-A11Y-01 REQ-A11Y-02 REQ-A11Y-05"
            data-mobile={mobile}
            data-sidebar={sidebarMode}
          >
            <PortalHeader
              context={
                screen === "courses" || screen === "course" || screen === "teacher" ? "" : context
              }
              mobile={mobile}
              notifications={notifications}
              notificationsLoading={notificationsLoading}
              onHome={handleHome}
              onCommunications={handleCommunications}
              onLogout={logout}
              onMarkAllNotifications={markAllNotifications}
              onOpenNotification={openNotification}
              onSearch={handleSearch}
              onSettings={() => setScreen("settings")}
              onManageCourses={
                user.role === "teacher" || user.role === "owner" ? handleManageCourses : undefined
              }
              onAdministration={user.role === "owner" ? handleAdministration : undefined}
              sidebarOpen={sidebarOpen}
              toggleSidebar={handleToggleSidebar}
              unreadCommunications={unreadCommunications}
              user={user}
            />
            {searchOpen && (
              <Suspense fallback={null}>
                <CommandPalette
                  items={paletteItems}
                  onOpenChange={setSearchOpen}
                  open={searchOpen}
                />
              </Suspense>
            )}
            <PortalSidebar
              courses={courses}
              open={sidebarOpen}
              openCourse={openCourse}
              openCourseId={screen === "course" ? openedCourse?.id : undefined}
              screen={screen}
              setScreen={setScreen}
              user={user}
            />
            <button
              aria-label="Cerrar el menú"
              className="sidebar-scrim"
              onClick={handleCloseSidebar}
              type="button"
            />
            <PortalMainView
              activity={activity}
              archivedCourses={archivedCourses}
              archivedHasMore={archivedNextCursor !== null}
              archivedLoading={archivedLoading}
              communicationCursors={communications.cursors}
              communicationError={communicationError}
              communicationsReady={communicationsReady}
              retryCommunications={retryCommunications}
              communicationThreads={communications.threads}
              courses={courses}
              focusThread={focusThread}
              onLogout={logout}
              onPhotoChange={onPhotoChange}
              context={context}
              entries={entries}
              gradebooks={gradebooks}
              memberships={memberships}
              openCourse={openCourse}
              onLoadMoreArchived={loadMoreArchived}
              openedCourse={openedCourse}
              onCoursesChanged={refreshCourses}
              screen={screen}
              seen={seen}
              sectionRole={openedSectionRole}
              setScreen={setScreen}
              user={user}
            />
            <MobileBottomNav items={mobileTabs} />
            {mobile && coursesSheet && (
              <Suspense fallback={null}>
                <MobileCoursesSheet
                  courses={courses}
                  onOpenChange={setCoursesSheet}
                  open={coursesSheet}
                  openCourse={openCourse}
                  openedCourseId={openedCourse?.id}
                  screen={screen}
                />
              </Suspense>
            )}
            {mobile && preview && (
              <Suspense fallback={null}>
                <MobileCoursePreviewSheet
                  enterCourse={enterCourse}
                  onClose={() => setPreview(null)}
                  preview={preview}
                />
              </Suspense>
            )}
          </div>
          <AppToaster />
        </MotionConfig>
      </LazyMotion>
    </NuqsAdapter>
  );
}
