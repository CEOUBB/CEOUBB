"use client";

import { Suspense, useCallback, use, useState, useSyncExternalStore, useTransition } from "react";
import { browser } from "react-dom";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChalkboardTeacher, GraduationCap } from "@phosphor-icons/react";
import { AccessError, accessErrorMessage } from "../lib/access-errors";
import { requestDevAccess } from "../lib/dev-access";
import type { SessionState, User } from "../lib/portal-utils";
import { adeccaEnabled } from "../lib/adecca/live-switch";
import type { AdeccaCredentials } from "./components/AdeccaAccessForm";
import { useExternalLinks, useStatusBar } from "../lib/mobile-bridge";

const AdeccaAccessForm = dynamic(() =>
  import("./components/AdeccaAccessForm").then((module) => module.AdeccaAccessForm)
);

// Implements: REQ-BROWSER-01
function DevQuickAuthActions({
  isQuickAuthAvailable,
  working,
  onDevAccess,
}: {
  isQuickAuthAvailable?: boolean;
  working: boolean;
  onDevAccess: (role: "student" | "teacher") => void;
}) {
  use(browser("Dev auth shortcuts are browser-only"));
  const isClientNonProd = useSyncExternalStore(
    () => () => {},
    () => !["ceoubb.com", "www.ceoubb.com"].includes(window.location.hostname),
    () => false
  );

  const quickAuthActive =
    isQuickAuthAvailable ||
    isClientNonProd ||
    process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT === "preview" ||
    process.env.NEXT_PUBLIC_CEOUBB_ENVIRONMENT === "staging";

  if (!quickAuthActive) return null;

  return (
    <div className="dev-auth-container" role="region" aria-label="Accesos rápidos de testing">
      <div className="dev-auth-divider">
        <span>Accesos rápidos de prueba</span>
      </div>
      <div className="dev-auth-actions">
        <button
          className="dev-auth-button"
          aria-label="Entrar como estudiante"
          disabled={working}
          onClick={() => onDevAccess("student")}
          type="button"
        >
          <GraduationCap aria-hidden="true" size={18} weight="bold" />
          <span>Estudiante</span>
        </button>
        <button
          className="dev-auth-button"
          aria-label="Entrar como docente"
          disabled={working}
          onClick={() => onDevAccess("teacher")}
          type="button"
        >
          <ChalkboardTeacher aria-hidden="true" size={18} weight="bold" />
          <span>Docente</span>
        </button>
      </div>
    </div>
  );
}

