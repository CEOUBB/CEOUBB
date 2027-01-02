import { z } from "zod";
import { resolveQaRuntime, type QaEnvironment } from "../qa-runtime.ts";
import type { AdeccaFailure, AdeccaNode } from "./live-contract.ts";

const PRODUCTION_ORIGIN = "https://adecca.ubiobio.cl";
const USER_AGENT = "CEOUBB/1.0 (+https://ceoubb.com)";
const MAX_REDIRECTS = 5;
const MAX_ATTEMPTS = 3;
const MAX_REQUESTS = 20;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_COURSES = 60;
const MAX_TREE_DEPTH = 10;
const MAX_TREE_NODES = 2000;
const MAX_MODULE_FILES = 200;
const MAX_SESSION_MS = 4 * 60 * 60 * 1000;
const READ_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const LOGOUT_TIMEOUT_MS = 5_000;
const LOGIN_PATH = "/session/do_login";
const FILES_PATH = "/async/archivos/get_archivos";
const UNOPENED_CONNECTION_CODES = ["UND_ERR_CONNECT_TIMEOUT", "ETIMEDOUT", "ECONNREFUSED"];
const UNOPENED_CONNECTION_STATUSES = [521, 523];

export const MAX_ADECCA_FILE_BYTES = 50 * 1024 * 1024;

export class AdeccaError extends Error {
  readonly reason: AdeccaFailure;

  constructor(reason: AdeccaFailure, detail: string = reason) {
    super(detail);
    this.name = "AdeccaError";
    this.reason = reason;
  }
}

// Implements: REQ-ADECCA-23
export function adeccaOrigin(environment: QaEnvironment = process.env): string {
  const override = environment.ADECCA_ORIGIN;

  if (!override) return PRODUCTION_ORIGIN;

  if (!resolveQaRuntime(environment) || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(override)) {
    throw new Error("ADECCA_ORIGIN sólo se admite en el entorno QA desechable y en loopback.");
  }
  return override;
}

const sessionSchema = z.object({
  cookies: z.record(z.string(), z.string()),
  expiresAt: z.number().int().positive(),
});

export type AdeccaSession = z.infer<typeof sessionSchema>;

export function parseAdeccaSession(serialized: string): AdeccaSession {
  return sessionSchema.parse(JSON.parse(serialized));
}

type LiveCourse = {
  adeccaCourseId: string;
  name: string;
  coordinator: string;
  period: string;
  campus: string;
};

export type LiveFile = {
  adeccaFileId: string;
  name: string;
  size: string;
  date: string;
  description: string;
  link: string;
};

type Attempt<T> = { response: Response; value: T };

// Implements: REQ-ADECCA-23, REQ-ADECCA-24, REQ-ADECCA-27
export class AdeccaClient {
  #cookies = new Map<string, string>();
  #expiresAt = 0;
  #requests = 0;
  #origin = adeccaOrigin();
  #retryDelayMs: number;

  constructor(options: { session?: AdeccaSession; retryDelayMs?: number } = {}) {
    this.#retryDelayMs = options.retryDelayMs ?? 1000;

    if (!options.session) return;
    this.#cookies = new Map(Object.entries(options.session.cookies));
    this.#expiresAt = options.session.expiresAt;
  }

