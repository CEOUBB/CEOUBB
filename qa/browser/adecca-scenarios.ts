import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { z } from "zod";
import { ADECCA_CONSENT_VERSION, adeccaSignInSchema } from "../../lib/adecca/live-contract.ts";
import type { QaScenario } from "../catalog.ts";
import { FAKE_ADECCA_FILE, FAKE_ADECCA_PASSWORD } from "../fake-adecca.ts";
import { QA_ADECCA_EMAIL, QA_USERS } from "../fixtures.ts";
import { accountMenu, controlledError, holdRequest, navigate } from "./helpers.ts";
import type { Capture } from "./portal-scenarios.ts";

const CONNECTION = "**/api/adecca/connection";
const ACTIVITY = "Apuntes y guías";
const FILE = "Apunte & ejercicios.pdf";

async function controlAdecca(query = "") {
  const origin = process.env.ADECCA_ORIGIN;

  if (!origin || new URL(origin).hostname !== "127.0.0.1")
    throw new Error("QA_ADECCA_CONFIG: the synthetic loopback server is required.");
  expect((await fetch(`${origin}/__qa?${query}`)).status).toBe(204);
}

const identifier = (page: Page) => page.getByLabel("RUT o alias", { exact: true });
const password = (page: Page) => page.getByLabel("Contraseña de ADECCA", { exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

async function submitCredentials(page: Page, alias: string, secret = FAKE_ADECCA_PASSWORD) {
  await identifier(page).fill(alias);
  await password(page).fill(secret);
  await page.getByRole("button", { name: /^(Conectar|Ingresar)$/ }).click();
}

async function accept(page: Page) {
  await page.getByRole("button", { name: "Autorizar y continuar", exact: true }).click();
  await expect(identifier(page)).toBeFocused();
}

async function openAdecca(page: Page) {
  await navigate(page, "ADECCA");
}

async function connect(page: Page, alias: string) {
  await openAdecca(page);
  await accept(page);
  await submitCredentials(page, alias);
  await expect(heading(page, "ADECCA")).toBeVisible({ timeout: 30_000 });
}

async function clientStorage(page: Page) {
  return page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
}

async function googleSignIn(email: string) {
  const response = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=qa-local-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postBody: new URLSearchParams({
          id_token: JSON.stringify({ sub: `google-${email}`, email, email_verified: true }),
          providerId: "google.com",
        }).toString(),
        requestUri: "http://localhost",
        returnSecureToken: true,
      }),
    }
  );
  expect(response.status).toBe(200);
  return z.object({ localId: z.string(), idToken: z.string() }).parse(await response.json());
}

async function adeccaIdentity(page: Page, origin: string) {
  const signedIn = await page.request.post("/api/auth/adecca", {
    headers: { Origin: origin },
    data: {
      identifier: "qa.nueva",
      password: FAKE_ADECCA_PASSWORD,
      consentVersion: ADECCA_CONSENT_VERSION,
    },
  });
  expect(signedIn.status()).toBe(200);
  const response = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=qa-local-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: adeccaSignInSchema.parse(await signedIn.json()).customToken,
        returnSecureToken: true,
      }),
    }
  );
  const { idToken } = z.object({ idToken: z.string() }).parse(await response.json());
  const claims: unknown = JSON.parse(
    Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")
  );
  return { idToken, claims };
}

async function readAsClient(path: string, idToken: string) {
  const response = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${process.env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return response.status;
}

const sessionSchema = z.object({ user: z.object({ id: z.string(), email: z.string() }) });

async function accessJourney(page: Page, capture: Capture) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
  await capture("access");
  await page.getByRole("button", { name: "Ingresar con ADECCA", exact: true }).click();
  await expect(page.getByText("Qué guardamos", { exact: true })).toBeVisible();
  await expect(password(page)).toHaveCount(0);
  await capture("consent");
  await accept(page);
  await capture("form");
  await submitCredentials(page, "qa.nueva", "incorrecta");
  await expect(page.locator("#adecca-access-error")).toContainText("ADECCA no aceptó esos datos");
  await expect(password(page)).toHaveValue("");
  await expect(identifier(page)).toHaveValue("qa.nueva");
  await capture("error");
  await password(page).fill(FAKE_ADECCA_PASSWORD);
  await password(page).press("Enter");
  await expect(page.locator(".app-header")).toBeVisible({ timeout: 30_000 });
  const first = sessionSchema.parse(await (await page.request.get("/api/auth/me")).json());
  expect(first.user.email).toBe(QA_ADECCA_EMAIL);
  const stored = await clientStorage(page);
  expect(stored).not.toContain(FAKE_ADECCA_PASSWORD);
  await openAdecca(page);
  await expect(page.getByRole("button", { name: /Cálculo & Álgebra/ })).toBeVisible();
  await capture("signed-in");

  const origin = new URL(page.url()).origin;
  const uid = first.user.id.replace("firebase:", "");
  const adecca = await adeccaIdentity(page, origin);
  expect(adecca.claims).toMatchObject({ user_id: uid, email_verified: true });
  const ownReads = `users/${uid}/notificationReads/ausente`;
  expect(await readAsClient(ownReads, adecca.idToken)).toBe(404);
  expect(
    await readAsClient(`users/${QA_USERS.student.uid}/notificationReads/ausente`, adecca.idToken)
  ).toBe(403);

  const google = await googleSignIn(QA_ADECCA_EMAIL);
  expect(google.localId).toBe(uid);
  expect(await readAsClient(ownReads, google.idToken)).toBe(404);
  const exchanged = await page.request.post("/api/auth/firebase", {
    headers: { Origin: origin },
    data: { idToken: google.idToken },
  });
  expect(exchanged.status()).toBe(200);
  expect(sessionSchema.parse(await exchanged.json()).user).toMatchObject(first.user);
}

