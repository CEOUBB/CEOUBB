# Agent QA

Use `pnpm qa` after changing application behavior. Any agent with a terminal can use the same catalog, synthetic accounts, real local backend, and evidence; no agent-specific integration is required.

## Setup and commands

Use the repository's supported Node version (22.13 or newer), pnpm, Java 21 or newer, and the locked dependencies:

```sh
pnpm install --frozen-lockfile
pnpm --dir firebase/functions install --frozen-lockfile
pnpm exec playwright install chromium
pnpm qa:check
pnpm qa --help
```

Add `firefox webkit` to that installation only for `--all`. Cloud agents that ship another Chromium revision under `PLAYWRIGHT_BROWSERS_PATH` need no installation: the launcher uses the revision it finds. It uses the installed Firebase CLI or the same pinned `firebase-tools` package as `check:rules` through pnpm. First use may download emulator binaries.

| Command                                                  | Purpose                                                                                                          |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm qa --capture`                                      | Capture every registered state at 390 and 1440 pixels and build the gallery.                                     |
| `pnpm qa --capture --area page`                          | Capture one area. `--scenario` narrows further; `--all` adds 320 and 768 pixels.                                 |
| `pnpm qa --capture --compare qa-results/<run>`           | Capture again and show only what changed, was added or disappeared.                                              |
| `pnpm qa`                                                | Verify affected areas plus critical journeys and the API; shared or unknown changes select the full catalog.     |
| `pnpm qa --critical`                                     | Verify only the critical journeys and the API.                                                                   |
| `pnpm qa --list --json`                                  | Discover scenario IDs, roles, states, checkpoints and source mappings.                                           |
| `pnpm qa --area quizzes --screenshots`                   | Verify one area and retain screenshots. Spanish area aliases are accepted.                                       |
| `pnpm qa --scenario auth.session --browser chromium-390` | Reproduce one scenario at a specific viewport.                                                                   |
| `pnpm qa --explore --scenario grades.teacher`            | Open the prepared scenario for inspection. Resume or close Playwright's pause to continue; Ctrl+C stops the run. |
| `pnpm qa --all`                                          | Verify the catalog in every browser project plus the API.                                                        |
| `pnpm qa --all --browser api`                            | Verify API authorization, persistence and final private HTML/RSC cache headers.                                  |
| `pnpm qa --base origin/main`                             | Select changed areas against an explicit Git base.                                                               |
| `pnpm qa --staging`                                      | Run the live staging smoke and report remaining external evidence.                                               |
| `pnpm qa --shard 1/4`                                    | Run one deterministic shard of the selected scenarios.                                                           |

Verification runs `chromium-1440` and the `api` project by default. `--all` covers Chromium at 320, 390, 768 and 1440 pixels and repeats critical scenarios in Firefox and WebKit. A narrower `--browser` must be disclosed; it does not establish complete-matrix coverage.

## See every state before a redesign

1. Run `pnpm qa --capture` (or `--area`) before touching the interface. Capture mode stops each scenario once its declared states are on screen. Accessibility violations and browser errors become notes on the capture and stop nothing.
2. Read `qa-results/<run>/gallery.json`, then open the contact sheets it lists under `sheets`. Each sheet joins several labelled states of one area and width, so a complete review takes a few images. Open an individual capture through its `path` when a detail matters. `gallery.html` shows the same material to people.
3. Check `missing`: each entry names the state and the reason it could not be reached. Reproduce it with `--scenario` or report it; never assume the state does not exist.
4. After the change run `pnpm qa --capture --compare qa-results/<run>`. Its sheets hold only changed states, before and after side by side. States you did not intend to change are regressions until you explain them.

A capture with an open dialog, menu or popover shows the viewport as a person sees it; any other capture shows the full page. Capture mode paints off-screen content and repeats each shot until two match; the comparison ignores rounding noise. Toasts, relative dates and server timestamps can differ between runs. Capture mode succeeds when it produced captures, so it proves nothing about behavior; use `pnpm qa` for that.

## Application mode

QA builds the application inside the owned `.qa/<run>/next` directory while the emulators start, then serves that output with `NODE_ENV=production` and the guarded synthetic environment. The build skips Next's type check because `verify:fast` and CI already run it. `--dev` serves `next dev` instead, and `--explore` always does; Next's development renderer replaces page cache headers, so API cache assertions need the default mode. The application origin and Next server hostname are `localhost` so Next preserves that origin in route requests. The server uses Node's `--dns-result-order=ipv4first` to bind `localhost` on `127.0.0.1`; the isolated content origin uses `127.0.0.1`. Keys from `.env.production` and `.env.production.local` are blanked. Reports and reproduction commands record the selected mode.

WebKit does not send the Secure session cookie over this HTTP loopback transport. The real session serializers omit only that attribute when the complete disposable QA validator succeeds; HttpOnly, SameSite, expiry and authorization remain unchanged. Ordinary production keeps Secure, and malformed QA targets fail before session creation or deletion. Interoperability accepts HTTP only for distinct loopback hosts in the same validated target; ordinary production still requires HTTPS.

Turnstile is explicitly simulated when its secret is absent and the complete disposable QA runtime validates, including local production mode. This allows the support persistence contract to exercise the real local session, validation, rate limit, SQL storage and deferred mail path without contacting Cloudflare. Ordinary production still rejects a missing Turnstile secret. The configured provider flow is unchanged. Local simulation does not prove a real Turnstile challenge; that remains `requires-external-verification` in staging.

Exploration opens a visible browser; on a Linux machine without a display run it through `xvfb-run -a`. It uses Chromium and prints a loopback CDP endpoint, also saved in the run's `explore.json`. An agent can attach its browser tool to that endpoint or use the installed Playwright library's [`chromium.connectOverCDP(endpoint)`](https://playwright.dev/docs/api/class-browsertype#browser-type-connect-over-cdp). Reuse the existing page in `browser.contexts().flatMap(context => context.pages())` to keep the prepared identity and state. Detach the attached client when finished; stop the owning QA command with Ctrl+C to clean up all services. The endpoint is available only while that disposable run is active.

## Isolation and reset

Each invocation creates a unique `.qa/<run>/` containing a local libSQL database, emulator configuration and Functions copy, isolated Next output, and generated local configuration. Auth, Firestore, Storage, Functions, and their auxiliary ports belong to that run. The launcher removes its own temporary runtime and stops its processes on completion or interruption. Starting a new invocation is the reproducible reset; do not reseed a running shared environment or kill unrelated Node/Java processes.

Each run executes in two phases against the same runtime. Read-only scenarios run first with one worker per logical CPU core, up to six. Scenarios that persist data, reset fixtures or submit shared records run afterwards in one worker, together with the API project when it is selected. Register every such scenario in `QA_EXCLUSIVE_WRITES` in `qa/catalog.ts`; IDs ending in `persistence` are exclusive automatically. The runner resets the fixtures before and after each one, closing its page first so late writes cannot leak. The reset compares stored documents with the canonical fixtures, writes only differences and deletes anything else in the seeded collections; add a collection to that list in `scripts/qa/seed.ts` when a scenario starts writing to it. Each scenario removes only the sessions it created, so concurrent scenarios keep their identities. Shards distribute exclusive scenarios evenly.

Local QA requires both `CEOUBB_QA=1` and `NEXT_PUBLIC_CEOUBB_QA=1`, a `demo-ceoubb-qa` project, matching loopback emulator endpoints, and an absolute `file:` database. The launcher supplies these values and prevents checkout dotenv credentials from entering the child environment. Preserve these guards. The browser authenticates a real emulator identity and exchanges its token through `/api/auth/firebase`; do not substitute `dev-login`, preview fixtures, fabricated Firebase users, or relaxed rules as evidence of successful persistence or authorization.

Local App Check and external adapters use controlled behavior. The Functions publication hook records `_qa_outbox` with `deliveryVerified: false`; this proves the notification contract, not FCM delivery. Error/loading scenarios may intercept a named request deliberately; their evidence must identify the controlled failure. Successful business mutations must use the actual local backend.

## Inspect the evidence

Every run prints `qa-results/<run>/index.html`. Read it together with `summary.json`, `manifest.json`, Playwright's HTML report, service logs, screenshots, and available failure traces. The manifest records the requested scope and scenario IDs; the summary includes reproduction commands and missing checkpoints. Do not upload `.qa/` or local environment files as artifacts.

Distinguish `failed`, `environment-error`, `incomplete`, and `requires-external-verification` from a pass. A registered scenario without its required executed checkpoint remains uncovered. A complete catalog invocation is a request for coverage; it is not a claim that every required state passed. Report uncovered surfaces and states explicitly, and extend the inventory when a shipped state is missing.

Functional assertions and automated accessibility violations block verification. Axe ignores the top layer, so a `target-size` violation inside an open popover is dropped only when browser hit testing reaches the full 24 by 24 pixel target. Capture comparisons inform review and never block. Inspect desktop and mobile captures before drawing UX conclusions; automated accessibility does not replace keyboard and assistive-technology review.

The runner records narrowly matched WebKit Firestore access-control errors separately in `webkit-navigation-cancellations`. The navigation interval begins immediately before the test calls `page.reload()`, or when a main-frame navigation request is observed, and ends at the next main-frame `framenavigated` event; a reload also clears the interval when its promise settles, including rejection. Classification requires the exact access-control stack signature, local emulator host, and Firestore Listen/Write channel path. Matching errors outside this interval, other endpoints, application exceptions, and persistence failures still block verification.

[Firebase SDK issue 4527](https://github.com/firebase/firebase-js-sdk/issues/4527) is a historical report of intermittent XMLHttpRequest access-control errors when leaving a page. It is context for this narrow handling, not proof that a current Fetch API failure is a cancellation or that the failed request had valid CORS headers. Assess current traces and persistence evidence before attributing a failure to navigation.

Application defects uncovered by this pipeline remain failing and reproducible. Fix application behavior in a separate task unless the user expands scope. Never weaken protected tests, disable assertions, hide failed scenarios, or loosen accessibility checks to produce a green report.

## Maintain coverage after a change

1. Find relevant entries in `qa/catalog.ts` and the browser/API scenarios under `qa/`.
2. For a new feature, register its source mapping, roles, applicable semantic states, stable scenario ID, and checkpoints. Include applicable forms, overlays, loading, empty, populated, error, forbidden, and read-only behavior. Keep non-applicable decisions explicit in the inventory. `pnpm qa:check` fails when a `.tsx` file under `app/` or `components/` belongs to no scenario.
3. Reuse `qa/fixtures.ts`, the seed, and browser helpers. Keep identities, enrollment projections, and relational data consistent. Add persistence assertions for successful mutations and ensure a missing assertion fails the scenario.
4. Run the narrow scenario during development, then `pnpm qa` for affected and critical coverage. Open interactive exploration with the same scenario when investigating a result.
5. Inspect evidence, reproduce failures with the recorded command, and report the precise checked scope and remaining gaps.

The existing formatting, lint, typecheck, unit, invariant, test-hash, build, and integration gates remain required. `pnpm qa` currently orchestrates browser and API verification; it does not replace `verify:fast`, `verify:invariants`, `lint`, `format:check`, or `pnpm test`. Preserve protected files under `tests/` and their existing approval/hash policy.

## Staging and external providers

Only `https://staging.ceoubb.com` and Firebase `centro-de-estudio-ubb-staging` are allowed. Supply `QA_STAGING_EMAIL`, `QA_STAGING_PASSWORD`, and `QA_STAGING_API_KEY` through the environment or the GitHub `Staging` environment secrets. Do not put them in commands, tracked files, screenshots, or reports.