// Implements: REQ-AUTH-01, REQ-QMD-01, REQ-PERF-LOAD-01
export function AccessScreen({
  onSignedIn,
  onSignedInWithSession,
  isQuickAuthAvailable,
}: {
  onSignedIn?: (user: User) => void;
  onSignedInWithSession?: (session: SessionState) => void;
  isQuickAuthAvailable?: boolean;
}) {
  const router = useRouter();
  useStatusBar("hero");
  useExternalLinks();
  const [error, setError] = useState("");
  const [authenticating, setWorking] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [adeccaOpen, setAdeccaOpen] = useState(false);
  const working = authenticating || refreshing;

  const finishAccess = useCallback(
    async (idToken: string) => {
      const response = await fetch("/api/auth/firebase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!response.ok) {
        let errorMessage = "No fue posible continuar.";
        try {
          const errorData = await response.json();
          if (errorData?.error) errorMessage = errorData.error;
        } catch {
          // Non-JSON response
        }
        throw new AccessError(errorMessage);
      }
      const data = await response.json();

      if (data.photoUrl || (data.sections && onSignedInWithSession)) {
        const [{ rememberPhoto }, { parseAcademicSections }, { parseSectionMemberships }] =
          await Promise.all([
            import("../lib/portal-utils"),
            import("../lib/courses"),
            import("../lib/section-roles"),
          ]);

        if (data.photoUrl) rememberPhoto(data.user.email, data.photoUrl);

        if (data.sections && onSignedInWithSession) {
          onSignedInWithSession({
            user: data.user,
            sectionIds: Array.isArray(data.sectionIds)
              ? data.sectionIds.filter(
                  (value: unknown): value is string => typeof value === "string"
                )
              : [],
            memberships: parseSectionMemberships(data.memberships),
            sections: Array.isArray(data.sections) ? parseAcademicSections(data.sections) : null,
            archivedNextCursor:
              typeof data.archivedNextCursor === "string" ? data.archivedNextCursor : null,
          });
          return;
        }
      }

      if (onSignedIn) {
        onSignedIn(data.user);
      } else {
        startRefresh(() => router.refresh());
      }
    },
    [onSignedIn, onSignedInWithSession, router]
  );

  const googleAccess = async () => {
    setError("");
    setWorking(true);
    try {
      const { signInWithInstitutionalGoogle, signOutOfFirebase } =
        await import("../lib/firebase-client");
      const idToken = await signInWithInstitutionalGoogle();
      try {
        await finishAccess(idToken);
      } catch (cause) {
        await signOutOfFirebase().catch(() => undefined);
        throw cause;
      }
    } catch (cause) {
      console.error("[Acceso con Google]:", cause);
      setError(accessErrorMessage(cause));
    } finally {
      setWorking(false);
    }
  };

  // Implements: REQ-ADECCA-22, REQ-ADECCA-30
  const adeccaAccess = async (credentials: AdeccaCredentials) => {
    const [
      { requestAdecca },
      { adeccaSignInSchema },
      { signInWithAdeccaToken, signOutOfFirebase },
    ] = await Promise.all([
      import("../lib/adecca/live-browser"),
      import("../lib/adecca/live-contract"),
      import("../lib/firebase-client"),
    ]);
    const { customToken } = await requestAdecca(
      "/api/auth/adecca",
      adeccaSignInSchema,
      "POST",
      credentials
    );
    const idToken = await signInWithAdeccaToken(customToken);

    try {
      await finishAccess(idToken);
    } catch (cause) {
      await signOutOfFirebase().catch(() => undefined);
      throw cause;
    }
  };

  const devAccess = async (role: "student" | "teacher") => {
    setError("");
    setWorking(true);
    try {
      const response = await requestDevAccess(role, () =>
        window.prompt("Clave de acceso de prueba")
      );
      if (!response.ok) {
        let errorMessage = "No fue posible acceder en modo testing.";
        try {
          const errorData = await response.json();
          if (errorData?.error) errorMessage = errorData.error;
        } catch {
          // Non-JSON response
        }
        throw new Error(errorMessage);
      }
      const data = await response.json();

      if (data.photoUrl || (data.sections && onSignedInWithSession)) {
        const [{ rememberPhoto }, { parseAcademicSections }, { parseSectionMemberships }] =
          await Promise.all([
            import("../lib/portal-utils"),
            import("../lib/courses"),
            import("../lib/section-roles"),
          ]);

        if (data.photoUrl) rememberPhoto(data.user.email, data.photoUrl);

        if (data.sections && onSignedInWithSession) {
          onSignedInWithSession({
            user: data.user,
            sectionIds: Array.isArray(data.sectionIds)
              ? data.sectionIds.filter(
                  (value: unknown): value is string => typeof value === "string"
                )
              : [],
            memberships: parseSectionMemberships(data.memberships),
            sections: Array.isArray(data.sections) ? parseAcademicSections(data.sections) : null,
            archivedNextCursor:
              typeof data.archivedNextCursor === "string" ? data.archivedNextCursor : null,
          });
          return;
        }
      }

      if (onSignedIn) {
        onSignedIn(data.user);
      } else {
        startRefresh(() => router.refresh());
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "No fue posible acceder.";
      setError(message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <main className="access-page">
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      <section className="access-brand">
        <Image src="/brand/access/biobio.webp" alt="" fill unoptimized priority />
        <h1>
          Centro de <strong>Estudio UBB</strong>
        </h1>
      </section>
      <section
        aria-labelledby="access-title"
        className="access-panel"
        id="contenido-principal"
        tabIndex={-1}
      >
        <div className="access-panel-inner">
          <div className="login-card" id="inicio">
            {adeccaOpen ? (
              <>
                <h2 id="access-title">Ingresar con ADECCA</h2>
                <AdeccaAccessForm
                  buttonClass="google-button"
                  onCancel={() => setAdeccaOpen(false)}
                  onSubmit={adeccaAccess}
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                  submitLabel="Ingresar"
                />
              </>
            ) : (
              <>
                <h2 id="access-title">Ingresa a tu aula</h2>
                <p className="institution-note">
                  Usa tu correo institucional.
                  <br />
                  <strong>@alumnos.ubiobio.cl</strong> o <strong>@ubiobio.cl</strong>.
                </p>
                <button
                  className="google-button"
                  disabled={working}
                  onClick={googleAccess}
                  type="button"
                >
                  {working ? (
                    <span className="google-spinner" aria-hidden="true" />
                  ) : (
                    <Image
                      src="/brand/access/google-g.webp"
                      unoptimized
                      alt=""
                      aria-hidden="true"
                      width={72}
                      height={72}
                      priority
                    />
                  )}
                  {working ? "Verificando cuenta…" : "Continuar con Google"}
                </button>
                {adeccaEnabled() && (
                  <button
                    className="adecca-button"
                    disabled={working}
                    onClick={() => {
                      setError("");
                      setAdeccaOpen(true);
                    }}
                    type="button"
                  >
                    Ingresar con ADECCA
                  </button>
                )}
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
            <Link className="access-help" prefetch={false} href="/faq#no-puedo-entrar">
              ¿Problemas para ingresar?
            </Link>
            <Suspense fallback={null}>
              <DevQuickAuthActions
                isQuickAuthAvailable={isQuickAuthAvailable}
                working={working}
                onDevAccess={devAccess}
              />
            </Suspense>
          </div>
          <footer className="legal-note">
            <div className="store-block">
              <span>Próximamente en</span>
              <div
                className="store-badges"
                role="group"
                aria-label="Aplicaciones móviles próximamente disponibles"
              >
                <div className="store-badge">
                  <Image
                    src="/brand/access/app-store-badge-es.webp"
                    unoptimized
                    alt="App Store"
                    width={270}
                    height={90}
                    sizes="135px"
                  />
                </div>
                <div className="store-badge">
                  <Image
                    src="/brand/access/google-play-badge-es.webp"
                    unoptimized
                    alt="Google Play"
                    width={270}
                    height={82}
                    sizes="135px"
                  />
                </div>
              </div>
            </div>

            <p>
              Plataforma estudiantil independiente. No reemplaza los sistemas oficiales de la
              Universidad del Bío-Bío.
            </p>
            <nav aria-label="Ayuda y documentos">
              <Link prefetch={false} href="/faq">
                Preguntas frecuentes
              </Link>
              <Link prefetch={false} href="/contacto">
                Contacto
              </Link>
              <Link prefetch={false} href="/privacidad">
                Privacidad
              </Link>
              <Link prefetch={false} href="/terminos">
                Términos
              </Link>
              <Link prefetch={false} href="/accesibilidad">
                Accesibilidad
              </Link>
            </nav>
          </footer>
        </div>
      </section>
    </main>
  );
}
