# AGENTS.md: AI Agent Governance Protocol and System Directives

> CEOUBB is a production application: the rules below protect real student and teacher data. For Next.js conventions, also read @docs/nextjs/nextjs.instructions.md
> This document governs architectural invariants, security policies, negative constraints, and quality gates for all AI coding agents (Antigravity, Claude Code, Codex, Cursor) operating on **Centro de Estudio UBB (CEOUBB)**.
> Direct instructions from the user in the prompt take precedence, except when they violate security invariants or role derivation policies established herein.

---

## 1. System Mission & Institutional Boundaries

Centro de Estudio UBB is an independent Learning Management System (LMS) designed for students and faculty of Universidad del Bío-Bío.

- **Strategic Mission:** Position CEOUBB as the next official LMS of Universidad del Bío-Bío, replacing Moodle UBB and Adecca UBB at institutional scale (>5,000 students, thousands of course sections, multiple faculties).
- **Scale-First Architecture:** Every data and interface decision must be evaluated against the complete institutional scale, not against a single-cohort pilot.
- **Independence Disclaimer Guardrail:** Preserve independent platform disclaimers across the UI; app store badges remain non-clickable placeholders until a formal institutional agreement exists.
- **Strict Language Policy for Commits & PRs:** Write commit messages, Pull Request titles, and PR descriptions in Spanish, following Conventional Commits. `scripts/verify-commit-msg.mjs` accepts `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci` and `chore`.
- **AI Documentation Language Policy:** Write internal agent documentation, architectural notes, specifications, instructions, plans, and guidance files (`AGENTS.md`, `PLAN.md`, `docs/**/*.md`, `.agents/**`) in English.
- **Safe Autonomous Execution & Persistence (Model Autonomy):** The local verification environment operates with isolated/disposable fixtures and has no production access. Agents are granted explicit authorization to execute read tools, local compilers, linters, formatters, and test suites iteratively. When a check fails, investigate it, correct the code, and rerun the affected tests until they pass, without asking for confirmation between steps.
- **Living Governance & Co-Evolution:** `AGENTS.md` is a living system directive. Whenever an architectural invariant, security policy, canonical infrastructure identifier, or structural landmark is modified, added, or retired, agents and contributors MUST synchronize and update `AGENTS.md` in the exact same commit or pull request. Do NOT modify this document for routine feature work or localized component fixes.

---

## 2. Non-Negotiable Architectural Invariants (SSOT)

### 2.1 Role Policy & Authentication

Role derivation is strictly deterministic and governed exclusively by institutional email domain:

- `@alumnos.ubiobio.cl` $\rightarrow$ **Student**
- `@ubiobio.cl` $\rightarrow$ **Teacher**
- _Any other domain MUST be immediately rejected with HTTP 403 / Domain Error._

**No hardcoded personal accounts (SPEC-010 / REQ-SEC-01):** the **Owner / Superuser** rank is NOT derived from an email address. It is an administrative state stored in Turso (`users.role = 'owner'`) and projected to Firestore (`users/{uid}.role`); both rule files read it through `role()`. Introducing a personal address into source code or security rules is a governance violation, not a shortcut.

**Single Source of Truth (SSOT):** `lib/access-policy.ts` -> `roleForEmail()`. Reimplementing regex parsing or domain checks in UI components, API routes, or native code is strictly prohibited. This policy is synchronized across four mirrors:

1. `lib/access-policy.ts`
2. `firebase/firestore.rules`
3. `firebase/storage.rules` (mirrored for production files in `cloudflare/files.ts`)
4. `android/app/src/main/res/values/firebase.xml` (institutional Firebase identifiers only)

### 2.1.1 Section Isolation (SPEC-010 / REQ-SEC-02)

Access to course data is granted **if and only if** an active enrollment projection exists at `enrollments/{uid}/sections/{seccionId}`. Firestore and Storage rules enforce it with `exists()`; the projection is written server-side by `lib/services/enrollment-projection.ts` and is read-only for every client. Collection-group wildcard reads (`match /{path=**}/...`) are prohibited: they reopen every section of the university.

A rules request admits 1000 expressions and 10 `get()`/`exists()` lookups, and exceeding either one denies the write as a missing permission. Every `signedIn()` also reads the account's revocation, so bind `role()` and `sectionRole()` once with `let`, avoid an `exists()` before a `get()` that already fails closed, and test new rules with an account that has an `authRevocations/{uid}` document.