  get session(): AdeccaSession {
    return { cookies: Object.fromEntries(this.#cookies), expiresAt: this.#expiresAt };
  }

  async login(identifier: string, password: string): Promise<void> {
    this.#cookies.clear();
    this.#expiresAt = Date.now() + MAX_SESSION_MS;
    await this.#text("/session/login", {}, false);
    const html = await this.#text(
      LOGIN_PATH,
      {
        method: "POST",
        body: new URLSearchParams({
          username: formatRut(identifier),
          "real-password": password,
          password: Buffer.from(
            password,
            /^[\0-\xff]*$/.test(password) ? "latin1" : "utf8"
          ).toString("base64"),
        }),
      },
      false
    );

    if (html.includes("/session/logout")) return;
    this.#cookies.clear();
    throw new AdeccaError("credentials");
  }

  async logout(): Promise<void> {
    await this.#request("/session/logout", {}, readText, 1);
    this.#cookies.clear();
  }

  async courses(): Promise<{ adeccaUserId: string; courses: LiveCourse[] }> {
    const html = await this.#text("/cursos");
    return { adeccaUserId: parseUserId(html), courses: parseCourses(html) };
  }

  async profile(): Promise<{ email: string; name: string }> {
    return parseProfile(await this.#text("/perfil"));
  }

  async courseTree(courseId: string): Promise<AdeccaNode[]> {
    return parseTree(await this.#text(`/curso/${numericId(courseId)}`));
  }

  async moduleFiles(courseId: string, moduleId: string): Promise<LiveFile[]> {
    const page = await this.#text(`/curso/${numericId(courseId)}/modulo/${numericId(moduleId)}`);
    const { method, parameters } = parsePageRequest(page, FILES_PATH.slice(1));
    const fields = new URLSearchParams(parameters);
    const headers = { "X-Requested-With": "XMLHttpRequest" };
    const json =
      method === "GET"
        ? await this.#text(`${FILES_PATH}?${fields}`, { headers })
        : await this.#text(FILES_PATH, { method: "POST", body: fields, headers });
    return parseFiles(json);
  }

  async download(link: string): Promise<Response> {
    const url = downloadUrl(link, this.#origin);
    const { response } = await this.#request(url.pathname + url.search, {}, async () => null);

    if (response.headers.get("content-type")?.startsWith("text/html")) {
      requireSession(await readText(response));
      throw new AdeccaError("unexpected", "ADECCA devolvió una página en lugar del archivo.");
    }
    return response;
  }

  async #text(path: string, init: RequestInit = {}, authenticated = true): Promise<string> {
    const { value } = await this.#request(path, init, readText);

    if (authenticated) requireSession(value);
    return value;
  }

  async #request<T>(
    path: string,
    init: RequestInit,
    read: (response: Response) => Promise<T>,
    attempts = MAX_ATTEMPTS
  ): Promise<Attempt<T>> {
    let url = new URL(path, this.#origin);
    let current = init;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (url.origin !== this.#origin)
        throw new AdeccaError("unexpected", "ADECCA redirigió a otro origen.");

      const headers = new Headers(current.headers);
      headers.set("User-Agent", USER_AGENT);

      if (this.#cookies.size)
        headers.set(
          "Cookie",
          [...this.#cookies].map(([name, value]) => `${name}=${value}`).join("; ")
        );

      const attempt = await this.#attempt(
        url,
        { ...current, headers, redirect: "manual", cache: "no-store" },
        read,
        attempts
      );
      const { response } = attempt;
      this.#storeCookies(response.headers.getSetCookie());
      const location =
        response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;

      if (location) {
        const target = URL.parse(location, url);

        if (!target) throw new AdeccaError("unexpected", "ADECCA redirigió a un destino inválido.");
        url = target;

        if (response.status !== 307 && response.status !== 308) current = {};
        continue;
      }

      if (response.status === 401) throw new AdeccaError("expired");

      if (!response.ok)
        throw new AdeccaError(
          "unexpected",
          `ADECCA respondió ${response.status} en ${printablePath(url)}.`
        );
      return attempt as Attempt<T>;
    }

    throw new AdeccaError("unexpected", "ADECCA redirigió demasiadas veces.");
  }

  async #attempt<T>(
    url: URL,
    init: RequestInit,
    read: (response: Response) => Promise<T>,
    attempts: number
  ): Promise<Attempt<T | null>> {
    const timeout = requestTimeout(url.pathname);
    const isLogin = url.pathname === LOGIN_PATH;

    for (let attempt = 1; ; attempt++) {
      if (++this.#requests > MAX_REQUESTS)
        throw new AdeccaError("unavailable", "Se agotaron las solicitudes a ADECCA.");
      let failure: string;
      let repeatable = !isLogin;

      try {
        const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });

        if (response.status < 520 || response.status > 527) {
          if (response.ok) return { response, value: await read(response) };
          await response.body?.cancel();
          return { response, value: null };
        }

        await response.body?.cancel();
        failure = String(response.status);
        repeatable ||= UNOPENED_CONNECTION_STATUSES.includes(response.status);
      } catch (error) {
        if (error instanceof AdeccaError) throw error;
        failure = networkCode(error);
        repeatable ||= UNOPENED_CONNECTION_CODES.includes(failure);
      }

      if (!repeatable || attempt >= attempts)
        throw new AdeccaError(
          "unavailable",
          `ADECCA no respondió en ${printablePath(url)} (${failure}).`
        );
      await new Promise((resolve) => setTimeout(resolve, this.#retryDelayMs * attempt));
    }
  }

  #storeCookies(lines: string[]): void {
    for (const line of lines) {
      const [pair = "", ...attributes] = line.split(";");
      const cut = pair.indexOf("=");

      if (cut < 1) continue;
      const name = pair.slice(0, cut).trim();
      const expiresAt = cookieExpiry(attributes);

      if (expiresAt !== null && expiresAt <= Date.now()) {
        this.#cookies.delete(name);
        continue;
      }
      this.#cookies.set(name, pair.slice(cut + 1).trim());

      if (expiresAt !== null) this.#expiresAt = Math.min(this.#expiresAt, expiresAt);
    }
  }
}

function cookieExpiry(attributes: string[]): number | null {
  const value = (name: string) =>
    attributes
      .map((attribute) => attribute.trim())
      .find((attribute) => attribute.toLowerCase().startsWith(`${name}=`))
      ?.slice(name.length + 1);
  const maxAge = value("max-age");

  if (maxAge !== undefined && /^-?\d+$/.test(maxAge)) return Date.now() + Number(maxAge) * 1000;
  const expires = Date.parse(value("expires") ?? "");
  return Number.isFinite(expires) ? expires : null;
}

function requestTimeout(path: string): number {
  if (path.startsWith("/file/")) return DOWNLOAD_TIMEOUT_MS;
  return path === "/session/logout" ? LOGOUT_TIMEOUT_MS : READ_TIMEOUT_MS;
}

function networkCode(error: unknown): string {
  if (!(error instanceof Error)) return "desconocido";
  const cause = z.object({ code: z.string() }).safeParse(error.cause);
  return cause.success ? cause.data.code : error.name;
}

function printablePath(url: URL): string {
  return url.pathname.startsWith("/file/") ? "/file/download" : url.pathname;
}

async function readText(response: Response): Promise<string> {
  if (!response.body) return "";
  const decoder = new TextDecoder();
  let text = "";

  for await (const chunk of limitBytes(response.body, MAX_TEXT_BYTES)) {
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

// Implements: REQ-ADECCA-29
export function limitBytes(
  body: ReadableStream<Uint8Array>,
  limit: number
): ReadableStream<Uint8Array> {
  let total = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;

        if (total > limit) throw new AdeccaError("too-large");
        controller.enqueue(chunk);
      },
    })
  );
}

function requireSession(html: string): void {
  if (html.includes('id="login_adecca"')) throw new AdeccaError("expired");
}

function numericId(value: string): string {
  if (!/^\d{1,20}$/.test(value))
    throw new AdeccaError("unexpected", "Identificador de ADECCA inválido.");
  return value;
}

const text = (maximum: number) =>
  z
    .string()
    .nullish()
    .transform((value) => cleanText(value ?? "").slice(0, maximum));
const identifier = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,20}$/));

