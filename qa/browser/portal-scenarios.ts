import { expect, type Locator, type Page, type Route } from "@playwright/test";
import type { QaScenario } from "../catalog.ts";
import {
  accountMenu,
  controlledError,
  course,
  holdRequest,
  navigate,
  removeQaMessage,
  settings,
} from "./helpers.ts";
import { resetQaFixtures } from "../../scripts/qa/seed.ts";
import { QA_GRADE_ITEMS, QA_IDS } from "../fixtures.ts";
import { shellMotionScenario } from "./motion-scenarios.ts";

export type Capture = (id: string) => Promise<void>;

type Point = { x: number; y: number };

async function bounds(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();

  if (!box) throw new Error("QA_CALENDAR_TARGET_HIDDEN");
  return { x: box.x + box.width / 2, y: box.y, height: box.height };
}

async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
}

async function calendarGestures(page: Page) {
  const dialog = page.getByRole("dialog");
  const preview = page.locator(".planner-drag-preview");
  const slot = page.locator('.planner-col[data-day="2026-09-22"] .planner-slot').nth(1);
  const block = page.locator(".planner-block").filter({ hasText: "QA gesto" });
  const open = page.getByRole("button", { name: /^Ver detalles de “QA gesto”/ });

  await expect(page.locator(".planner")).not.toHaveAttribute("aria-busy", "true");
  const { height } = await bounds(slot);
  await slot.click();
  await expect(dialog.getByLabel("Desde", { exact: true })).toHaveValue("09:00");
  await expect(dialog.getByLabel("Hasta", { exact: true })).toHaveValue("10:00");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  const empty = await bounds(slot);
  await drag(page, { ...empty, y: empty.y + 2 }, { ...empty, y: empty.y + height * 1.5 });
  await page.mouse.up();
  await expect(dialog.getByLabel("Desde", { exact: true })).toHaveValue("09:00");
  await expect(dialog.getByLabel("Hasta", { exact: true })).toHaveValue("10:45");
  await dialog.getByLabel("Título", { exact: true }).fill("QA gesto");
  await dialog.getByRole("button", { name: "Guardar bloque" }).click();
  await expect(dialog).toHaveCount(0);

  const start = await bounds(open);
  const middle = start.y + start.height / 2;
  await drag(page, { x: start.x, y: middle }, { x: start.x, y: middle + height });
  await page.mouse.up();
  await expect(block.locator("small")).toContainText("10:00–11:45");

  const grip = await bounds(block.locator(".planner-block-resize"));
  await drag(page, grip, { x: grip.x, y: grip.y + height / 2 });
  await page.mouse.up();
  await expect(block.locator("small")).toContainText("10:00–12:15");
  await expect(dialog).toHaveCount(0);

  const cancelled = await bounds(slot);
  await drag(page, { ...cancelled, y: cancelled.y + 2 }, { ...cancelled, y: cancelled.y + 40 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  await expect(dialog).toHaveCount(0);

  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  const touch = async (from: Point, to: Point, hold: number) => {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    await page.waitForTimeout(hold);
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [to] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const swipe = await bounds(slot);
  await touch({ x: swipe.x, y: swipe.y + 2 }, { x: swipe.x, y: swipe.y + height * 1.5 }, 0);
  await expect(preview).toHaveCount(0);
  await expect(dialog).toHaveCount(0);

  const held = await bounds(slot);
  await touch({ x: held.x, y: held.y + 2 }, { x: held.x, y: held.y + height / 2 }, 450);
  await expect(dialog.getByLabel("Desde", { exact: true })).toHaveValue("09:00");
  await dialog.getByLabel("Título", { exact: true }).fill("QA toque");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await session.detach();
}

export async function portalScenario(
  page: Page,
  scenario: QaScenario,
  capture: Capture
): Promise<boolean> {
  const id = scenario.id;

  if (id === "shell.motion") {
    await shellMotionScenario(page, capture);
    return true;
  }
  if (id === "shell.early-tap") {
    const release = await holdRequest(page, "**/_next/static/chunks/**/*.js");
    const entry = page.getByRole("button", { name: "Entrar al aula de QA Aula activa" });

    try {
      await page.reload({ waitUntil: "commit" });
      await entry.click();
      await expect(entry).toHaveAttribute("data-opening", "");
      await capture("loading");
    } finally {
      await release();
    }
    await expect(
      page.getByRole("heading", { name: "QA Aula activa", exact: true, level: 1 })
    ).toBeVisible();
    return true;
  }
  if (id.startsWith("public.") || id === "auth.login") {
    const routes: Record<string, string> = {
      "auth.login": "/",
      "public.faq": "/faq",
      "public.contact": "/contacto",
      "public.contact-invalid": "/contacto",
      "public.privacy": "/privacidad",
      "public.terms": "/terminos",
      "public.accessibility": "/accesibilidad",
      "public.delete-account": "/eliminar-cuenta",
      "public.preview": "/preview/docente",
      "public.not-found": "/qa-missing-page",
    };
    const route = routes[id] ?? (id.startsWith("public.contact-") ? "/contacto" : undefined);
    if (!route) return false;
    await page.goto(route);
    if (id === "auth.login")
      await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
    else if (id === "public.preview") await expect(page.locator(".app-header")).toBeVisible();
    else await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (id === "public.contact-invalid") {
      await page
        .locator("form")
        .getByRole("button", { name: /Enviar/ })
        .click();
      await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
    }
    if (id === "public.faq") {
      const first = page.locator("details summary").first();
      await expect(first).toBeVisible();
      await first.click();
      await expect(page.locator("details[open]").first()).toBeVisible();
    }
    if (id === "public.not-found")
      await expect(page.getByText(/404|encontr/i).first()).toBeVisible();
    return true;
  }
  if (id === "auth.session") {
    const session = await page.request.get("/api/auth/me");
    expect(session.status()).toBe(200);
    expect((await session.json()).user.id).toBe("firebase:qa-student");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Próximas entregas", exact: true })
    ).toBeVisible();
    await expect(page.getByText("5 publicaciones nuevas", { exact: true })).toBeVisible();
    return true;
  }
  if (id === "auth.logout") {
    await accountMenu(page);
    await page.locator(".account-popover").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
    const response = await page.request.get("/api/auth/me");
    expect((await response.json()).user ?? null).toBeNull();
    await page.reload();
    await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter(
          (key) => key.startsWith("firebase:authUser:") && localStorage.getItem(key) !== "null"
        )
      )
    ).toEqual([]);
    return true;
  }
  if (id.startsWith("shell.")) {
    if (id === "shell.sidebar") {
      const bottomNav = page.locator(".mobile-nav");

      if (await bottomNav.isVisible()) {
        await bottomNav.getByRole("button", { name: "Ramos", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Mis ramos" })).toBeVisible();
      } else {
        const toggle = page.getByRole("button", { name: /^(Abrir|Cerrar) el menú$/ });
        if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
        await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
      }
    } else if (id === "shell.account") await accountMenu(page);
    else if (id === "shell.notifications") {
      await page.locator(".notifications-menu > summary").click();
      await expect(page.locator(".notification-popover")).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Buscar ramos y vistas", exact: true }).click();
      const search = page.getByRole("combobox", { name: "Buscar en Centro de Estudio UBB" });
      await expect(search).toBeFocused();
      await search.fill(id.endsWith("empty") ? "no-such-qa-result" : "QA Aula activa");
      if (id.endsWith("empty")) await expect(page.getByRole("option")).toHaveCount(0);
      else await expect(page.getByRole("option")).toHaveCount(1);
    }
    return true;
  }
  if (id.startsWith("courses.")) {
    if (id === "courses.isolation") {
      await expect(
        page.getByRole("button", { name: "Entrar al aula de QA Otra aula" })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Entrar al aula de QA Aula activa" })
      ).toHaveCount(0);
      expect((await page.request.get("/api/sections/qa-active/participants")).status()).toBe(403);
    } else if (id === "courses.archive") {
      await course(page, "archived");
      await expect(page.getByText("Solo lectura.", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Nuevo aviso", exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Editar página", exact: true })).toHaveCount(0);
    } else if (id === "courses.filter-empty") {
      await page.getByRole("button", { name: "Filtrar ramos" }).click();
      await expect(page.getByRole("searchbox", { name: "Filtrar ramos" })).toBeFocused();
      await page.getByRole("searchbox", { name: "Filtrar ramos" }).fill("no-such-qa-course");
      await expect(page.locator(".course-card")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Ver todos los ramos" })).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Filtrar ramos" })).toHaveValue(
        "no-such-qa-course"
      );
    } else if (id === "courses.agenda" || id === "courses.agenda-cold") {
      if (id === "courses.agenda") {
        // Gradebook subscriptions begin when the calendar opens; return to capture the populated agenda.
        await navigate(page, "Calendario");
        await expect(page.getByRole("heading", { name: "Calendario", exact: true })).toBeVisible();
        await expect(page.getByRole("group", { name: "Vista del calendario" })).toBeVisible();
        const dayBar = page.getByRole("navigation", { name: "Días de la semana" });

        if (await dayBar.isVisible()) {
          const evaluation = QA_GRADE_ITEMS.find((item) => item.id === QA_IDS.report);

          if (!evaluation?.date) throw new Error("QA evaluation date is missing");
          const day = new Date(`${evaluation.date}T12:00:00Z`).getUTCDate();
          await dayBar.getByRole("button", { name: new RegExp(`, ${day} de `) }).click();
        }
        await expect(
          page
            .getByText(/Informe individual QA/)
            .filter({ visible: true })
            .first()
        ).toBeVisible();
        await navigate(page, "Inicio");
      }
      const agenda = page.locator(".dashboard-agenda");
      await expect(agenda.getByRole("heading", { name: "Próximas entregas" })).toBeVisible();
      await expect(agenda.getByRole("listitem")).not.toHaveCount(0);
      await expect(agenda.getByText("Informe individual QA", { exact: true })).toHaveCount(1);
      const first = agenda.getByRole("listitem").first();
      await expect(first.locator(".agenda-due")).toHaveText("En 2 días");
      await expect(first.locator(".agenda-due")).toHaveAttribute("data-urgency", "soon");
      await first.getByRole("button").click();
      await expect(
        page.getByRole("heading", { name: "QA Aula activa", exact: true, level: 1 })
      ).toBeVisible();
      await navigate(page, "Inicio");
      await expect(agenda.getByRole("listitem")).not.toHaveCount(0);
    } else {
      const entry = page.getByRole("button", { name: "Entrar al aula de QA Aula activa" });
      await expect(entry).toBeVisible();
      const [target, label, card] = await Promise.all([
        entry.boundingBox(),
        entry.getByText("Entrar al aula").boundingBox(),
        page.locator(".course-card").filter({ has: entry }).boundingBox(),
      ]);
      expect(target).toEqual(card);

      if (label && card) expect(label.y).toBeGreaterThan(card.y + card.height / 2);
    }
    return true;
  }
  if (id.startsWith("communications.")) {
    await navigate(page, "Avisos y mensajes");
    await expect(
      page.getByRole("heading", { name: "Avisos y mensajes", exact: true })
    ).toBeVisible();
    if (id === "communications.announcements") {
      await expect(page.locator(".communications-list")).toBeVisible();
    } else {
      await page.getByRole("tab", { name: /Mensajes/ }).click();
      const list = page.getByRole("complementary", { name: "Conversaciones" });
      await expect(list).toBeVisible();
      if (id === "communications.search-empty") {
        await page
          .getByRole("searchbox", { name: "Buscar conversaciones" })
          .fill("no-such-qa-conversation");
        await expect(page.locator(".conversation-no-results")).toBeVisible();
      } else {
        await list.locator("li button").first().click();
        await expect(page.getByLabel("Mensaje", { exact: true })).toBeVisible();
        if (id === "communications.reply") {
          const text = "Mensaje sintético de verificación QA";
          await removeQaMessage(text);
          await page.getByLabel("Mensaje", { exact: true }).fill(text);
          await capture("form");
          await page.getByRole("button", { name: /Enviar mensaje|Enviar/ }).click();
          const activePanel = page.getByRole("region", { name: "Conversación seleccionada" });
          await expect(page.locator(".communications-feedback")).toHaveText("Mensaje enviado.");
          await expect(
            activePanel.locator(".message-list").getByText(text, { exact: true })
          ).toBeVisible();
          await page.reload();
          await navigate(page, "Avisos y mensajes");
          await page.getByRole("tab", { name: /Mensajes/ }).click();
          await page
            .getByRole("complementary", { name: "Conversaciones" })
            .locator("li button")
            .first()
            .click();
          const reloadedPanel = page.getByRole("region", { name: "Conversación seleccionada" });
          await expect(
            reloadedPanel.locator(".message-list").getByText(text, { exact: true })
          ).toBeVisible();
          await capture("persisted");
          await removeQaMessage(text);
          await resetQaFixtures();
        }
      }
    }
    return true;
  }
  if (id.startsWith("calendar.")) {
    await navigate(page, "Calendario");
    await expect(page.getByRole("heading", { name: "Calendario", exact: true })).toBeVisible();
    if (id === "calendar.week") {
      await page.getByRole("button", { name: "Semana", exact: true }).click();
      await expect(page.getByRole("region", { name: "Horario semanal" })).toBeVisible();
    } else if (id === "calendar.month") {
      await page.getByRole("button", { name: "Mes", exact: true }).click();
      await expect(page).toHaveURL(/modo=month/);
      await page.reload();
      await expect(page.locator(".planner-month")).toBeVisible();
    } else if (id === "calendar.day") {
      await page.getByRole("button", { name: "Día", exact: true }).click();
      await expect(page.getByRole("region", { name: "Horario del día" })).toBeVisible();
      const upcoming = page.locator(".planner-upcoming");
      if (await upcoming.isVisible()) {
        const report = upcoming
          .locator(".planner-upcoming-open")
          .filter({ hasText: "Informe individual QA" });
        await expect(report).toHaveCount(1);
        await expect(report).toHaveAttribute("aria-label", /Entrega, 40% de la nota/);
      }
    } else if (id === "calendar.agenda") {
      await page.getByRole("button", { name: "Agenda", exact: true }).click();
      await expect(page.locator(".planner-agenda")).toBeVisible();
    } else if (id === "calendar.quick-create") {
      await page
        .getByRole("button", { name: /^Crear un bloque el / })
        .first()
        .click();
      const quick = page.getByRole("dialog", { name: "Nuevo bloque" });
      await expect(quick.getByLabel("Título", { exact: true })).toBeFocused();
      await capture("dialog");
      await page.keyboard.press("Escape");
      await expect(quick).toHaveCount(0);
    } else if (id === "calendar.gestures") {
      await calendarGestures(page);
    } else if (id === "calendar.shortcuts") {
      const planner = page.locator(".planner");
      const column = page.locator(".planner-col");
      await expect(planner).not.toHaveAttribute("aria-busy", "true");
      await expect(async () => {
        await page.keyboard.press("a");
        await expect(planner).toHaveAttribute("data-view", "agenda", { timeout: 500 });
      }).toPass();
      await page.keyboard.press("d");
      await expect(column).toHaveAttribute("data-day", "2026-09-22");
      await page.keyboard.press("j");
      await expect(column).toHaveAttribute("data-day", "2026-09-23");
      await page.keyboard.press("t");
      await expect(column).toHaveAttribute("data-day", "2026-09-22");
      await page.getByRole("button", { name: "Mes", exact: true }).click();
      const selected = page.locator('.planner-month-day[aria-pressed="true"]');
      await selected.press("ArrowRight");
      await expect(selected).toHaveAttribute("data-day", "2026-09-23");
      await expect(selected).toBeFocused();
    } else {
      await page.getByRole("button", { name: /Nuevo bloque|Agregar bloque/ }).click();
      const dialog = page.getByRole("dialog", { name: "Nuevo bloque" });
      await expect(dialog).toBeVisible();
      if (id === "calendar.recurrence") {
        await dialog.getByLabel("Repetición").selectOption("weekly");
        const until = dialog.getByRole("textbox", { name: "Repetir hasta" });
        await until.fill("");
        await until.pressSequentially("5/1/2027");
        await until.press("Tab");
        await expect(until).toHaveValue("05/01/2027");
        await dialog
          .getByRole("button", { name: "Repetir hasta: elegir en el calendario" })
          .click();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeVisible();
      } else if (id === "calendar.invalid") {
        await dialog.getByLabel("Título", { exact: true }).fill("QA horario inválido");
        await dialog.getByLabel("Desde", { exact: true }).fill("15:00");
        await dialog.getByLabel("Hasta", { exact: true }).fill("14:00");
        await dialog.getByRole("button", { name: /Guardar/ }).click();
        await expect(dialog.getByRole("alert")).toBeVisible();
      } else if (id === "calendar.persistence") {
        const title = "QA bloque de verificación";
        await dialog.getByLabel("Título", { exact: true }).fill(title);
        await capture("form");
        await dialog.getByRole("button", { name: /Guardar/ }).click();
        await expect(dialog).not.toBeVisible();
        await page.reload();
        await navigate(page, "Calendario");
        await expect(page.getByText(title, { exact: true })).toBeVisible();
        await capture("persisted");
        await page.getByText(title, { exact: true }).click();
        const edit = page.getByRole("dialog", { name: "Editar bloque" });
        await edit.getByRole("button", { name: /Eliminar/ }).click();
        await edit.getByRole("button", { name: /Sí, eliminar|Confirmar|Eliminar bloque/ }).click();
        await expect(page.getByText(title, { exact: true })).toHaveCount(0);
      }
    }
    return true;
  }
  if (id === "resources.index") {
    await navigate(page, "Recursos");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Recursos/);
    await expect(page.locator(".res-row").first()).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Buscar recursos", exact: true });
    await search.fill("educacion");
    await expect(page.locator(".res-row").filter({ hasText: "Notion" })).toBeVisible();
    await expect(page.locator(".res-row").filter({ hasText: "Moodle" })).toHaveCount(0);
    await search.fill("inexistenteQA");
    await expect(page.locator(".resource-results [role=status]")).toContainText(
      "No hay coincidencias"
    );
    await page.getByRole("button", { name: "Limpiar búsqueda", exact: true }).click();
    await expect(search).toBeFocused();
    await expect(page.locator(".res-row").filter({ hasText: "Moodle" })).toBeVisible();
    return true;
  }
  if (id.startsWith("teacher.")) {
    if (id === "teacher.data-loading") {
      const release = await holdRequest(page, "**/api/teacher/courses?*");

      try {
        await navigate(page, "Administrar ramos");
        const loading = page.getByRole("status", {
          name: "Cargando secciones docentes",
          exact: true,
        });
        await expect(loading).toBeVisible();
        await expect(loading).toHaveAttribute("aria-busy", "true");
        await capture("loading");
      } finally {
        await release();
      }
      return true;
    }

    if (id === "teacher.error") await controlledError(page, "**/api/teacher/courses?*");
    await navigate(page, "Administrar ramos");
    await expect(
      page.getByRole("heading", { name: "Administrar ramos", exact: true })
    ).toBeVisible();
    if (id === "teacher.error")
      await expect(page.locator(".teacher-manager-status")).not.toBeEmpty();
    else if (id === "teacher.create") {
      await page.getByRole("button", { name: "Crear ramo", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Crear ramo" })).toBeVisible();
    } else {
      await page
        .getByRole("complementary", { name: "Ramos administrados" })
        .getByRole("button")
        .filter({ hasText: "QA Aula activa" })
        .click();
      if (id === "teacher.assistants") {
        await page.getByRole("tab", { name: "Ayudantes", exact: true }).click();
        await expect(page.getByPlaceholder("nombre@alumnos.ubiobio.cl")).toBeVisible();
      } else if (id === "teacher.evaluations") {
        await page.getByRole("tab", { name: "Evaluaciones", exact: true }).click();
        await expect(
          page.getByRole("heading", { name: "Evaluaciones", exact: true })
        ).toBeVisible();
      } else
        await expect(
          page.getByRole("heading", { name: "Datos del ramo", exact: true })
        ).toBeVisible();
    }
    return true;
  }
  if (id.startsWith("admin.")) {
    if (id === "admin.periods-loading") {
      const release = await holdRequest(page, "**/api/admin/periods?*");

      try {
        await navigate(page, "Administración");
        await expect(
          page.locator(".admin-periods").getByText("Cargando períodos…", { exact: true })
        ).toBeVisible();
        await capture("loading");
      } finally {
        await release();
      }
      return true;
    }

    if (id === "admin.archive-loading" || id === "admin.archive-error") {
      const pattern = "**/api/admin/periods/*/archive";
      let pending: Route | undefined;
      const holdArchive = (route: Route) => {
        pending = route;
      };

      if (id === "admin.archive-loading") await page.route(pattern, holdArchive);
      else await controlledError(page, pattern);

      try {
        await navigate(page, "Administración");
        const archive = page.getByRole("button", {
          name: "Archivar el período Semestre QA vigente",
          exact: true,
        });
        await expect(archive).toBeVisible();
        page.once("dialog", (dialog) => dialog.accept());
        await archive.click();

        if (id === "admin.archive-loading") {
          await expect.poll(() => pending !== undefined).toBe(true);
          await expect(archive).toHaveText("Archivando…");
          await expect(archive).toBeDisabled();
          await capture("loading");
        } else {
          await expect(
            page
              .locator("[data-sonner-toast]")
              .getByText("QA controlled service failure", { exact: true })
          ).toBeVisible();
          await expect(archive).toBeEnabled();
          await capture("error");
        }
      } finally {
        if (id === "admin.archive-loading") {
          await pending?.abort();
          await page.unroute(pattern, holdArchive);
        }
      }
      return true;
    }

    if (id === "admin.role-error") {
      await navigate(page, "Administración");
      const role = page.getByRole("combobox", {
        name: "Cambiar rol de Estudiante QA",
        exact: true,
      });
      await expect(role).toBeVisible();
      await controlledError(page, "**/api/admin/users");
      await role.selectOption("teacher");
      await expect(
        page
          .locator("[data-sonner-toast]")
          .getByText("QA controlled service failure", { exact: true })
      ).toBeVisible();
      await capture("error");
      return true;
    }

    if (id === "admin.forbidden") {
      await accountMenu(page);
      await expect(
        page
          .locator(".account-popover")
          .getByRole("button", { name: "Administración", exact: true })
      ).toHaveCount(0);
      expect((await page.request.get("/api/admin/users")).status()).toBe(403);
      return true;
    }
    if (id === "admin.error") await controlledError(page, "**/api/admin/users?*");
    await navigate(page, "Administración");
    await expect(page.getByRole("heading", { name: "Administración de cuentas" })).toBeVisible();
    if (id === "admin.search-empty") {
      await expect(page.locator(".admin-row").first()).toBeVisible();
      await page.getByRole("searchbox", { name: "Buscar cuentas" }).fill("no-such-qa-user");
      await expect(
        page.getByText(/No se encontraron|No hay cuentas|Sin resultados/).first()
      ).toBeVisible();
    } else if (id === "admin.error")
      await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
    else if (id === "admin.periods")
      await expect(page.getByRole("heading", { name: "Períodos académicos" })).toBeVisible();
    else
      await expect(
        page.locator(".admin-row").getByText("qa.student@alumnos.ubiobio.cl", { exact: true })
      ).toBeVisible();
    return true;
  }
  if (id.startsWith("settings.")) {
    if (id === "settings.error") await controlledError(page, "**/api/profile/preferences");
    await settings(page);
    if (id === "settings.error")
      await expect(page.locator("#settings-preferences-error")).toBeVisible();
    else if (id === "settings.sessions")
      await expect(page.locator(".settings-sessions li").first()).toBeVisible();
    else if (id === "settings.preferences")
      await expect(
        page.getByRole("switch", { name: "Reducir el movimiento del portal" })
      ).toBeVisible();
    else if (id === "settings.persistence") {
      const toggle = page.getByRole("switch", { name: "Reducir el movimiento del portal" });
      await expect(toggle).toBeEnabled();
      const original = await toggle.isChecked();
      await capture("form");
      const [response] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/profile/preferences") &&
            response.request().method() === "PUT"
        ),
        toggle.press("Space"),
      ]);
      expect(response.status()).toBe(200);
      await expect(toggle).toBeChecked({ checked: !original });
      await expect(
        page.getByText(
          original
            ? "El movimiento del portal vuelve a depender de tu sistema."
            : "El portal reducirá el movimiento en tu cuenta.",
          { exact: true }
        )
      ).toBeVisible();
      await page.reload();
      await settings(page);
      await expect(toggle).toBeChecked({ checked: !original });
      await capture("persisted");
      await expect(toggle).toBeEnabled();
      const [restored] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/profile/preferences") &&
            response.request().method() === "PUT"
        ),
        toggle.press("Space"),
      ]);
      expect(restored.status()).toBe(200);
      await expect(toggle).toBeChecked({ checked: original });
    } else if (id === "settings.photo-invalid") {
      await page.locator("#settings-photo-file").setInputFiles({
        name: "invalid.png",
        mimeType: "image/png",
        buffer: Buffer.from("not an image"),
      });
      await expect(page.locator("#settings-photo-error")).toBeVisible();
    } else if (["settings.photo-crop", "settings.photo-persistence"].includes(id)) {
      const fixture = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable for synthetic photo fixture.");
        context.fillStyle = "#265c85";
        context.fillRect(0, 0, 640, 480);
        context.fillStyle = "#f4e6c6";
        context.fillRect(160, 80, 320, 320);
        return canvas.toDataURL("image/png").split(",")[1];
      });
      await page.locator("#settings-photo-file").setInputFiles({
        name: "qa-avatar.png",
        mimeType: "image/png",
        buffer: Buffer.from(fixture, "base64"),
      });
      await expect(
        page.getByRole("img", { name: /Vista previa del recorte cuadrado/ })
      ).toBeVisible();
      if (id === "settings.photo-persistence") {
        await capture("crop");
        const [saved] = await Promise.all([
          page.waitForResponse(
            (response) =>
              response.url().endsWith("/api/profile/photo") &&
              response.request().method() === "POST"
          ),
          page.getByRole("button", { name: "Guardar recorte", exact: true }).click(),
        ]);
        expect(saved.status()).toBe(200);
        const photo = (await saved.json()).photoUrl;
        expect(photo).toBeTruthy();
        await page.reload();
        await settings(page);
        await expect(page.locator(".settings-photo-current img")).toHaveAttribute("src", photo);
        await capture("persisted");
        const [reset] = await Promise.all([
          page.waitForResponse(
            (response) =>
              response.url().endsWith("/api/profile/photo") &&
              response.request().method() === "DELETE"
          ),
          page.getByRole("button", { name: "Restablecer la foto de Google", exact: true }).click(),
        ]);
        expect(reset.status()).toBe(200);
      }
    } else {
      await expect(page.locator("#settings-photo-title")).toBeVisible();
      if (id === "settings.profile") {
        const index = page.getByRole("navigation", { name: "Secciones de configuración" });
        await index.getByRole("link", { name: "Cuenta y seguridad" }).click();
        await expect(page.locator("#settings-account-title")).toBeInViewport();
        await index.getByRole("link", { name: "Foto de perfil" }).click();
        await expect(page.locator("#settings-photo-title")).toBeInViewport();
      }
    }
    return true;
  }
  return false;
}
