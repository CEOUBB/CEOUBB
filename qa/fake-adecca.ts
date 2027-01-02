import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { QA_USERS } from "./fixtures.ts";

// Implements: REQ-ADECCA-31
export const FAKE_ADECCA_PASSWORD = "Adecca-sintética-2027";
export const FAKE_ADECCA_FILE = Uint8Array.from({ length: 4096 }, (_, index) =>
  index < 5 ? [0x25, 0x50, 0x44, 0x46, 0x2d][index]! : (index * 31) % 256
);

type Person = { id: string; email: string | null; names: string; surnames: string };

export const FAKE_ADECCA_PEOPLE = {
  "qa.estudiante": {
    id: "9001",
    email: QA_USERS.student.email,
    names: "Estudiante",
    surnames: "QA",
  },
  "qa.nueva": {
    id: "9002",
    email: "QA.Nueva@alumnos.ubiobio.cl",
    names: "Estudiante nueva",
    surnames: "QA",
  },
  "qa.otro": {
    id: "9003",
    email: QA_USERS.assistant.email,
    names: "Otro estudiante",
    surnames: "QA",
  },
  "qa.sincorreo": { id: "9004", email: null, names: "Sin correo", surnames: "QA" },
  "qa.docente": { id: "9005", email: QA_USERS.teacher.email, names: "Docente", surnames: "QA" },
  "qa.admin": { id: "9006", email: QA_USERS.owner.email, names: "Admin", surnames: "QA" },
  "qa.repetida": {
    id: "9001",
    email: QA_USERS.outsider.email,
    names: "Cuenta repetida",
    surnames: "QA",
  },
  "qa.vacia": {
    id: "9007",
    email: QA_USERS.outsider.email,
    names: "Sin ramos",
    surnames: "QA",
  },
} satisfies Record<string, Person>;

const TREE = [
  {
    id: 501,
    name: "Unidad 1: Introducción",
    type: "folder",
    folders: [
      { id: 601, name: "Apuntes y guías", type: "item", icono: "recursos", visitado: false },
      { id: 602, name: "Control de lectura 'A'", type: "item", icono: "cuestionario" },
      { id: 603, name: "Lecturas pendientes", type: "item", icono: "recursos" },
    ],
  },
  { id: 502, name: "Unidad 2: Aplicaciones", type: "folder", folders: [] },
  { id: 604, name: "Programa del ramo", type: "item", icono: "recursos", is_owner: false },
];