const courseSchema = z.object({
  adeccaCourseId: identifier,
  name: text(200).pipe(z.string().min(1)),
  coordinator: text(200),
  period: text(80),
  campus: text(80),
});
const nodeSchema = z.object({
  id: identifier,
  name: text(300),
  type: z.enum(["folder", "item"]),
  icono: text(60),
  folders: z.array(z.unknown()).nullish(),
});
const fileSchema = z.object({
  id: identifier,
  description: text(1000),
  link: z.string().max(4000),
  size: z.union([z.string(), z.number()]).nullish(),
  date: text(60),
});

function parseWith<T>(schema: z.ZodType<T>, value: unknown, subject: string): T {
  const result = schema.safeParse(value);

  if (!result.success)
    throw new AdeccaError("unexpected", `ADECCA devolvió ${subject} con un formato desconocido.`);
  return result.data;
}

function parseJson(value: string, subject: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    throw new AdeccaError(
      "unexpected",
      `ADECCA no devolvió JSON para ${subject} (${value.length} caracteres).`
    );
  }
}

export function parseCourses(html: string): LiveCourse[] {
  const tags = html.match(/<div\b[^>]*\bclass="[^"]*\bcurrentsCourses\b[^"]*"[^>]*>/g) ?? [];

  if (!tags.length && !html.includes("/session/logout"))
    throw new AdeccaError("unexpected", "ADECCA devolvió una página de cursos desconocida.");

  const courses = tags.map((tag) => {
    const data = (name: string) => decodeEntities(attribute(tag, `data-${name}`) ?? "");
    return {
      adeccaCourseId: data("courseid"),
      name: data("coursename"),
      coordinator: data("coursecoordinator"),
      period: data("courseperiod"),
      campus: data("coursecity"),
    };
  });
  const parsed = parseWith(z.array(courseSchema).max(MAX_COURSES), courses, "los cursos");
  return [...new Map(parsed.map((course) => [course.adeccaCourseId, course])).values()];
}

