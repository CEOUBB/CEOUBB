import { adeccaEnabled } from "../lib/adecca/live-switch.ts";
import type { User } from "../lib/portal-utils.ts";
import type { Screen } from "./portal-types.ts";

const SCREENS: ReadonlySet<string> = new Set<Screen>([
  "courses",
  "course",
  "notifications",
  "calendar",
  "resources",
  "teacher",
  "admin",
  "settings",
  "adecca",
]);

const SCREEN_SCOPED_PARAMS = ["q", "page", "busqueda", "tab", "filtro", "modo", "ramo"] as const;

export type CampusLocation = { screen: Screen; courseId: string | null };

function isScreen(value: string | null): value is Screen {
  return value !== null && SCREENS.has(value);
}

export function screenAllowed(screen: Screen, role: User["role"]) {
  if (screen === "admin") return role === "owner";
  if (screen === "teacher") return role === "teacher" || role === "owner";
  if (screen === "adecca") return adeccaEnabled();
  return true;
}

// Implements: REQ-NAV-URL-01
export function parseCampusUrl(search: string): CampusLocation {
  const params = new URLSearchParams(search);
  const vista = params.get("vista");
  const screen = isScreen(vista) ? vista : "courses";
  const courseId = params.get("curso")?.trim() || null;

  if (screen === "course" && !courseId) return { screen: "courses", courseId: null };
  return { screen, courseId: screen === "course" ? courseId : null };
}

// Implements: REQ-NAV-URL-01
export function buildCampusUrl(currentHref: string, next: CampusLocation): string {
  const url = new URL(currentHref);
  const previous = parseCampusUrl(url.search);

  if (previous.screen !== next.screen || previous.courseId !== next.courseId) {
    for (const key of SCREEN_SCOPED_PARAMS) url.searchParams.delete(key);
  }

  if (next.screen === "courses") url.searchParams.delete("vista");
  else url.searchParams.set("vista", next.screen);

  if (next.screen === "course" && next.courseId) url.searchParams.set("curso", next.courseId);
  else url.searchParams.delete("curso");

  return `${url.pathname}${url.search}${url.hash}`;
}