const loginPage = '<html><form id="login_adecca" method="post"></form></html>';
const entities: Record<string, string> = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" };
const escapeHtml = (value: string) => value.replace(/[&"<>]/g, (character) => entities[character]!);
const html = (body: string, headers: HeadersInit = {}) =>
  new Response(body, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });
const redirect = (location: string, cookie?: string) =>
  new Response(null, {
    status: 302,
    headers: { location, ...(cookie ? { "set-cookie": cookie } : {}) },
  });

export type FakeAdeccaState = {
  down: boolean;
  courseFailure: boolean;
  sessionSeconds: number;
  requests: string[];
};

export function createFakeAdecca() {
  const sessions = new Map<string, Person>();
  const state: FakeAdeccaState = {
    down: false,
    courseFailure: false,
    sessionSeconds: 14_400,
    requests: [],
  };
  let counter = 0;

  const sessionCookie = (value: string, seconds = state.sessionSeconds) =>
    `ubb_adecca_exp=${value}; path=/; Max-Age=${seconds}`;

  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname}`;
    state.requests.push(route);
    const cookie = /(?:^|; )ubb_adecca_exp=([^;]+)/.exec(request.headers.get("cookie") ?? "")?.[1];
    const person = cookie ? sessions.get(cookie) : undefined;

    if (route === "GET /session/login")
      return html(loginPage, { "set-cookie": sessionCookie(`anonima-${++counter}`, 14_400) });

    if (route === "POST /session/do_login") {
      const form = new URLSearchParams(await request.text());
      const password = form.get("real-password") ?? "";
      const alias = form.get("username") ?? "";
      const found = Object.entries(FAKE_ADECCA_PEOPLE).find(([name]) => name === alias)?.[1];

      if (
        !cookie ||
        !found ||
        password !== FAKE_ADECCA_PASSWORD ||
        form.get("password") !== Buffer.from(password, "latin1").toString("base64")
      )
        return redirect("/session/login");
      const token = `sesion-${++counter}`;
      sessions.set(token, found);
      return redirect("/cursos", sessionCookie(token));
    }

    if (route === "GET /session/logout") {
      if (cookie) sessions.delete(cookie);
      return redirect("/session/login", "ubb_adecca_exp=; path=/; Max-Age=0");
    }

    if (!person) {
      return url.pathname.startsWith("/async/")
        ? new Response("session expired", { status: 401 })
        : redirect("/session/login");
    }

    if (route === "GET /cursos") {
      const names = person.id === "9007" ? [] : ["Cálculo & Álgebra", "Física I"];
      const courses = names.map(
        (name, index) =>
          `<div class="col currentsCourses" data-courseid="${100 + index}" data-coursename="${escapeHtml(name)}" data-coursecoordinator="Coordinación sintética" data-courseparticipants="35" data-coursecity="Concepci&oacute;n" data-courseperiod="2026 - 2" data-sectionadecca="main"></div>`
      );
      return html(
        `<a href="/session/logout">Salir</a><img src="/perfil/img/${person.id}/thumb">${courses.join("")}`
      );
    }

    if (route === "GET /perfil") {
      const email = person.email
        ? `<span data-type="email" data-name="correo_oficial" class="onlyadmin">${escapeHtml(person.email)}</span>`
        : "";
      return html(
        `<a href="/session/logout">Salir</a><span data-name="nombres" class="editable">${person.names}</span><span data-name="apellidos" class="editable">${person.surnames}</span>${email}`
      );
    }

    if (/^GET \/curso\/\d+$/.test(route)) {
      if (state.courseFailure) return new Response("Error interno", { status: 500 });
      const tree = url.pathname.endsWith("/100") ? TREE : [];
      const literal = JSON.stringify(tree).replace(/[\\']/g, "\\$&");
      return html(`<script>var arbol = JSON.parse('${literal}');</script>`);
    }

    const activity = /^GET \/curso\/(\d+)\/modulo\/(\d+)$/.exec(route);

    if (activity)
      return html(
        `<script>$.ajax({ url: '${url.origin}/async/archivos/get_archivos',\ntype: 'post',\ndata: {\nid_modulo: ${activity[2]},\nid_usuario: null\n} });</script>`
      );

    if (route === "POST /async/archivos/get_archivos") {
      const moduleId = new URLSearchParams(await request.text()).get("id_modulo");

      if (moduleId === "603") return Response.json([]);
      return Response.json([
        {
          id: Number(`${moduleId}1`),
          description: "Versión sintética",
          link: `<a href="${url.origin}/file/download/enlace-${moduleId}="><img alt=""/> Apunte &amp; ejercicios.pdf</a>`,
          size: "4 KB",
          date: "2026-09-01",
        },
      ]);
    }

    if (url.pathname.startsWith("/file/download/enlace-"))
      return new Response(FAKE_ADECCA_FILE, { headers: { "content-type": "application/pdf" } });
    return new Response("No existe", { status: 404 });
  }

  return {
    state,
    handle,
    expireSessions: () => sessions.clear(),
  };
}

async function serve(port: number) {
  const adecca = createFakeAdecca();
  const server = createServer(async (incoming, outgoing) => {
    const chunks: Buffer[] = [];

    for await (const chunk of incoming) chunks.push(chunk);
    const url = new URL(incoming.url ?? "/", `http://127.0.0.1:${port}`);

    if (url.pathname === "/__qa") {
      adecca.state.down = url.searchParams.get("down") === "1";
      adecca.state.courseFailure = url.searchParams.get("courseFailure") === "1";

      if (url.searchParams.get("expire") === "1") adecca.expireSessions();
      outgoing.writeHead(204).end();
      return;
    }

    if (adecca.state.down) {
      incoming.socket.destroy();
      return;
    }
    const method = incoming.method ?? "GET";
    const response = await adecca.handle(
      new Request(url, {
        method,
        headers: new Headers(
          Object.entries(incoming.headers).flatMap(([name, value]) =>
            typeof value === "string" ? [[name, value] as [string, string]] : []
          )
        ),
        body: method === "GET" ? undefined : Buffer.concat(chunks),
      })
    );
    const cookies = response.headers.getSetCookie();
    outgoing.writeHead(response.status, {
      ...Object.fromEntries(response.headers),
      ...(cookies.length ? { "set-cookie": cookies } : {}),
    });
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  });
  server.listen(port, "127.0.0.1");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const origin = new URL(process.env.ADECCA_ORIGIN ?? "");

  if (process.env.CEOUBB_QA !== "1" || origin.hostname !== "127.0.0.1")
    throw new Error("El ADECCA sintético sólo se ejecuta en el entorno QA desechable.");
  await serve(Number(origin.port));
}
