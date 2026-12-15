import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SentryExampleClient } from "./SentryExampleClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verificación Sentry · Centro de Estudio UBB",
  robots: { index: false, follow: false },
};

// Implements: REQ-SEC-11
export default function SentryExamplePage() {
  if (process.env.NODE_ENV === "production" && process.env.CEOUBB_QA !== "1") {
    notFound();
  }
  return <SentryExampleClient />;
}