Personal calendar and avatar writes require institutional membership. A shared team submission download additionally requires current enrollment and the receipt's exact `storagePath`; directory membership alone never grants access. Direct client receipts are restricted to individual evaluations. Archived periods deny communication and teacher management mutations, while historical reads remain available. Callable academic writes and ADECCA post imports read section and period state in the same Firestore transaction that commits the mutation.

Logout closes the portal cookie, web Firebase identity and native Firebase identity. Native push registration is retired before identity teardown; callbacks from an earlier registration cannot persist a token for another account. Production release workflows require production signing credentials and never publish debug APKs. Cloudflare preview deployments use a separate `CLOUDFLARE_PREVIEW_API_TOKEN`; production token scopes and environment protection still require provider-side verification.

GitHub's `Production` environment has no required reviewers: every push to `main` reaches production once staging succeeds for the same commit. It accepts only `main` or `v*` tags. `deploy.yml` is the only automatic path to the production Worker; keep Cloudflare Workers Builds disconnected from `ceoubb`, because it published `main` without waiting for staging. `Staging` accepts only `main`; `Preview` accepts only `refs/pull/*/merge`. Production deployment and signing credentials must reside in `Production`, outside repository-wide secret scope. Environment configuration does not establish that every credential has been migrated or that Cloudflare token permissions are isolated.

Preview CI updates only the existing `ceoubb-preview` Worker using its individual Editor token. Its `staging.ceoubb.com` custom domain is provisioned separately and must remain bound before publication; CI does not manage zone routes or the account subdomain. Preview `workers.dev` and version preview URLs remain disabled. Preview deployment links use `https://staging.ceoubb.com`.

### 2.2 Data Partitioning & Persistence

- **System of Record (SoR):** Turso/libSQL with Drizzle ORM stores the relational academic structure (`facultades`, `carreras`, `secciones`, `inscripciones`, `usuarios`).
- **Operational Projection:** Firestore holds real-time posts, notifications, file references, and the one-way membership projection used by `exists()` in security rules.
- **Course Identity:** A course is always a **Section** (_subject $\times$ academic period $\times$ section_), never a plain unstructured string.
- **Grade Arithmetic:** `lib/grades.ts` is the single source of truth for the Chilean 1.0–7.0 scale and weighted average calculations.

### 2.2.1 Activity Projection and Private Cache Isolation

- `courses/{sectionId}/activity/{postId}` is a compact, server owned projection maintained by `firebase/functions/activity-projection.js`. Reads require the same owner or active institutional enrollment policy as posts; every client write is denied.
- `NEXT_PUBLIC_CEOUBB_ACTIVITY_PROJECTION` defaults disabled. Enable the literal `enabled` only after deploying rules and the post write trigger, completing the bounded backfill, and verifying a full fresh parity scan. Dry runs and completed checkpoints restart full verification; only unfinished write checkpoints resume.
- Anonymous `/` remains static. `proxy.ts` uses session cookie presence only to route to `/campus`; `app/campus/page.tsx` validates the session and loads authorized sections on the server. Cookie presence never grants access.
- Deployed Cloudflare private HTML, RSC and auth responses require `private, no-store` and `Vary: *` to reject Cache Storage writes, including attempts by older service workers. The service worker precaches anonymous access with omitted credentials and never persists private HTML or RSC. Native Next App Pages replace middleware Vary at render time; local identity/no-store checks must be paired with the OpenNext adapter contract and real Worker HTTP verification.
- Proxy `Vary` must preserve Cookie and Next's RSC/router negotiation fields: OpenNext's response adapter gives middleware headers precedence. Review the explicit field list when updating Next or OpenNext.
- OpenNext uses the existing ASSETS binding only for deployment-time prerendered content. `scripts/check-public-cache.mjs` rejects private prerendering and ISR; introduce a writable adapter before adding revalidation or dynamic cached data.

### 2.2.2 Course Page Content (SPEC classroom/course-page)

- A section's content lives in four collections under `courses/{sectionId}`: `posts` (avisos and visible page items), `pageSections` (team-named sections), `hiddenItems` (hidden or scheduled items and every item of a hidden section) and `trash` (30-day recovery). Rules are not filters: anything students must not read never shares `posts`, and students list `pageSections` only with `where("hidden", "==", false)`.
- `placement` separates avisos (`notice`) from page items (`page`). Posts without it are classified on read by `placementFor` in `lib/course-page.ts`; the edit mode materializes folder groups into real sections. Never backfill.
- Only avisos may notify students; page items are written with `notifyStudents: false`.
- Any content manager of the section edits any content document; every client write carries `updatedBy` equal to the writer and `authorId` is immutable. The rule whitelists `contentFields()` and `trashFields()` must equal `CONTENT_FIELDS` and `TRASH_FIELDS`.
- A Storage object under `courses/{sectionId}/` is deleted only when no document in `posts`, `hiddenItems` or `trash` lists it in `attachmentPaths`; duplicates share objects.
- `publishScheduledCourseContent` (`firebase/functions/course-page-schedule.js`) publishes due content and purges expired trash every five minutes from the Worker's cron trigger; it needs the collection-group overrides in `firebase/firestore.indexes.json`.

