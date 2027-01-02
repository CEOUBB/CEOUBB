import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, openSync, closeSync, readdirSync } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  cp,
  symlink,
  rm,
  lstat,
  realpath,
} from "node:fs/promises";
import { resolve, join, delimiter, relative, sep, isAbsolute } from "node:path";
import { resolveQaRuntime } from "../../lib/qa-runtime.ts";

const require = createRequire(import.meta.url);

export function chromiumExecutable(headless = true) {
  const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const [, revision] =
    /chromium-(\d+)/.exec(require("@playwright/test").chromium.executablePath()) ?? [];

  if (!browsers || !revision) return undefined;
  const build = headless ? "chromium_headless_shell-" : "chromium-";

  if (!existsSync(browsers) || existsSync(join(browsers, build + revision))) return undefined;
  const folder = readdirSync(browsers).findLast((name) => name.startsWith(build));
  const binary =
    folder &&
    readdirSync(join(browsers, folder), { recursive: true }).find((path) =>
      /[\\/](?:chrome|chrome-headless-shell|headless_shell)$/.test(String(path))
    );
  return binary ? join(browsers, folder, String(binary)) : undefined;
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// Implements: REQ-QA-02
export function within(parent, child) {
  const path = relative(resolve(parent), resolve(child));
  if (
    !path ||
    isAbsolute(path) ||
    path === ".." ||
    path.startsWith(`..${sep}`) ||
    resolve(parent, path) !== resolve(child)
  )
    throw new Error("QA_PATH_REFUSED: expected a child of the owned run directory.");
  return resolve(child);
}

export async function freePort() {
  const server = createServer();
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", done);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Cannot allocate a QA port.");
  const port = address.port;
  await new Promise((done, reject) => server.close((error) => (error ? reject(error) : done())));
  return port;
}

