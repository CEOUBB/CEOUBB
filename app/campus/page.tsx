import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Portal } from "../Portal";
import { EARLY_TAP_SCRIPT } from "../../lib/early-tap";
import { getServerSessionState, SESSION_COOKIE } from "../../lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Implements: REQ-PERF-LOAD-02
export default async function CampusPage() {
  const cookieStore = await cookies();
  const initialSession = await getServerSessionState(
    cookieStore.get(SESSION_COOKIE)?.value ?? null
  );

  return (
    <>
      <link rel="preconnect" href="https://firestore.googleapis.com" />
      <link rel="preconnect" href="https://identitytoolkit.googleapis.com" />
      {initialSession.sections?.length ? (
        <link rel="preload" as="image" href="/brand/campus/biobio-gris.avif" fetchPriority="high" />
      ) : null}
      <script dangerouslySetInnerHTML={{ __html: EARLY_TAP_SCRIPT }} />
      <Portal initialSession={initialSession} />
    </>
  );
}