// Implements: REQ-ADECCA-22
export function parseUserId(html: string): string {
  const ids = new Set(
    [...html.matchAll(/["'/]perfil\/img\/(\d{1,20})\/thumb/g)].map(([, id]) => id)
  );
  const [id] = ids;

  if (ids.size !== 1 || !id)
    throw new AdeccaError("unexpected", "ADECCA no entregó un identificador de usuario único.");
  return id;
}

// Implements: REQ-ADECCA-22
export function parseProfile(html: string): { email: string; name: string } {
  const field = (name: string) =>
    [...html.matchAll(/<span\b[^>]*>/g)].flatMap((match) =>
      attribute(match[0], "data-name") === name
        ? [
            {
              className: attribute(match[0], "class") ?? "",
              value: cleanText(
                decodeEntities(/^[^<]*/.exec(html.slice(match.index + match[0].length))?.[0] ?? "")
              ),
            },
          ]
        : []
    );
  const emails = field("correo_oficial");
  const declared = html.match(/data-name\s*=\s*["']?correo_oficial/gi) ?? [];

  if (declared.length !== emails.length || emails.length > 1)
    throw new AdeccaError("unexpected", "ADECCA entregó un correo institucional ambiguo.");

  if (emails[0] && /\beditable\b/i.test(emails[0].className))
    throw new AdeccaError("unexpected", "ADECCA presentó el correo institucional como editable.");
  const name = ["nombres", "apellidos"].map((part) => field(part)[0]?.value ?? "").join(" ");
  return { email: emails[0]?.value ?? "", name: cleanText(name).slice(0, 120) };
}

export function parseTree(html: string): AdeccaNode[] {
  const literal = html.match(/\barbol\s*=\s*JSON\.parse\('((?:\\[\s\S]|[^'\\])*)'\)/)?.[1];

  if (literal === undefined)
    throw new AdeccaError("unexpected", "ADECCA no entregó el árbol de contenidos.");
  const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };
  const json = literal.replace(
    /\\(?:u([0-9a-f]{4})|x([0-9a-f]{2})|([\s\S]))/gi,
    (_match, unicode?: string, hex?: string, character?: string) => {
      const code = unicode ?? hex;
      return code
        ? String.fromCharCode(parseInt(code, 16))
        : (escapes[character ?? ""] ?? character ?? "");
    }
  );
  let count = 0;

  const visit = (value: unknown, depth: number): AdeccaNode => {
    const node = parseWith(nodeSchema, value, "el árbol");

    if (++count > MAX_TREE_NODES || depth > MAX_TREE_DEPTH)
      throw new AdeccaError("unexpected", "El árbol de ADECCA excede el límite admitido.");
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      icon: node.icono,
      children: (node.folders ?? []).map((child) => visit(child, depth + 1)),
    };
  };
  const roots = parseWith(z.array(z.unknown()), parseJson(json, "el árbol"), "el árbol");
  return roots.map((node) => visit(node, 1));
}

export function parsePageRequest(
  html: string,
  path: string
): { method: "GET" | "POST"; parameters: Record<string, string> } {
  const start = html.indexOf(path);
  const block =
    start < 0 ? "" : html.slice(Math.max(0, html.lastIndexOf("ajax", start)), start + 600);
  const data = block.match(/\bdata["']?\s*:\s*\{([^}]*)\}/);
  const pairs = [
    ...(data?.[1] ?? "").matchAll(
      /["']?(\w+)["']?\s*:\s*(?:"([^"]*)"|'([^']*)'|(\d+|null|true|false)(?=\s*(?:,|$)))/g
    ),
  ];

  if (!data || !pairs.length)
    throw new AdeccaError("unexpected", "ADECCA cambió la página de la actividad.");
  const method = block.slice(0, data.index).match(/\b(?:type|method)["']?\s*:\s*["'](\w+)/)?.[1];
  return {
    method: method?.toUpperCase() === "POST" ? "POST" : "GET",
    parameters: Object.fromEntries(
      pairs.map(([, key, double, single, literal]) => [
        key,
        double ?? single ?? (literal === "null" ? "" : literal),
      ])
    ),
  };
}

export function parseFiles(json: string): LiveFile[] {
  const files = parseWith(
    z.array(fileSchema).max(MAX_MODULE_FILES),
    parseJson(json, "los archivos"),
    "los archivos"
  );
  return files.map((file) => {
    const href = attribute(file.link.match(/<a\b[^>]*>/i)?.[0] ?? "", "href");

    if (!href) throw new AdeccaError("unexpected", "ADECCA entregó un archivo sin enlace.");
    const link = decodeEntities(href);
    downloadUrl(link, adeccaOrigin());
    return {
      adeccaFileId: file.id,
      name: safeFileName(decodeEntities(file.link.replace(/<[^>]*>/g, ""))),
      size: cleanText(String(file.size ?? "")).slice(0, 40),
      date: file.date,
      description: file.description,
      link,
    };
  });
}

function downloadUrl(link: string, origin: string): URL {
  const url = URL.parse(link, origin);

  if (url?.origin !== origin || !url.pathname.startsWith("/file/download/"))
    throw new AdeccaError("unexpected", "ADECCA entregó un enlace de archivo inesperado.");
  return url;
}

function safeFileName(value: string): string {
  const name = cleanText(value)
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/^\.+/, "")
    .slice(-160);
  return name.toWellFormed() || "archivo-adecca";
}

export function formatRut(value: string): string {
  const original = value.trim();
  const compact = original.replace(/[.\-\s]/g, "").toUpperCase();

  if (!/^\d{7,8}[\dK]$/.test(compact)) return original;
  const digits = compact.slice(0, -1);
  const sum = [...digits]
    .reverse()
    .reduce((total, digit, index) => total + Number(digit) * (2 + (index % 6)), 0);
  const remainder = 11 - (sum % 11);
  const check = remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);

  if (check !== compact.at(-1)) return original;
  return `${digits.replace(/\B(?=(\d{3})+$)/g, ".")}-${check}`;
}

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
}

function cleanText(value: string): string {
  return value
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  const characters = "áéíóúñüÁÉÍÓÚÑÜ";
  const names =
    "aacute eacute iacute oacute uacute ntilde uuml Aacute Eacute Iacute Oacute Uacute Ntilde Uuml";

  for (const [index, name] of names.split(" ").entries()) named[name] = characters[index]!;
  return value.replace(
    /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi,
    (match, hex?: string, decimal?: string, name?: string) => {
      if (name) return named[name] ?? match;
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
  );
}