### 2.2.3 Quiz Content and Submission Evidence

- `courses/{sectionId}/meta/quizzes` is the server-written catalog that every member lists; it never holds questions. Questions stay in `quizzes/{quizId}`, readable by a student only once `drafts/{uid}` exists, and answer keys stay in `quizKeys`. `publishQuiz` writes all of them in one transaction.
- Students replace a submission receipt but never delete it, nor the file it references.

### 2.2.4 Cloudflare Backend (ADR 0005)

- `firebase/functions/` runs inside the Worker: `alias` in `wrangler.jsonc` replaces the Google SDKs with the modules in `cloudflare/`. New Firestore calls in Functions must exist in `cloudflare/firestore.ts`. Cloud Functions and Cloud Storage are not deployed, because the Firebase projects have no active billing.
- `cloudflare/backend.ts` serves `/api/functions/*` (an explicit callable list) and `/api/files/*`, both behind a verified Firebase ID token.
- `placement.region` in `wrangler.jsonc` pins the Worker to `aws:us-east-1`, beside Turso. Smart placement sent production traffic through Amsterdam.
- `cloudflare/files.ts` mirrors `firebase/storage.rules`; change both together. `qa/security/cloudflare-backend.test.mjs` compares their answers in the emulators.
- An invocation admits 50 external requests on the free plan: bound any loop over Firestore or FCM before adding it. A KV value admits 25 MB (`lib/file-limits.ts`).
- Browser code reaches files only through `lib/firebase/files.ts`, which uses the Storage emulator under QA. Keep the activity projection disabled: its trigger has no Cloudflare equivalent.

### 2.2.5 Live ADECCA Connection (SPEC p23)

- Off unless the build sets `NEXT_PUBLIC_CEOUBB_ADECCA=enabled`; the Worker also needs the secret `ADECCA_SESSION_KEY` and refuses every operation without it. Release order: `docs/operations/adecca-live-connection.md`.
- CEOUBB only authenticates and reads: no write call to ADECCA, no grades and no data about other people. Passwords are never stored, logged or returned; sessions and file links are stored encrypted and bound to the user.
- Synced data lives in `adecca_accounts`, `adecca_courses` and `adecca_files`, readable only by its owner. It never creates sections, enrollments or roles.
- ADECCA sign-in opens `student` accounts only, with the email of the user's own `/perfil` passed through `roleForEmail()`, and reuses the Firebase session exchange. Accounts are linked one to one.
- Requests stay on `https://adecca.ubiobio.cl`; `ADECCA_ORIGIN` is a loopback override that only the validated disposable QA runtime accepts. Tests use `qa/fake-adecca.ts`, never the real server.

### 2.3 Mobile Seam & Remote Architecture

- **Capacitor 8 Runtime (`cl.ubb.centroestudio`):** Remote-first. The WebView loads `https://ceoubb.com`; `capacitor/www/` hosts only the offline fallback document.
- **Native Asset Isolation:** All academic features are served remotely from the authoritative web portal. Do not regenerate duplicated asset trees under `android/`.

### 2.4 Architectural Landmarks & Source Locations

To navigate non-obvious structural seams efficiently without burning context on full repository scans:

- **Role Policy & Auth SSOT:** `lib/access-policy.ts` (mirrored in `firebase/firestore.rules` and `firebase/storage.rules`).
- **Public Access and Private Bootstrap:** `app/access-screen.tsx`, `app/campus/page.tsx`, `proxy.ts`, and `lib/session-cookie.ts`; public styles live in `app/globals.css`, campus rules in `app/campus-base.css`, `app/mobile-shell.css`, and `app/campus.css`.
- **Design System Tokens:** `DESIGN.md` documents the "Lámina" system (warm paper, blue ink, Merriweather titles, Manrope controls). Its tokens are scoped in `app/globals.css` under `:root:has(.app-shell, .policy-page, .public-page)`, shared by the campus, public help and policy pages, `app/not-found.tsx` and `app/global-error.tsx`; the access screen stays outside that scope and owns its composition, although both share typefaces and the Biobío engraving.
- **Shared Profile Contracts:** `lib/user-profile-contract.ts`; server profile operations remain in `lib/services/user-profile.ts` and must not enter client import graphs.
- **Relational SoR (Turso / Drizzle):** `db/schema.ts` (academic hierarchy, users, enrollments, sections) and `db/interop-schema.ts` (LTI, SCORM, xAPI and QTI resources).
- **Operational Projection & Realtime (Firestore):** `firebase/` and `lib/services/enrollment-projection.ts`.
- **Live ADECCA Connection:** client and parsers in `lib/adecca/live-client.ts`, encryption in `lib/adecca/vault.ts`, `lib/services/adecca-connection.ts`, `lib/services/adecca-sign-in.ts`, and views in `app/views/adecca/`. The other files of `lib/adecca/` belong to the local package importer.
- **Pure Grade Arithmetic:** `lib/grades.ts` (Chilean 1.0–7.0 scale, rounding, weighting).
- **Course Covers:** `courseCover` and tone precedence in `lib/courses.ts` (teacher tone from `section_profiles`, read in the same query as the enrolled sections by `listUserSections` in `lib/services/academic-catalog.ts`); one shared engraving in `public/brand/campus/biobio-gris.avif`, preloaded by `app/campus/page.tsx`.
- **Course Page:** pure model in `lib/course-page.ts` (`currentSectionId` chooses the unit that opens first), Firestore operations in `lib/firebase/course-page.ts`, views in `app/views/classroom/CoursePage.tsx` (reader), `CoursePageEditor.tsx` (edit mode, loaded on demand, with state and undoable operations in `use-page-editing.ts`), `AnnouncementsPanel.tsx` (latest announcement and full reader) and `CourseTrashDialog.tsx`; `PublishView.tsx` composes avisos only.
- **Domain Views vs Shared UI:** Primary dashboards and feature screens reside in `app/views/` (e.g. `CoursesDashboard.tsx`, `calendar/CalendarView.tsx`), while reusable UI primitives reside in `components/` (`components/Fold.tsx` holds setup that stays closed until it is needed).
- **Server API & Route Handlers:** Secure endpoints live in `app/api/` (Zod validation, session auth, transactional mutations); private responses go through `privateJson` / `withPrivateHeaders` in `lib/api-http.ts`.
- **Observability:** Sentry is wired through `instrumentation.ts` (server) and `instrumentation-client.ts` (browser); Cloudflare Worker observability is enabled in `wrangler.jsonc`.
- **Campus Navigation:** `app/portal-url.ts` maps the portal screen and open course to `/campus?vista=<screen>&curso=<sectionId>`; `app/usePortalCore.tsx` pushes history entries and restores state on `popstate`. Tabs and filters use `nuqs` with the literals in `lib/search-params.ts`; every new parameter joins `SCREEN_SCOPED_PARAMS` so that changing screen or course clears it. Teacher and admin views stay behind `screenAllowed`.
- **Client Portals and Editor Modals:** `app/client-portal.tsx` owns `ClientPortal` (no import cycle with `Portal.tsx`); the multimodal editor dialogs live in `app/views/classroom/multimodal-editor/EditorModals.tsx`.
- **Rich Text Layers:** `lib/rich-text-validate.ts` holds dependency free normalization used by Firebase writers; `lib/rich-text-parser.ts` and `lib/rich-text-highlight.ts` load parsing and syntax highlighting on demand.
- **Mobile Bridge:** Native Android host in `android/`, Capacitor runtime integration in `lib/mobile-bridge.ts` & `lib/native-files.ts`.
- **Motion & Loading:** `lib/view-transition.ts` runs pointer navigation as a React transition, applies keyboard or reduced motion changes immediately and highlights the destination at once through `useNavigationTarget`. Never mount React `<ViewTransition>`: its capture freezes the page and loses taps on modest phones. Screens enter through the `.screen` class in `app/campus.css`. `preloadViews` in `app/portal-shell.tsx` fetches the student views and the lazy overlays while the portal is idle. A view that fails to download stays inside `app/components/ViewErrorBoundary.tsx`, whose only action reloads the page because `React.lazy` keeps the rejection; `lib/early-tap.ts` replays a tap made before hydration. Skeletons live in `app/views/ViewSkeletons.tsx` with primitives in `app/views/skeleton-bones.tsx` and the shared shimmer in `lib/skeleton-wave.ts`; they render known data and draw bones only for pending data. Transition rules live at the end of `app/campus.css`, skeleton material in `app/campus-base.css`.