// Implements: REQ-QA-02, REQ-QA-09
/** @param {Record<string, string | undefined>} inherited */
export async function localEnvironment(
  root,
  runDir,
  ports,
  inherited = process.env,
  mode = "development"
) {
  if (mode !== "development" && mode !== "production")
    throw new Error("QA_CONFIG_INVALID: application mode must be development or production.");
  within(join(root, ".qa"), runDir);
  /** @type {Record<string, string | undefined>} */
  const environment = {};
  const osKeys =
    /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PNPM_HOME|COREPACK_HOME|JAVA_HOME|PROGRAMFILES|PROGRAMFILES\(X86\)|SYSTEMDRIVE|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|CI|GITHUB_ACTIONS|TERM|LANG|LC_ALL|FUNCTIONS_DISCOVERY_TIMEOUT|NODE_EXTRA_CA_CERTS|PLAYWRIGHT_BROWSERS_PATH|DISPLAY|WAYLAND_DISPLAY|XAUTHORITY)$/i;
  for (const [key, value] of Object.entries(inherited))
    if (osKeys.test(key) && value !== undefined) environment[key] = value;
  // Define dotenv keys as empty so Next cannot reload production credentials from this checkout.
  for (const file of [
    ".env",
    ".env.local",
    ".env.development",
    ".env.development.local",
    ".env.production",
    ".env.production.local",
    ".env.example",
  ]) {
    const body = await readFile(join(root, file), "utf8").catch(() => "");
    for (const match of body.matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm))
      environment[match[1]] = "";
  }
  const project = "demo-ceoubb-qa";
  const host = (port) => `127.0.0.1:${port}`;
  const applicationOrigin = `http://${mode === "production" ? "localhost" : "127.0.0.1"}:${ports.app}`;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  Object.assign(environment, {
    NODE_ENV: mode,
    NEXT_TELEMETRY_DISABLED: "1",
    FIREBASE_CLI_DISABLE_UPDATE_CHECK: "true",
    FIREBASE_CLI_DISABLE_USAGE_REPORTING: "true",
    METADATA_SERVER_DETECTION: "none",
    FUNCTIONS_DISCOVERY_TIMEOUT: inherited.FUNCTIONS_DISCOVERY_TIMEOUT ?? "60",
    GCLOUD_PROJECT: project,
    GOOGLE_CLOUD_PROJECT: project,
    CEOUBB_QA: "1",
    NEXT_PUBLIC_CEOUBB_QA: "1",
    CEOUBB_ENVIRONMENT: "development",
    NEXT_PUBLIC_CEOUBB_ENVIRONMENT: "development",
    NEXT_PUBLIC_CEOUBB_ACTIVITY_PROJECTION: "enabled",
    NEXT_PUBLIC_CEOUBB_ADECCA: inherited.QA_ADECCA === "disabled" ? "" : "enabled",
    ADECCA_ORIGIN: `http://${host(ports.adecca)}`,
    ADECCA_SESSION_KEY: randomBytes(32).toString("base64"),
    CEOUBB_QA_DIST_DIR: `${relative(root, runDir).replaceAll("\\", "/")}/next`,
    TURSO_DATABASE_URL: `file:${join(runDir, "local.db").replaceAll("\\", "/")}`,
    TURSO_AUTH_TOKEN: "",
    FIREBASE_PROJECT_ID: project,
    FIREBASE_STORAGE_BUCKET: `${project}.firebasestorage.app`,
    FIREBASE_ACCESS_TOKEN: "",
    FIREBASE_SERVICE_ACCOUNT_EMAIL: "",
    FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: "",
    GOOGLE_APPLICATION_CREDENTIALS: "",
    NEXT_PUBLIC_FIREBASE_API_KEY: "qa-local-api-key",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${project}.firebasestorage.app`,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456789000",
    NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789000:web:qa-local",
    FIREBASE_AUTH_EMULATOR_HOST: host(ports.auth),
    FIRESTORE_EMULATOR_HOST: host(ports.firestore),
    FIREBASE_STORAGE_EMULATOR_HOST: host(ports.storage),
    FUNCTIONS_EMULATOR_HOST: host(ports.functions),
    SOPORTE_MAIL_DRIVER: "none",
    SOPORTE_MAIL_API_KEY: "",
    TURNSTILE_SECRET_KEY: "",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
    NEXT_PUBLIC_SENTRY_DSN: "",
    SENTRY_DSN: "",
    SENTRY_AUTH_TOKEN: "",
    GEMINI_API_KEY: "",
    DEV_AUTH_SECRET: "qa-local-only",
    INTEROP_PLATFORM_ORIGIN: applicationOrigin,
    INTEROP_CONTENT_ORIGIN: `http://${mode === "production" ? "127.0.0.1" : "localhost"}:${ports.app}`,
    LTI_PRIVATE_JWK: JSON.stringify({
      ...privateKey.export({ format: "jwk" }),
      kid: "qa-local-signing-key",
    }),
    QA_BASE_URL: applicationOrigin,
    NO_PROXY: "localhost,127.0.0.1,::1",
  });
  for (const key of [
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
    "FUNCTIONS_EMULATOR_HOST",
  ])
    environment[`NEXT_PUBLIC_${key}`] = environment[key];
  resolveQaRuntime(environment);
  return environment;
}

function start(executable, args, environment, cwd, log) {
  const fd = log ? openSync(log, "a") : undefined;
  const child = spawn(executable, args, {
    env: environment,
    cwd,
    windowsHide: true,
    detached: process.platform !== "win32",
    stdio: fd === undefined ? "inherit" : ["ignore", fd, fd],
  });
  if (fd !== undefined) closeSync(fd);
  child.qaError = null;
  child.once("error", (error) => {
    child.qaError = error;
  });
  return child;
}

export function exited(child) {
  return new Promise((done, reject) => {
    if (child.qaError) return reject(child.qaError);
    if (child.exitCode !== null || child.signalCode !== null) return done(child.exitCode ?? 1);
    child.once("error", reject);
    child.once("exit", (code) => done(code ?? 1));
  });
}

async function stopDetached(runDir) {
  if (process.platform !== "linux") return;

  for (const pid of await readdir("/proc")) {
    if (!/^\d+$/.test(pid)) continue;
    const variables = await readFile(`/proc/${pid}/environ`, "utf8").catch(() => "");

    if (!variables.split("\0").includes(`QA_EMULATOR_OWNER=${runDir}`)) continue;
    try {
      process.kill(Number(pid), "SIGKILL");
    } catch {
      /* Already exited. */
    }
  }
}

async function preserveEmulatorLogs(runDir, output, attempt) {
  for (const name of await readdir(runDir))
    if (name.endsWith("-debug.log"))
      await cp(join(runDir, name), join(output, `emulators-${attempt}-${name}`));

  const log = await readFile(join(runDir, "firebase-debug.log"), "utf8").catch(() => "");
  console.error(log.split("\n").slice(-15).join("\n"));
}

