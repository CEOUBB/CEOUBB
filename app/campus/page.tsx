import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Portal } from "../Portal";
import { EARLY_TAP_SCRIPT } from "../../lib/early-tap";
import { getServerSessionState, SESSION_COOKIE } from "../../lib/auth";
import { withCourseTones } from "../../lib/services/academic-catalog";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Implements: REQ-PERF-LOAD-02
export default async function CampusPage() {
  const cookieStore = await cookies();
  const session = await getServerSessionState(cookieStore.get(SESSION_COOKIE)?.value ?? null);
  const initialSession = {
    ...session,
    sections: session.sections && (await withCourseTones(session.sections)),
  };

  return (
    <>
      <link rel="preconnect" href="https://firestore.googleapis.com" />
      <link rel="preconnect" href="https://identitytoolkit.googleapis.com" />
      <script dangerouslySetInnerHTML={{ __html: EARLY_TAP_SCRIPT }} />
      <Portal initialSession={initialSession} />
    </>
  );
}