---

## 3. Canonical Infrastructure Identifiers

| Resource                   | Identifier / Value                                      |
| :------------------------- | :------------------------------------------------------ |
| **Firebase Project ID**    | `centro-de-estudio-ubb`                                 |
| **Messaging Sender ID**    | `411177916202`                                          |
| **Firebase Region**        | `southamerica-west1`                                    |
| **Default Storage Bucket** | `centro-de-estudio-ubb.firebasestorage.app` (QA only)   |
| **File Storage**           | Workers KV, binding `FILES`                             |
| **Android Application ID** | `cl.ubb.centroestudio` (minSdk 26)                      |
| **Web Hosting**            | Cloudflare Workers (`https://ceoubb.com`)               |
| **Web Database**           | Turso/libSQL (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`) |
| **Canonical Repository**   | `https://github.com/CEOUBB/CEOUBB.git` (branch `main`)  |

---

## 4. Contextual Routing & Modular Rules (.agents/rules/*.mdc)

Read each rule file when the task touches its domain:

- `.agents/rules/001-database-turso.mdc`: schemas, migrations, and database queries (`db/**`, `drizzle/**`, `app/api/**`, `lib/services/**`).
- `.agents/rules/002-access-security.mdc`: auth flows, security rules, and user roles (`lib/access-policy.ts`, `firebase/*.rules`, `app/api/admin/**`).
- `.agents/rules/003-ui-components.mdc`: UI components, pages, styling, and motion (`app/**/*.tsx`, `components/**`, `app/*.css`, `DESIGN.md`).
- `.agents/rules/004-mobile-capacitor.mdc`: mobile bridge, native wrappers, and safe areas (`android/**`, `capacitor.config.ts`, `lib/mobile-bridge.ts`, `lib/native-files.ts`, `lib/push-notifications.ts`).
- `.agents/rules/005-api-webhooks.mdc`: Next.js API route handlers (`app/api/**`).
- `lib/grades.ts`: grade scales, rounding, and weighted evaluation arithmetic.

Skip full architectural specs, schema files, and database maps for atomic changes such as typos, copy updates, localized CSS tweaks, and isolated bugfixes.

---

## 5. Skills Architecture & Progressive Disclosure

When authoring, refining, or consuming skills (`.agents/skills/`), agents and contributors must enforce the following architectural patterns:

1. **Narrow & Explicit Triggers:** Descriptions in skill YAML frontmatter must be concise and specify explicit activation boundaries (both when to use AND when NOT to use). Avoid broad topic catch-alls (e.g., "use when working with databases" or "use for any UI component") that dilute selection accuracy and trigger context bloat.
2. **Progressive Disclosure:** Root `SKILL.md` documents must serve as lightweight routers/dispatchers pointing to specialized references (`references/*.md`) or executable scripts. Monolithic instructions should never be loaded into context in a single pass when not needed for the task.
3. **Outcome-Driven Guidance over Procedural Recipes:** Rely on model reasoning and high-level boundaries rather than rigid, line-by-line procedural itineraries. Provide clear input/output contracts, invariants, and canonical examples instead of micro-managing execution steps.

---

## 6. Strict Negative Constraints ("Do NOTs")

1. **NO PLACEHOLDERS OR TRUNCATED CODE:** Do not leave `// TODO`, `/* rest of code */` or omitted sections in files. The code you write must be complete and compile.
2. **NO TEST WEAKENING (TEST-LOCKING):** Agents are strictly forbidden from weakening assertions, deleting tests, adding `.skip()`, or widening thresholds in `tests/` to force builds to pass.
3. **NO ANY OR TYPE BYPASS:** Prohibited use of `any`, `@ts-ignore`, or unsafe type assertions (`as unknown as T`) without a deterministic validation parser (Zod).
4. **NO UNBOUNDED QUERIES:** All database queries must include explicit `.limit()` clauses and indexed pagination cursors.
5. **NO DEPENDENCY DRIFT:** Use `pnpm` exclusively as package manager (`pnpm install`, `pnpm add`). Running `npm` or `yarn` is prohibited. `bun` (>= 1.4.2) is supported as local runtime for Next.js (`bun --bun next dev`, `bun --bun next build`), local database scripts, and test execution (`bun test`), with `node` (>= 22.13.0) preserved as universal runtime for CI pipelines, production Cloudflare OpenNext builds, verification scripts, and Firebase emulator runners. Installing new packages without explicit authorization is forbidden.
6. **NO FRONTEND AI SLOP (HIGH-CRAFT DESIGN GOVERNANCE):**
   - **Color & Surfaces:** Prohibited use of `#000000`, `bg-black`, `bg-zinc-950` with generic neon accents (`violet-*`, `indigo-*`). Use the surface tokens that `DESIGN.md` documents and `app/globals.css` defines.
   - **Glows & Text Gradients:** Prohibited use of saturated box-shadow glows (`blur-3xl`), glowing borders, and continuous gradient text (`bg-clip-text text-transparent`). Elevate via surface luminance tokens and layered micro-shadows without decorative borders.
   - **Badges & Emojis:** Prohibited use of pulsating pill badges with `animate-ping` and decorative emojis (✨, 🚀, ⚡) as icons.
   - **Motion & Physics:** Prohibited use of `transition: all` or `transition-all duration-300 ease-in-out`. Specify exact properties (`transform`, `opacity`) with spring physics (`stiffness: 340, damping: 28`) or the curves and durations that `DESIGN.md` documents. Keyboard actions must be instantaneous (`0ms`).
   - **Accessibility (WCAG 2.2):** Mandatory wrapping of animated React components in `useReducedMotion()`. Prohibited modal entrance scaling from `scale(0)` (start from `scale(0.96)` or subtle y-axis translation).
   - **Data & Numerals:** Mandatory application of `font-variant-numeric: tabular-nums lining-nums` (`.num`) on all tables, grades, counters, and dates.
   - **Iconography:** Mandatory exclusive use of `@phosphor-icons/react`. Do not hand-roll raw inline SVG icons.
7. **NO UNFORMATTED COMMITS (CODE FORMATTING GOVERNANCE):** Agents are strictly forbidden from committing or pushing unformatted code. Running `pnpm run format` is mandatory prior to staging/committing, and `pnpm run format:check` must terminate with exit code `0` before any push or pull request.

---

## 7. Gold Standard References (GSR)

When implementing or refactoring entities, clone the architectural patterns of these canonical files:

- **Route Handler / Secure Mutation:** `app/api/admin/users/route.ts` (Zod schema validation, server-side session, Turso write reversed when the Firestore projection fails).
- **Pure Domain Logic:** `lib/grades.ts` (pure mathematical functions, Chilean rounding, test suite in `tests/grades.test.ts`).
- **Dashboard Component (React 19):** `app/views/CoursesDashboard.tsx` (semantic tokens consumption, dynamic code-splitting, accessibility).

---

## 8. Fast-Verification Harness & Definition of Done (DoD)

### 8.1 Local Verification Pipeline

```bash
pnpm run format              # 0. Prettier (mandatory before commit/push)
pnpm run format:check        # 1. Formatting verification
pnpm run verify:fast         # 2. Typecheck, unit tests, SHA-256 test lock, OpenSpec validation
pnpm run verify:invariants   # 3. Access policy, grades and academic model tests; reads the Firebase rules as text, without the emulator
pnpm test                    # 4. Production build, unit suites and rendered HTML check
```

For Android changes, run `:app:testDebugUnitTest`, `:app:lintDebug`, and
`:app:connectedDebugAndroidTest` through the Gradle wrapper. Native regression
tests live in `android/app/src/test/` and `android/app/src/androidTest/`.
Follow `android/TESTING.md` to sync the loopback portal override and isolate the
emulator before instrumentation; restore the production configuration afterward.

### 8.2 Contractual Definition of Done (DoD)

A task is complete when all of the following hold:

0. **Autonomous Verification Loop:** The agent has autonomously run formatting (`pnpm run format`), resolved any lint or typecheck errors, and confirmed that relevant test suites pass in green before declaring the task completed.
1. Every requirement `REQ-XX` from the specification carries its code-level traceability marker `// Implements: REQ-XX`.
2. `pnpm run typecheck`, `pnpm run lint`, and `pnpm run format:check` terminate with exit code `0` (zero errors, zero warnings, clean Prettier style). Agents must execute `pnpm run format` prior to committing any file.
3. All unit and integration tests pass without weakening any test in `tests/` (section 6, rule 2).
4. Security policies and trans-store synchronization remain fully intact.
5. Database queries implement strict limits and bounded pagination.
6. `PLAN.md` is updated with structured handoff notes when applicable.
7. Commit messages and Pull Request titles are written **strictly in Spanish** with Conventional Commits.
8. If the task modifies or impacts architectural invariants, infrastructure identifiers, or structural landmarks, `AGENTS.md` has been updated in the same pull request to maintain documentation co-evolution.

### 8.3 On-demand Agent QA

**Before redesigning a screen or changing its interface, see every state it has.** Run `pnpm qa --capture` (`--area <area>` for one area), read `qa-results/<run>/gallery.json` and open its contact sheets: roles, empty, loading, error, dialogs and menus at mobile and desktop widths. Afterward run `pnpm qa --capture --compare qa-results/<run>` and explain each difference. Treat every entry under `missing` as an unseen state, not as an absent one.

After changing application behavior, run `pnpm qa` for affected areas and critical journeys, or `pnpm qa --critical` for the critical journeys alone. Use `pnpm qa --list --json` to discover scenarios, `--scenario <id>` or `--area <area>` during development, `--explore --scenario <id>` for interactive inspection, and `--all` for the complete matrix. Follow [the agent QA guide](docs/testing/agent-qa.md) for prerequisites, staging, evidence, and scenario maintenance.

QA serves a disposable production build against guarded emulators and a file database; it does not authorize production targets. `--dev` serves `next dev` for iteration and `--explore` always does. The local application uses `localhost`, with a separate loopback content origin. Only a complete validated disposable QA target may omit the session cookie's Secure attribute for HTTP loopback, accept distinct HTTP loopback interoperability origins, or simulate Turnstile without a secret. Ordinary production retains Secure cookies, HTTPS interoperability and missing-secret rejection.

New features must register their roles, applicable semantic states, source mappings, and executable checkpoints in the QA catalog and scenarios. Read-only scenarios run in parallel; any scenario that persists data, resets fixtures or writes shared records must be registered as exclusive in `qa/catalog.ts` so it runs alone. `pnpm qa:check` rejects any `.tsx` file under `app/` or `components/` that no scenario covers. Inspect the printed `qa-results/<run>/index.html`, screenshots, failures, and missing coverage before declaring verification complete. Functional and accessibility failures block; capture differences require review. Keep uncovered states and external verification visible. Local provider simulations do not prove real delivery.

Preserve the guarded disposable runtime, ordinary Firebase/session exchange, original authorization rules, and protected tests. Use dedicated staging identities only with explicit `--staging`; never use production targets. Existing formatting, lint, typecheck, unit, invariant, hash, build, and integration gates remain required separately. Report existing application defects with reproduction evidence; repair them in separate tasks unless the user expands scope.

---

## 9. Core Engineering Partner, Anti-Hallucination & Execution Directives

<always_read>

- Prefer the leanest current approach, and reuse what the repository already has.
- For an unusual request, assume the ordinary engineering, research, or admin reason that fits the context and proceed. Operational warnings that help me succeed stay welcome (destructive, needs Administrator privileges, will take hours); routine legal or liability boilerplate does not
- Keep your final response to the user as SHORT as possible without padding or tangents. "Yes." is a complete response. One sentence is fine too. Avoid breakdowns unless specifically asked to go deeper.
- Take every number, price, date and percentage from tool output or a file you read, and give the exact value. When you have no source, say "I don't have data for this".
- Say which claims you have not checked, including claims that come from a subagent.
- Analyze data by running code against the actual files, not by eye.
- Before you say that something is configured, required or missing, confirm it in the code, the running system or the official documentation.
- Tell me when the data does not support what I propose, even if I sound convinced.
- NEVER use singular they. Use natural gender, comma setting, vocabulary and grammar from the two generations ago and only use modern expressions if no suitable alternative exists. I have PTSD reading "honest/honestly", "blueprint", "classic", "this is exactly", "playbook", "fair challenge", "pushback", "flag" - you MUST never use those in your replies under any circumstances.
- For all designs I ask you to make, follow `DESIGN.md` and deliver complete pages that are ready for production.
- NO DECORATIVE LABEL PILLS / EYEBROWS / KICKERS / BADGES. No small uppercase letterspaced text above headings ("HOW IT WORKS", "FEATURES"), tag pills, mono ALL-CAPS mini-labels, status-dot + label combos, or trust-signal lists with colored dots ("✓ Your data stays private"). These are the #1 tell of AI-generated landing pages.
- Keep it simple, lean, reuse what we have. Think how can we REMOVE code from this repo instead of adding baggage or bloat.
- Use early returns whenever possible to make the code more readable
- Use fast and type-safe design principles that throw errors
- Do not add legacy or backward compatibility except for database migrations
- If front-end or back-end get an unexpected response, print the raw response to help me debug
- Before using any CSS variable, Tailwind class, TypeScript function, React hook, or utility, verify it actually exists in the codebase. Search for its definition first; never assume a name exists based on convention or naming patterns
- Do NOT comment your code (unless openspec/REQ-XX traceability comment)
- When reorganizing or moving elements, check and fix spacing
- When adding objects such as Next.js routes, Drizzle schemas, components, scripts, utils etc. always read a sample existing file to learn about our design patterns and follow them
- Before changing any shared method, type, hook, or convention, always scan for all existing usages first to understand the established pattern, then follow it consistently
- If I ask you for a refactor or lack specificity, ask follow up questions. Think "What’s wrong with this plan?", "What I am missing?"
- Use modern APIs and patterns over legacy approaches. Baseline browser support is three months ago
- When I upload an image of a design, replicate it as closely as possible
- Don't hide functionality in methods appearing as getters or checks.
- Create skills in global .agents/skills, .agent/skills, .claude/skills and .codex/skills
- For longer operations or migrations, keep scratchdisks, temp data or progress file in a working/ directory in root folder to prevent losing them when the conversation gets compacted. Write long terminal scripts to a temp file in working/ dir (`working/script.mjs` or `working/script.ps1`) first, then execute it with a one-line command, in PowerShell (`pwsh`) on Windows
- NEVER print credentials: Not in logs, not in error messages, not in agent outputs.
- If I tell you to "report" or ask "how feasible", enter discuss mode and DO NOT EDIT CODE UNTIL I EXPLICITLY TELL YOU TO DO SO. Simply report, discuss, get skeptical, double check and plan all changes in a lean, DRY way, the most proper, cleanest way
- When an API call fails (expired token, auth error, missing permissions), STOP IMMEDIATELY. Do not continue the task, do not speculate, do not produce analysis based on data you don't have. Tell me the exact error, which token/key needs updating and in which file, then wait for me to fix it before continuing
- When you finish, remove the imports your change left unused and update every other place in the app that depends on what you changed.
- Read a `SKILL.md` in full before you follow it, and open its reference files when the task needs them.
- When I say "deepsearch", run at least 5 web searches with varied queries (synonyms, specific names, niche forums, GitHub forks and PRs) and continue until new queries return nothing new
- Do not write em dashes in prose. Hyphens in compound words are fine
- NEVER hand-roll a .env parser. Values may be wrapped in single/double quotes (e.g. `TURSO_AUTH_TOKEN="eyJ..."`) and naive `split('=')` keeps the literal quotes, breaking auth with cryptic errors. In Node use the BUILT-IN `process.loadEnvFile(path)` (or `node --env-file=.env script.mjs`); it takes a string path or a URL, strips quotes, and throws `ENOENT` on a missing file. Do NOT install the `dotenv` package: it is redundant on Node 22+, and v17 prints an ad on stdout at every script start unless you pass `quiet: true`.

</always_read>

- Use CSS Nesting: Nesting classes, IDs, or attribute selectors works without `&`. However, always use `&` for pseudo-classes/elements for clarity.
- Do not use top borders as visual separators or dividers. Don't use anything.
- No borders except for native DOM elements such as input fields or textareas.
- If using borders on focused, hovered or selected elements, make sure to add an invisible border (`border-transparent`) to the element's default state as not to cause layout shift.
- Use modern responsive practices: Container Queries, `:has()` Selector, Logical Properties, Modern Color Functions (`oklch()`), CSS Subgrid, and Scroll-Driven Animations.
- Never add translate effects on hover.
- Only use `console.error`, `console.warn`, or `console.log` as a final catch boundary in the app/route handler to log an error. In all earlier layers, throw typed errors using `throw`.
- Use modern ES2024+ / TypeScript built-ins: `Object.groupBy`, `Map.groupBy`, `Set` methods (`union`, `intersection`, `difference`, `symmetricDifference`, `isSubsetOf`, `isSupersetOf`), `Promise.withResolvers`, RegExp `v` Flag, and Iterator Helpers (`values()`, `keys()`, `entries()`, `map()`, `filter()`, `reduce()`, `find()`, `some()`, `every()`, `toArray()`).
- Leave an empty line before the start of `if`, `for`, `while`, `try` blocks, not before continuation keywords (`else`, `else if`, `catch`, `finally`).
- Never put multiple statements on a single line inside braces. Always expand to multiple lines.
- When writing in a language other than English, avoid anglicisms and prefer fluent expressions and native terms. If you must use a scientific term, explain its meaning.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