// Implements: REQ-QA-02
// Next always writes this file in the project root, even with a custom tsconfigPath.
export async function preserveNextEnv(root, runDir, mode = "development") {
  const file = join(root, "next-env.d.ts");
  const original = await readFile(file, "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  const expectedFile = join(runDir, "next-env.d.ts");
  if (original !== null) await writeFile(expectedFile, original);
  await require("next/dist/lib/typescript/writeAppTypeDeclarations").writeAppTypeDeclarations({
    baseDir: runDir,
    distDir: `${relative(root, runDir).replaceAll("\\", "/")}/next${mode === "production" ? "" : "/dev"}`,
    imageImportsEnabled: true,
    hasPagesDir: false,
    hasAppDir: true,
    strictRouteTypes: false,
    typedRoutes: false,
  });
  const generated = await readFile(expectedFile, "utf8");
  // Another QA run may finish first; never restore imports into its disposable directory.
  const restored = original?.replace(
    /^(import ["'])\.\/\.qa\/[^/"']+\/next\/(?:dev\/)?types\//gm,
    "$1./.next/types/"
  );
  return async () => {
    const current = await readFile(file, "utf8").catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    // Exact content ownership prevents cleanup from reverting a user's edit or another run.
    if (current !== generated) return;
    if (original === null) await rm(file);
    else await writeFile(file, restored);
  };
}

async function stop(child) {
  if (!child.pid) return;
  const running = child.exitCode === null && child.signalCode === null;

  if (process.platform === "win32") {
    if (!running) return;
    const kill = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    await new Promise((done) => {
      kill.once("error", done);
      kill.once("exit", done);
    });
  } else {
    try {
      process.kill(-child.pid, running ? "SIGTERM" : "SIGKILL");
    } catch {
      /* Already exited. */
    }
    if (!running) return;
    await Promise.race([exited(child), pause(3000)]);
    if (child.exitCode === null && child.signalCode === null) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        /* Already exited. */
      }
    }
  }
}

export async function ready(url, children, timeout = 180_000, signal, checkReady, fetchInit) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    signal?.throwIfAborted();
    for (const child of children)
      if (child.qaError || child.exitCode !== null || child.signalCode !== null)
        throw (
          child.qaError ??
          new Error(`QA service exited (${child.exitCode ?? child.signalCode}); inspect its log.`)
        );
    try {
      const requestTimeout = AbortSignal.timeout(
        Math.max(1, Math.min(until - Date.now(), fetchInit?.method === "OPTIONS" ? timeout : 3000))
      );
      const response = await fetch(url, {
        ...fetchInit,
        signal: signal ? AbortSignal.any([signal, requestTimeout]) : requestTimeout,
      });
      if (response.status < 500 && (!checkReady || (await checkReady(response)))) return response;
    } catch {
      signal?.throwIfAborted();
      /* Service is still starting. */
    }
    await pause(100);
  }
  throw new Error(`QA service did not become ready: ${url}`);
}

function firebaseInvocation() {
  const candidates = (process.env.PATH ?? process.env.Path ?? "")
    .split(delimiter)
    .flatMap((path) => [
      join(path, "node_modules/firebase-tools/lib/bin/firebase.js"),
      join(path, "../lib/node_modules/firebase-tools/lib/bin/firebase.js"),
    ]);
  const installed = candidates.find(existsSync);
  if (installed) return { executable: process.execPath, args: [installed] };
  const pnpm = process.env.npm_execpath;
  if (!pnpm)
    throw new Error(
      "Firebase CLI not found. Run through pnpm qa or install the Firebase CLI used by pnpm run check:rules."
    );
  const script = /\.[cm]?js$/i.test(pnpm);
  return {
    executable: script ? process.execPath : pnpm,
    args: [...(script ? [pnpm] : []), "dlx", "firebase-tools@15.28.2"],
  };
}

