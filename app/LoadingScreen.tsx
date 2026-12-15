"use client";

import Image from "next/image";
import {
  ArrowRight,
  Bell,
  Books,
  CalendarBlank,
  CaretDown,
  House,
  Lifebuoy,
  SidebarSimple,
  MagnifyingGlass,
  Stack,
} from "@phosphor-icons/react";
import { skeletonWave } from "../lib/skeleton-wave";
import { MobileBottomNav, type MobileTab } from "./mobile-shell";
import { navItems } from "./portal-types";
import { SiteFooter } from "./site-footer";
import { Bone, Line } from "./views/skeleton-bones";
import "./campus-base.css";
import "./mobile-shell.css";
import "./campus.css";

const SHARED_VIEWS = navItems.filter((item) => item.key !== "teacher" && item.key !== "admin");
const NEUTRAL_TONE = { "--course-tone": "oklch(0.62 0.01 265)" } as React.CSSProperties;
const MOBILE_TABS: MobileTab[] = [
  { key: "courses", label: "Inicio", Icon: House, active: true },
  { key: "list", label: "Cursos", Icon: Stack, active: false },
  { key: "notifications", label: "Avisos", Icon: Bell, active: false },
  { key: "calendar", label: "Calendario", Icon: CalendarBlank, active: false },
  { key: "resources", label: "Recursos", Icon: Books, active: false },
];

function CourseCardSkeleton({ index }: { index: number }) {
  return (
    <article className="course-card" style={NEUTRAL_TONE}>
      <div className="course-cover">
        <span className="course-code">
          <Line w="4.6em" />
        </span>
        <span className="course-section">
          <Line quiet w="4em" />
        </span>
      </div>
      <div className="course-body">
        <h3>
          <Line w={index === 0 ? "74%" : "62%"} />
        </h3>
        <div className="course-meta">
          <span>
            <Line quiet w="9em" />
          </span>
        </div>
      </div>
      <button className="course-action" tabIndex={-1} type="button">
        <Line w="6.5em" />
        <ArrowRight aria-hidden="true" size={15} />
      </button>
    </article>
  );
}

// Implements: REQ-QMD-01, REQ-SKELETON-01
export function LoadingScreen() {
  return (
    <div aria-busy="true" className="app-shell" data-sidebar="auto" ref={skeletonWave}>
      <p className="sr-only" role="status">
        Abriendo Centro de Estudio UBB…
      </p>
      <header className="app-header" inert>
        <button
          aria-label="Abrir el menú"
          className="icon-button menu-button"
          tabIndex={-1}
          type="button"
        >
          <SidebarSimple aria-hidden="true" size={21} weight="fill" />
        </button>
        <button className="app-brand" tabIndex={-1} type="button">
          <Image
            src="/brand/ubb-shield.webp"
            alt=""
            aria-hidden="true"
            width={388}
            height={594}
            priority
          />
          <strong>Centro de Estudio UBB</strong>
        </button>

        <button className="header-search" tabIndex={-1} type="button">
          <MagnifyingGlass size={17} aria-hidden="true" />
          <span aria-hidden="true">Buscar ramos y vistas</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <div className="header-actions">
          <details className="notifications-menu">
            <summary aria-label="Notificaciones" className="header-notifications" tabIndex={-1}>
              <Bell aria-hidden="true" size={20} />
            </summary>
          </details>
          <details className="account-menu">
            <summary tabIndex={-1}>
              <Bone h={32} round w={32} />
              <span className="account-copy">
                <strong>
                  <Line w="4.5em" />
                </strong>
              </span>
              <CaretDown className="account-caret" size={13} weight="bold" aria-hidden="true" />
            </summary>
          </details>
        </div>
      </header>

      <aside className="app-sidebar" inert>
        <nav className="side-nav">
          {SHARED_VIEWS.map(({ key, label, Icon }) => (
            <button
              className={key === "courses" ? "side-item active" : "side-item"}
              key={key}
              tabIndex={-1}
              type="button"
            >
              <span aria-hidden="true" className="side-icon">
                <Icon size={20} weight={key === "courses" ? "fill" : "regular"} />
              </span>
              <span className="side-label">{label}</span>
            </button>
          ))}
        </nav>

        <div className="side-group">
          <span className="side-group-title">Mis ramos</span>
          {["9em", "7em", "8em"].map((width) => (
            <span className="side-item" key={width}>
              <Bone w={16} h={13} />
              <Line w={width} />
            </span>
          ))}
        </div>
        <div className="side-foot-group">
          <span className="side-item">
            <span aria-hidden="true" className="side-icon">
              <Lifebuoy size={18} />
            </span>
            <span className="side-label">Ayuda y contacto</span>
          </span>
        </div>
      </aside>

      <main className="app-main">
        <div className="portal-main">
          <section className="page-head lead dashboard-heading">
            <div>
              <h1>
                <span className="sr-only">Cargando área personal</span>
                <Line w="7em" />
              </h1>
              <p>
                <Line quiet w="19em" />
              </p>
            </div>
          </section>
          <div className="dashboard-workspace">
            <section className="dashboard-section dashboard-courses">
              <div className="section-title">
                <h2>Mis cursos</h2>
              </div>
              <div className="course-grid">
                {[0, 1].map((card) => (
                  <CourseCardSkeleton index={card} key={card} />
                ))}
              </div>
            </section>
            <section className="dashboard-section dashboard-agenda">
              <div className="section-title">
                <h2>En tu agenda</h2>
                <span className="agenda-calendar-link">
                  <CalendarBlank size={16} aria-hidden="true" />
                </span>
              </div>
              <div className="agenda-sheet">
                <div className="agenda-next">
                  <div className="agenda-summary">
                    <Bone w={44} h={50} />
                    <span className="agenda-copy">
                      <Line w="88%" />
                      <Line quiet w="60%" />
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
          <SiteFooter />
        </div>
      </main>
      <div className="sk-contents" inert>
        <MobileBottomNav items={MOBILE_TABS} />
      </div>
    </div>
  );
}