Use a dedicated, verified institutional Firebase test account whose email local part and Firebase UID begin with `staging-` or `qa-staging-`. Provision its matching relational user, active synthetic section, enrollment projection, and at least one synthetic course post in staging before this check. The legacy `example.invalid` seed accounts do not satisfy institutional login. This command neither creates fixtures nor changes auth providers.

Before sending credentials, the runner checks the key's project using the [public Identity Toolkit project configuration API](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/TopLevel/getProjects). It then performs password authentication, the ordinary web-session exchange, authenticated relational and Firestore reads, and logout. All reported identifiers and credentials are redacted. Redirects fail closed, and the command never resets staging or production data.

This smoke proves the deployed password/session/data path. Google OAuth, real Turnstile interaction, email receipt, FCM receipt, and external vendor workflows require separate live evidence with dedicated accounts and destinations. They are listed as `requires-external-verification`, not passed. The runner sends no email, push, or vendor message automatically. It exits with code 2 while this external evidence is pending; functional or environment failures exit with code 1. A passing individual smoke check does not make the complete staging verification pass.

## CI

`.github/workflows/agent-qa.yml` verifies pull requests with `pnpm qa --critical` at `chromium-1440`, split across three jobs; the first also runs the API suite and `pnpm qa:check`. Pull requests that change only documentation, specifications or Android files skip it. Every night at 07:00 UTC one job runs `pnpm qa --capture --all` and publishes the gallery of all states at the four widths, listing missing captures in the job summary. Manual dispatch supports `capture`, `full` (the complete browser matrix), `area` and `staging`. Reports are retained for 14 days, including failed runs. The Chromium download is cached by Playwright version.

PR jobs use read-only repository permissions, disposable data, and no staging secrets. Staging dispatch runs only from `main`, uses the protected `Staging` environment, and requires configured synthetic credentials. Existing CI quality gates continue independently; pull request and full runs tolerate no functional or accessibility failures.