async function journey(page: Page, capture: Capture) {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== new URL(page.url()).origin) return;
    requests.push(request.url());
  });
  await accountMenu(page);
  await page
    .locator(".account-popover")
    .getByRole("button", { name: "ADECCA", exact: true })
    .click();
  await expect(heading(page, "Conectar ADECCA")).toBeVisible();
  await expect(page).toHaveURL(/vista=adecca/);
  await capture("consent");
  await accept(page);
  await capture("form");
  await submitCredentials(page, "qa.estudiante", "incorrecta");
  await expect(page.locator("#adecca-access-error")).toContainText("ADECCA no aceptó esos datos");
  await capture("error");
  await submitCredentials(page, "qa.estudiante");
  const course = page.getByRole("button", { name: /Cálculo & Álgebra/ });
  await expect(course).toBeVisible({ timeout: 30_000 });
  expect(await clientStorage(page)).not.toContain(FAKE_ADECCA_PASSWORD);
  await capture("connected");

  await course.click();
  await expect(heading(page, "Cálculo & Álgebra")).toBeVisible();
  await expect(page).toHaveURL(/ramo=/);
  await expect(page.getByText("Control de lectura 'A'", { exact: true })).toBeVisible();
  await expect(page.getByText("Solo en ADECCA", { exact: true })).toBeVisible();
  await capture("course");
  await page.locator("summary").filter({ hasText: "Lecturas pendientes" }).click();
  await expect(page.getByText("Esta actividad no tiene archivos.")).toBeVisible();
  await page.locator("summary").filter({ hasText: ACTIVITY }).click();
  const download = page.getByRole("button", { name: `Descargar ${FILE}`, exact: true });
  await expect(download).toBeEnabled();
  const [received] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(received.suggestedFilename()).toMatch(/^Apunte . ejercicios\.pdf$/);
  expect(
    Buffer.compare(await readFile((await received.path())!), Buffer.from(FAKE_ADECCA_FILE))
  ).toBe(0);
  await expect(download).toBeEnabled();
  await capture("file");
  await page.goBack();
  await expect(course).toBeVisible();
  await page.goForward();
  await expect(page.locator("summary").filter({ hasText: ACTIVITY })).toBeVisible();

  await controlAdecca("expire=1");
  await page.getByRole("button", { name: "Actualizar contenido", exact: true }).click();
  await expect(
    page.getByText(/Tu sesión de ADECCA venció\. Vuelve a conectarla desde/)
  ).toBeVisible();
  await page.getByRole("button", { name: "Ramos de ADECCA", exact: true }).click();
  await expect(page.getByText("Tu sesión de ADECCA venció", { exact: true })).toBeVisible();
  await expect(course).toBeVisible();
  expect((await page.request.get("/api/auth/me")).status()).toBe(200);
  await course.click();
  await expect(page.locator("summary").filter({ hasText: ACTIVITY })).toBeVisible();
  await page.getByRole("button", { name: "Ramos de ADECCA", exact: true }).click();
  await capture("expired");
  await page.getByRole("button", { name: "Volver a conectar", exact: true }).click();
  await submitCredentials(page, "qa.estudiante");
  await expect(page.getByRole("button", { name: "Actualizar ramos", exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await capture("reconnected");

  await page.getByRole("button", { name: "Desconectar ADECCA", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "¿Desconectar ADECCA?" });
  await expect(dialog).toBeVisible();
  await capture("disconnect");
  await controlAdecca("down=1");
  await dialog.getByRole("button", { name: "Desconectar", exact: true }).click();
  await expect(heading(page, "Conectar ADECCA")).toBeVisible({ timeout: 30_000 });
  await controlAdecca();
  await capture("disconnected");
  expect(requests.join("\n")).not.toContain(FAKE_ADECCA_PASSWORD);
  expect(requests.join("\n")).not.toMatch(/enlace-|qa\.estudiante/);
}

async function partialFailure(page: Page, capture: Capture) {
  await connect(page, "qa.estudiante");
  await controlAdecca("courseFailure=1");
  await page.getByRole("button", { name: /Cálculo & Álgebra/ }).click();
  await expect(page.getByText("Aún no tenemos el contenido de este ramo")).toBeVisible({
    timeout: 30_000,
  });
  await capture("course-error");
  await controlAdecca();
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  const folder = page.getByText("Unidad 1: Introducción", { exact: true });
  await expect(folder).toBeVisible();
  await capture("recovered");
  await controlAdecca("courseFailure=1");
  await page.getByRole("button", { name: "Actualizar contenido", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ves lo último" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(folder).toBeVisible();
  await capture("stale");
  await page.getByRole("button", { name: "Ramos de ADECCA", exact: true }).click();
  const release = await holdRequest(page, "**/api/adecca/courses");
  await page.getByRole("button", { name: "Actualizar ramos", exact: true }).click();
  await expect(page.getByRole("button", { name: "Actualizando…", exact: true })).toBeDisabled();
  await capture("syncing");
  await controlAdecca("down=1");
  await release();
  await expect(page.getByRole("alert").filter({ hasText: "ADECCA no responde" })).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.getByRole("button", { name: /Cálculo & Álgebra/ })).toBeVisible();
  await capture("unavailable");
  await controlAdecca();
}

// Implements: REQ-ADECCA-31
export async function adeccaScenario(page: Page, scenario: QaScenario, capture: Capture) {
  if (scenario.area !== "adecca") return false;
  const { id } = scenario;
  await controlAdecca();

  if (id === "adecca.access-persistence") {
    await accessJourney(page, capture);
    return true;
  }

  if (id === "adecca.access-teacher") {
    await page.goto("/");
    await page.getByRole("button", { name: "Ingresar con ADECCA", exact: true }).click();
    await accept(page);
    await submitCredentials(page, "qa.docente");
    await expect(page.locator("#adecca-access-error")).toContainText("solo para estudiantes");
    expect((await (await page.request.get("/api/auth/me")).json()).user ?? null).toBeNull();
    return true;
  }

  if (id === "adecca.journey-persistence") {
    await journey(page, capture);
    return true;
  }

  if (id === "adecca.email") {
    await openAdecca(page);
    await accept(page);
    await submitCredentials(page, "qa.sincorreo");
    await expect(page.locator("#adecca-access-error")).toContainText("no muestra un correo");
    await capture("email-missing");
    await submitCredentials(page, "qa.otro");
    await expect(page.locator("#adecca-access-error")).toContainText("no coincide");
    await capture("email-mismatch");
    return true;
  }

  if (id === "adecca.already-linked") {
    const linked = await page.request.post("/api/auth/adecca", {
      headers: { Origin: new URL(page.url()).origin },
      data: {
        identifier: "qa.estudiante",
        password: FAKE_ADECCA_PASSWORD,
        consentVersion: ADECCA_CONSENT_VERSION,
      },
    });
    expect(linked.status()).toBe(200);
    await openAdecca(page);
    await accept(page);
    await submitCredentials(page, "qa.repetida");
    await expect(page.locator("#adecca-access-error")).toContainText("ya está conectada a otra");
    return true;
  }

  if (id === "adecca.partial-failure") {
    await partialFailure(page, capture);
    return true;
  }

  if (id === "adecca.empty") {
    await connect(page, "qa.vacia");
    await expect(page.getByText("Sin ramos actuales", { exact: true })).toBeVisible();
    return true;
  }

  if (id === "adecca.loading") {
    const release = await holdRequest(page, CONNECTION);
    await openAdecca(page);
    await expect(page.getByLabel("Cargando tu conexión con ADECCA…")).toBeVisible();
    await capture("loading");
    await release();
    await expect(heading(page, "Conectar ADECCA")).toBeVisible();
    return true;
  }

  if (id === "adecca.load-error") {
    await controlledError(page, CONNECTION);
    await openAdecca(page);
    await expect(page.getByText("No pudimos abrir tu conexión", { exact: true })).toBeVisible();
    await capture("error");
    await page.unroute(CONNECTION);
    await page.getByRole("button", { name: "Reintentar", exact: true }).click();
    await expect(heading(page, "Conectar ADECCA")).toBeVisible();
    await capture("recovered");
    return true;
  }

  if (id === "adecca.paused" || id === "adecca.external") {
    const paused = id === "adecca.paused";
    await page.route(CONNECTION, (route) =>
      route.fulfill({
        json: paused ? { state: "unavailable" } : { state: "disconnected", eligible: false },
      })
    );
    await openAdecca(page);
    await expect(
      page.getByText(paused ? "La conexión está en pausa" : "Tu cuenta usa un correo externo", {
        exact: true,
      })
    ).toBeVisible();
    await expect(password(page)).toHaveCount(0);
    return true;
  }
  throw new Error(`QA_ADECCA_UNKNOWN: ${id}`);
}