// Implements: REQ-QA-02, REQ-QA-03, REQ-QA-05
export async function startRuntime(root, runId, output, signal, mode = "development") {
  const runDir = within(join(root, ".qa"), join(root, ".qa", runId));
  await mkdir(join(root, ".qa"), { recursive: true });
  if (
    (await lstat(join(root, ".qa"))).isSymbolicLink() ||
    (await realpath(join(root, ".qa"))) !== join(await realpath(root), ".qa")
  )
    throw new Error("QA_PATH_REFUSED: .qa must be a real workspace directory.");
  await mkdir(runDir);
  const children = [];
  let emulator;
  let restoreNextEnv;
  let cleanupPromise;
  const abort = () => {
    // Stop a hung seed immediately; the startup catch removes files after pending writes settle.
    void Promise.all(children.map(stop)).catch(() => undefined);
  };
  const cleanup = () =>
    (cleanupPromise ??= (async () => {
      signal?.removeEventListener("abort", abort);
      const crashed = emulator && (emulator.exitCode !== null || emulator.signalCode !== null);
      for (const child of [...children].reverse()) await stop(child);
      await stopDetached(runDir);

      if (crashed) await preserveEmulatorLogs(runDir, output, "crashed");
      await restoreNextEnv?.();
      if ((await lstat(runDir)).isSymbolicLink())
        throw new Error("QA_PATH_REFUSED: run directory was replaced by a link.");
      await rm(within(join(root, ".qa"), runDir), {
        recursive: true,
        force: true,
        maxRetries: 4,
        retryDelay: 250,
      });
    })());
  signal?.addEventListener("abort", abort, { once: true });
  try {
    signal?.throwIfAborted();
    const ports = {};
    const allocated = new Set();
    for (const key of [
      "app",
      "auth",
      "firestore",
      "storage",
      "functions",
      "hub",
      "logging",
      "eventarc",
      "pubsub",
      "tasks",
      "websocket",
      "inspect",
      "adecca",
    ]) {
      let port;
      do {
        port = await freePort();
      } while (allocated.has(port));
      allocated.add(port);
      ports[key] = port;
    }
    const environment = await localEnvironment(root, runDir, ports, undefined, mode);
    await writeFile(join(runDir, "environment.json"), JSON.stringify(environment), { mode: 0o600 });
    const functions = join(runDir, "functions");
    if (!existsSync(join(root, "firebase/functions/node_modules/firebase-functions")))
      throw new Error(
        "Functions dependencies are missing. Run pnpm --dir firebase/functions install --frozen-lockfile."
      );
    await cp(join(root, "firebase/functions"), functions, {
      recursive: true,
      filter: (source) =>
        !/(?:^|[\\/])(?:node_modules|\.env[^\\/]*|\.firebase|pnpm-lock\.yaml|pnpm-workspace\.yaml)(?:[\\/]|$)/.test(
          source
        ),
    });
    await symlink(
      join(root, "firebase/functions/node_modules"),
      join(functions, "node_modules"),
      process.platform === "win32" ? "junction" : "dir"
    );
    const config = {
      functions: { source: "functions", runtime: "nodejs22" },
      firestore: {
        rules: join(root, "firebase/firestore.rules"),
        indexes: join(root, "firebase/firestore.indexes.json"),
      },
      storage: { rules: join(root, "firebase/storage.rules") },
      emulators: {
        ...Object.fromEntries(
          Object.entries(ports)
            .filter(([key]) => !["app", "websocket", "inspect", "adecca"].includes(key))
            .map(([key, port]) => [key, { host: "127.0.0.1", port }])
        ),
        firestore: { host: "127.0.0.1", port: ports.firestore, websocketPort: ports.websocket },
        ui: { enabled: false },
        singleProjectMode: true,
      },
    };
    const configPath = join(runDir, "firebase.json");
    await writeFile(configPath, JSON.stringify(config, null, 2));
    await writeFile(
      join(runDir, "tsconfig.json"),
      JSON.stringify(
        {
          extends: "../../tsconfig.json",
          compilerOptions: { paths: { "@/*": ["../../*"] }, incremental: false },
          include: [
            "../../next-env.d.ts",
            "../../app/**/*.ts",
            "../../app/**/*.tsx",
            "../../components/**/*.tsx",
            "../../lib/**/*.ts",
            "../../db/**/*.ts",
            "next/types/**/*.ts",
            "next/dev/types/**/*.ts",
          ],
          exclude: ["../../node_modules", "../../android"],
        },
        null,
        2
      )
    );
    restoreNextEnv = await preserveNextEnv(root, runDir, mode);
    const serve = () => {
      const next = start(
        process.execPath,
        [
          ...(mode === "production" ? ["--dns-result-order=ipv4first"] : []),
          require.resolve("next/dist/bin/next"),
          mode === "production" ? "start" : "dev",
          "--hostname",
          mode === "production" ? "localhost" : "127.0.0.1",
          "--port",
          String(ports.app),
        ],
        environment,
        root,
        join(output, "application.log")
      );
      children.push(next);
      return next;
    };
    children.push(
      start(
        process.execPath,
        ["--experimental-strip-types", join(root, "qa/fake-adecca.ts")],
        environment,
        root,
        join(output, "adecca.log")
      )
    );
    const development = mode === "development" && serve();
    let build;

    if (!development) {
      const child = start(
        process.execPath,
        [require.resolve("next/dist/bin/next"), "build"],
        environment,
        root,
        join(output, "build.log")
      );
      children.push(child);
      build = exited(child).catch((error) => error);
    }
    const firebase = firebaseInvocation();
    signal?.throwIfAborted();
    console.log("[qa] Starting isolated Auth, Firestore, Storage and Functions emulators...");

    for (let attempt = 1; ; attempt++) {
      emulator = start(
        firebase.executable,
        [
          ...firebase.args,
          "emulators:start",
          "--project",
          "demo-ceoubb-qa",
          "--config",
          configPath,
          "--only",
          "auth,firestore,storage,functions",
          "--non-interactive",
        ],
        { ...environment, QA_EMULATOR_OWNER: runDir },
        runDir,
        join(output, "emulators.log")
      );
      children.push(emulator);

      try {
        for (const service of ["auth", "firestore", "storage", "functions"])
          await ready(
            `http://127.0.0.1:${ports[service]}${service === "storage" ? "/v0/b/demo-ceoubb-qa.firebasestorage.app/o?maxResults=1" : "/"}`,
            [emulator],
            180_000,
            signal,
            service === "functions"
              ? async () =>
                  (await readFile(join(output, "emulators.log"), "utf8")).includes(
                    "All emulators ready"
                  )
              : undefined
          );
        break;
      } catch (error) {
        await preserveEmulatorLogs(runDir, output, attempt);
        signal?.throwIfAborted();

        if (attempt > 1 || (emulator.exitCode === null && emulator.signalCode === null))
          throw error;
        await stop(emulator);
        await stopDetached(runDir);
        children.splice(children.indexOf(emulator), 1);
        console.log("[qa] Firebase emulators exited during startup; retrying once.");
      }
    }
    console.log("[qa] Seeding synthetic identities, sections and learning data...");
    signal?.throwIfAborted();
    const seed = start(
      process.execPath,
      ["--experimental-strip-types", join(root, "scripts/qa/seed.ts")],
      environment,
      root,
      join(output, "seed.log")
    );
    children.push(seed);
    if ((await exited(seed)) !== 0) throw new Error("QA seed failed; inspect seed.log.");
    signal?.throwIfAborted();
    console.log("[qa] Waiting for callable workers...");
    const runtime = resolveQaRuntime(environment);
    const origin = new URL(environment.QA_BASE_URL);

    if (
      !runtime ||
      origin.protocol !== "http:" ||
      !["localhost", "127.0.0.1"].includes(origin.hostname) ||
      origin.username ||
      origin.password
    )
      throw new Error("QA_CONFIG_INVALID: callable readiness requires the owned loopback runtime.");
    await Promise.all(
      [
        "publishQuiz",
        "startQuizAttempt",
        "submitQuizAttempt",
        "saveAuditedStudentScores",
        "saveAuditedGradeFeedback",
        "registerTeamSubmission",
        "saveAuditedGradebook",
        "deleteMyAccount",
      ].map((callable) =>
        ready(
          `${runtime.functions.origin}/${runtime.projectId}/southamerica-west1/${callable}`,
          [emulator],
          180_000,
          signal,
          (response) => response.status === 204,
          {
            method: "OPTIONS",
            headers: { Origin: origin.origin, "Access-Control-Request-Method": "POST" },
          }
        )
      )
    );
    console.log("[qa] Starting the real web application...");
    let next = development;

    if (!next) {
      const built = await build;

      if (built !== 0)
        throw built instanceof Error ? built : new Error("QA build failed; inspect build.log.");
      signal?.throwIfAborted();
      next = serve();
    }
    await ready(environment.QA_BASE_URL, [emulator, next], 300_000, signal);
    return {
      environment,
      runDir,
      ports,
      cleanup,
      startTest(args, testEnvironment) {
        signal?.throwIfAborted();
        const child = start(
          process.execPath,
          [
            require.resolve("@playwright/test/cli"),
            "test",
            "--config",
            "playwright.qa.config.ts",
            ...args,
          ],
          { ...environment, ...testEnvironment },
          root
        );
        children.push(child);
        return child;
      },
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
