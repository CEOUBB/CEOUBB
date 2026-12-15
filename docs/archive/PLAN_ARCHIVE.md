# PLAN archive — completed work and handoff history

Moved out of `PLAN.md` on 2026-08-12 so the live plan stays small. Nothing here is active work. Verbatim as written; read only when you need the history of a decision.

## Handoff: Security remediation, 2026-10-03

- Scope and per-finding evidence: [security remediation report](docs/security/remediation-2026-10-03.md).
- Close portal and Firebase identities on logout; retire native push registration before identity teardown. Restrict personal namespaces, direct submission modality and shared downloads to the institutional, enrollment and exact receipt policies.
- Deny archived communication and teacher management writes. Read academic period state inside callable write transactions and reuse the guarded ADECCA commit. Bound ZIP decompression output and preserve the existing OpenNext patch while updating affected dependencies.
- Local verification passed: 627 unit tests, 25 HTML/HTTP integration tests, 35 invariants, 72 protected file hashes, 31 specification validations, 50 QA harness/regression checks and 18 emulator rule tests. Lint retains 2 existing warnings in unchanged files.
- Production QA passed the complete 172-case desktop catalog and 23-case API matrix. Final production authentication/API verification passed 45 checks across the Chromium viewport projects, critical Firefox/WebKit authentication and API contracts. This does not establish the full product catalog in every browser.
- Release review follow-up configured GitHub environment restrictions and required production approval. The duplicate repository-level Firebase service account secret was removed after confirming successful production deployment with the existing `Production` secret. The animation PR was merged and its staging, Firebase production and Cloudflare deployment succeeded. This security PR is still open, and its changed rules and Functions have not been deployed.
- The dedicated preview token is stored in `Preview` and restricted to the existing preview Worker. The first real deployment uploaded code but failed on an account subdomain lookup. Preview configuration now publishes through the existing staging custom domain without account subdomain or zone route management; revision `0dc2a2f278659f755253e85b55163a297d0bbe7d` passed CI and deployed successfully to `staging.ceoubb.com`. Its four browser QA shards and production API matrix passed with no missing coverage. Live anonymous and invalid-session HTTP checks confirmed private response cache rejection; authenticated identity isolation remains unverified. The user saved a new Cloudflare deployment token in `Production`; its dashboard policy grants account Workers Editor and ceoubb.com Zone Read/Workers Routes Write. The original Android keystore was found outside the checkout; its passwords were not recovered locally. A temporary trusted workflow validated the existing release certificate and private key, sealed the original signing values to GitHub Production's public key, and transferred them through the environment secret API. Protected-environment verification then validated the stored private key against the published APK and authenticated Cloudflare production service/subdomain reads without publishing changes. The temporary workflow has been removed.
- External completion: remove superseded repository credentials immediately after the protected release workflow is integrated, and verify this PR's deployed rules/Functions plus real providers and native behavior. The root registry retains the locally mitigated `braces` advisory; Functions audit reports none.

## Handoff: Loading performance implementation, 2026-09-29

- Scope and measured evidence: [loading performance report](docs/performance/loading-performance-2026-09-29.md), OpenSpec `improve-loading-performance`.
- Public access is static; validated private bootstrap runs under `/campus`. Personalized HTML, RSC and authentication responses must remain outside shared and offline caches.
- Shared profile contracts, selective import tools, campus styles and local Sharp branding variants reduce public startup work. The compact Firestore activity reader remains disabled outside disposable QA until rules, trigger, bounded backfill and fresh parity verification are deployed and verified.
- React Compiler and SQL placement changes remain conditional on measured interaction/provider evidence. No production deployment or migration was performed.
- Verification: production build, protected unit contracts, invariants and affected E2E passed. The frozen complete production QA report records 778/783 passing; its conversation fixture was strengthened and all 29 followup browser/API cases passed. Initial Linux development QA passed 170/172 cases plus 23 production API cases; the live-class initial-state fixture was strengthened and all 37 followup browser/API cases passed. The explicitly authorized saved-text contrast correction passed all 77 production quiz-area browser/API cases with no missing checkpoints (`20260930T142234018Z-616278d8`), resolving the four historical contrast failures. Shared live-editor fixture readiness now covers all branches; its production followup passed 37/37 browser/API cases (`20260930T145153945Z-d99b5928`).
- Matched local Lighthouse: public home LCP 6962.465 to 3428.465 ms at simulated slow 4G; 33332.457 to 14232.634 ms at simulated slow 3G. These are laboratory results; private provider latency, field INP and Chilean carrier/device behavior remain unverified.
- Delivery: [PR #263](https://github.com/CEOUBB/CEOUBB/pull/263) is published and attached. Linux OpenNext packaging and actual preview anonymous/empty-cookie HTML/RSC cache checks passed; measured preview home LCP is 3594.410 ms for simulated slow 4G and 13681.166 ms for slow 3G. The saved-text scope blocker is resolved locally; repeat Linux CI on the corrected commit before merging. Dedicated institutional staging identities, authenticated Worker separation and real provider delivery remain external prerequisites.

## Handoff: TypeScript 7.0.2 and Bun 1.4.2 Hybrid Runtime Migration, 2026-09-30

- **Capability:** `toolchain/ts7-bun-hybrid` establishing a high-performance local runtime using Bun 1.4.2 and native TypeScript 7.0.2 compiler while isolating typescript-eslint AST dependencies and preserving Node.js 22 for universal CI runners, Cloudflare Workers builds, Firebase emulators, and test runners.
- **Architectural Implementation:**
  1. _Native Compiler Performance:_ Upgraded root devDependency `typescript` to `7.0.2`. Whole-project typechecking via native Go `tsc` drops to under 300ms, powering `pnpm run typecheck`, `pnpm run verify:fast`, and Next.js builds.
  2. _Package Extensions AST Isolation:_ Configured `pnpm.packageExtensions` to inject `typescript@6.0.3` exclusively into `@typescript-eslint/typescript-estree`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`, and associated utilities. This resolves the AST parser incompatibility with the Go native TypeScript 7 binary, allowing `pnpm run lint` to execute cleanly with zero errors.
  3. _Universal CI/Build Portability & Bun Local Acceleration:_ Configured universal scripts in `package.json` utilizing Node.js 22 for standard CI environments (GitHub Actions, Cloudflare Workers OpenNext builds, and Android CI) while providing high-speed Bun alternatives (`dev:bun`, `build:bun`, `verify:invariants:bun`, `qa:check:bun`) and direct Bun script execution for local developer workflows.
  4. _Preserved Node.js 22 Boundary:_ Retained `node` (>= 22.13.0) for universal CI pipelines, Cloudflare Workers packaging via `@opennextjs/cloudflare`, Firebase Functions syntax validation (`check:functions`), and Firebase emulator test execution (`check:rules`).
  5. _Governance and Documentation:_ Synchronized `AGENTS.md` (Rule 5 and Section 8.1), `README.md`, `CONTRIBUTING.md`, and `package.json` scripts.
- **Verification:**
  - `verify:fast`: Native `tsc` + unit tests + SHA-256 test lock validation passed with exit code 0.
  - `verify:invariants`: Security access policy, Chilean grade arithmetic, and academic data models executed in under 500ms.
  - `qa:check`: Reconciled to run cleanly with exit code 0 under standard Node strip-types or Bun.
  - `lint`: Full ESLint pass completed cleanly with zero warnings and zero errors.
  - Strict preservation of all test assertions and SHA-256 test hashes with zero weakening.

## Handoff: On-demand Agent QA pipeline (OpenSpec agent-qa-pipeline), 2026-09-22

- **Capability:** `operations/agent-qa` providing reproducible web verification, synthetic institutional accounts, isolated Firebase emulators, and report generation via `pnpm qa`.
- **Implementation:**
  1. _Runtime & Emulators:_ Guarded loopback emulator connectivity in `lib/firebase-client.ts`, `lib/firebase-config.ts`, `lib/firebase/sdk.ts`, `lib/firebase-endpoints.ts`, and `lib/qa-runtime.ts` ensuring zero mutation of production or staging.
  2. _CLI & Launcher:_ `pnpm qa` supporting `--area`, `--scenario`, `--explore`, `--all`, `--screenshots`, and `--staging` (`scripts/qa.mjs`, `scripts/qa/`).
  3. _Scenarios & Visual Matrix:_ Complete semantic state inventory, Chromium (320/390/768/1440px), Firefox, WebKit, and accessibility assertions (`qa/` catalog, fixtures, browser scenarios, contracts).
  4. _CI & Governance:_ PR and nightly workflow `.github/workflows/agent-qa.yml`, documentation `docs/testing/agent-qa.md`, and AGENTS.md §8.3 protocol update.
- **Verification:** `typecheck`, `verify:invariants` (35/35), `qa:check` (16/16), `test:unit` (627/627), `lint` (0 errors), `format:check` (clean Prettier), and `openspec validate agent-qa-pipeline --strict`.

## Handoff: refinamiento visual y comentarios de PR #183, 2026-09-10

- Corrección posterior del selector Semana/Mes: columnas iguales dimensionadas por la etiqueta más larga, con 8 px de espacio interior. La comprobación de ancho reproduce el defecto anterior (61,48 px disponibles frente a 73,41 px necesarios) y verifica que ambas etiquetas caben completas.
- Cabecera con altura uniforme de 44 px, texto de 13 px y radios de 8 px. Selector táctil condicionado a `any-pointer: coarse`, incluidos equipos híbridos.
- Bloques con borde uniforme de 1 px y superficie tonal, sin franja lateral, sombras ni pulso. La línea de hora actual queda bajo los bloques para no cruzar su texto.
- Mes móvil con contador explícito de actividades y agenda completa a todo el ancho debajo de la semana seleccionada. Cambia de posición al elegir otra fecha; títulos y ramos se ajustan en varias líneas, también a 320 px.
- PR Review Agent: `date: input.date` ya se persiste; confirmado además con una aserción de cambio de columna tras editar fecha. React Doctor: se reutiliza el Map de referencias; permanece sólo el aviso de tamaño de CalendarView, sin supresiones.
- Cobertura ampliada a ocho recorridos de calendario con medidas reales de controles, ratón/tacto, estados de bloques compactos y posición de la agenda móvil. Se corrige el SDK sintético para admitir la sobrecarga de `doc` con ruta completa usada al completar eventos. Tests sellados originales intactos.

## Handoff: CEO-72, calendario mensual y planificación semanal, 2026-09-10

- **Entrega:** selector Mes/Semana, cuadrícula mensual completa con evaluaciones y entregas, agenda del día y navegación por teclado. Clases y estudio con repetición semanal hasta una fecha (máximo 26 semanas), guardadas en un batch; cada sesión se edita de forma independiente.
- **Interacción:** selección de intervalos de 15 minutos y movimiento con Pointer Events, ratón, lápiz o tacto. Modo táctil explícito para preservar el scroll; Escape cancela; formulario alternativo para cambiar fecha/hora con teclado.
- **Datos:** esquema privado existente `users/{uid}/calendar_events`, sin migración ni cambio de reglas. Listeners con páginas de 200 documentos y cursor fecha/id, limpieza de suscripciones al navegar y mensajes de carga/error.
- **Verificación:** build de producción, 610 pruebas unitarias, 25 pruebas de HTML y seis recorridos Playwright con componentes y adaptador reales (SDK sintético). Doce pruebas de reglas aprobadas mediante Firebase CLI instalada; el wrapper `check:rules` falló al preparar `pnpm dlx` por scripts de instalación bloqueados. React Doctor: 89/100, un aviso de tamaño de CalendarView; sin supresiones. Integridad de tests anteriores preservada; se añade únicamente el sello de la nueva suite.
- **Diseño:** impeccable y deliberate, revisión independiente **ship**; decisiones y límites en `docs/design/ceo-72-calendario.md`. No se escribieron datos remotos ni se desplegaron reglas; la prueba de transporte no acredita dispositivos físicos sincronizados.

## Handoff: erradicación total de integraciones, bots, scripts y crons de Discord, 2026-09-09

- **Motivación y contexto institucional:** Preparación del código fuente para presentación oficial ante funcionarios y técnicos de la Universidad del Bío-Bío. Las integraciones y bots de Discord se concibieron exclusivamente para acelerar el desarrollo iterativo temprano entre mantenedores y no forman parte del producto ni de los canales institucionales.
- **Alcance entregado:**
  1. _Endpoints y Crons:_ Eliminación de `app/api/discord/` (`interactions/route.ts`), `app/api/cron/standup/` (`route.ts`), y webhooks entrantes de reenvío `app/api/webhooks/` (`github/route.ts`, `linear/route.ts`). Preservación íntegra del cron de purga legal `app/api/cron/audit-retention/route.ts` (Ley 21.719) y sus disparos programados en Cloudflare y Vercel (`vercel.json`).
  2. _Librerías y Servicios:_ Eliminación completa de `lib/discord/` (6 módulos), `lib/github-signature.ts` y `lib/linear-signature.ts`. Desacople de variables `STANDUP_GEMINI_API_KEY` en `lib/services/gemini.ts` y `.env.example`.
  3. _Scripts y Reglas:_ Eliminación de 7 scripts de bots y puentes locales en `scripts/` (`daily-standup-bot.js`, `discord-*-bridge.js`, `register-discord-commands.js`, etc.) y de la regla `.agents/rules/discord_notifications.md`.
  4. _Dependencias y Paquetes:_ Retiro de `discord.js` en `package.json` y `pnpm-lock.yaml`; eliminación de los scripts `bot:*`.
  5. _Pipelines CI/CD:_ Retiro de pasos de alerta a Discord en `.github/workflows/` (`android-ci.yml`, `ci.yml`, `deploy.yml`, `release-android.yml`) y enlaces en issue templates.
  6. _Suites de Pruebas y Sellado:_ Retiro de pruebas unitarias obsoletas (`discord-interactions.test.ts`, `github-webhook.test.ts`, `linear-webhook.test.ts`), desacople de aserciones de Discord en `ci-workflows.test.ts`, `backend-remediation.test.ts`, `deep-security-remediation.test.ts`, `security-audit-081.test.ts` y `services.test.ts`. Regeneración del sellado criptográfico SHA-256 en `.agents/.test-hashes.json` (65 suites validadas).
  7. _Especificaciones Formales:_ Actualización de `openspec/specs/integrations/spec.md` y `openspec/specs/operations/capacity-cost/spec.md`.
- **Verificación:** `verify:fast` (583/583 pruebas unitarias, 65 sellos SHA-256, 31 especificaciones OpenSpec), `verify:invariants` (35/35), `format:check`, `typecheck`, `lint` y build limpios con código 0.

## Handoff: corrección del calendario personal en Firestore y eliminación de advertencias web, 2026-09-09

- **Alcance entregado:**
  1. _Reglas de Firestore (`firebase/firestore.rules`):_ Desacople de la regla combinada `allow read, write:` en `match /users/{userId}/calendar_events/{eventId}` hacia cláusulas explícitas para `read`, `create`, `update` y `delete`. Sincronización del vocabulario de tipos (`kind`) en `validCalendarEventShape()` admitiendo los identificadores de cliente (`'study'`, `'personal'`, `'task'`) junto con los históricos en español (`'clase'`, `'estudio'`, etc.).
  2. _Despliegue a Producción:_ Reglas publicadas exitosamente a Cloud Firestore (`centro-de-estudio-ubb`) resolviendo de inmediato el error `"Tu calendario personal todavía no está habilitado en el servidor"` para lectura y escritura.
  3. _Pruebas de Reglas (`tests/firebase-rules.test.ts`):_ Incorporación de 4 suites de prueba (`CAL-01` a `CAL-04`) ejecutadas en el emulador con 100% de éxito (12/12 pruebas pasando), verificando lecturas, inserciones de tipos válidos, denegación ante tipos o campos no autorizados y aislamiento estricto entre usuarios.
  4. _Cabecera Permissions-Policy (`next.config.ts`):_ Eliminación de la directiva obsoleta `interest-cohort=()` (FLoC retirado) que provocaba advertencias en navegadores Chromium.
  5. _Precarga de Recursos de Marca (`app/portal-shell.tsx`):_ Eliminación de la prop `priority` en el logotipo del shell autenticado para evitar advertencias de precarga innecesaria en consolas DevTools. Preservación del renderizado estático síncrono en `app/page.tsx`.
- **Verificación:** `verify:invariants` (35/35 pruebas), `format:check` (Prettier 100% limpio), `typecheck` (`tsc --noEmit` código de salida 0), `lint` (`eslint .` código de salida 0) y `check:rules` (12/12 en emulador Firebase).
- **Límites:** Cero regresiones funcionales, cero debilitamiento de tests, estricta preservación de invariantes de aislamiento y compatibilidad con Next.js 16 (Turbopack).

## Handoff: refinamiento visual de PR 178, 2026-09-09

- Revisión posterior solicitada: se corrigió el rechazo real de notas enteras 1–7 en el parser compartido; cambio de expectativa del test y sello autorizado expresamente. Los avisos de React Doctor y la sugerencia del callback ref no justifican cambios funcionales; análisis en `docs/design/pr178-refinement.md`.
- Validación posterior: build, 617 pruebas unitarias y 25 de integración aprobados. El chequeo rápido se ejecuta después del build, porque el test de bundle lee los manifiestos de `.next`.

- Alcance: únicamente los estados y confirmaciones añadidos por la PR 178. Se conserva la estructura del aula, calendario, navegación y entrada chilena de notas.
- Cambios: comprobante sin chip truncado ni verificación duplicada; objetivo de simulación sin promesa celebratoria; guardado con texto accesible y sin halos; confirmaciones con consecuencias y acciones separadas, sin dos botones Cancelar ni Guardar durante la eliminación del bloque.
- Evidencia: `docs/design/pr178-refinement.md`; prueba de componentes reales con datos sintéticos en `e2e/pr178-refinement.spec.ts` a 1440 y 390 px. Transporte de prueba aislado; sin verificación de persistencia remota.
- Verificado: typecheck y lint; verify:fast (616 pruebas, 69 sellos y 31 specs); 35 invariantes. React Doctor: 84/100 al comparar la rama completa con main, con advertencias preexistentes; ninguna configuración de análisis modificada.
- Cierre: `pnpm test` aprobado con entorno estándar (build, 616 unitarias y 25 integraciones); dos recorridos Playwright aprobados; formato verificado. Cambios locales en `codex/pulir-ux-academica`, basada en la cabecera de PR 178.

## Handoff: Endurecimiento de Seguridad de la API (CEOUBB), 2026-09-09

- **Alcance entregado:** Auditoría exhaustiva de seguridad sobre todas las rutas de `app/api` e implementación de defensas en profundidad (excluyendo Discord por eliminación paralela).
  1. _Autenticación & Timing Attacks:_ Comparación en tiempo constante con `crypto.timingSafeEqual` y hash SHA-256 en `lib/auth-dev.ts` (`isDevOrPreviewAuthAllowed`).
  2. _Validación de Origen (CSRF):_ Comprobación estricta de `origin` contra `new URL(request.url).origin` en `/api/auth/dev-login` y en subida/borrado de avatar en `/api/profile/photo`.
  3. _Prevención de DoS por Payload:_ Restricción de `Content-Length` y límite en lectura de texto crudo previo a deserialización JSON en `/api/auth/firebase` (16 KB), `/api/admin/users` (16 KB), `/api/teacher/courses` (64 KB) y `/api/profile/photo` (2 MB + sobrecarga multipart).
  4. _Privacidad y Control de Caché:_ Cabeceras `Cache-Control: private, no-store, max-age=0` y `Vary: Cookie` en respuestas de datos de usuarios (`/api/admin/users`), períodos (`/api/admin/periods`), cursos del estudiante (`/api/courses/me`) y cursos docentes (`/api/teacher/courses`).
  5. _Saneamiento de IPs de Proxy:_ Validación sintáctica y filtrado de caracteres maliciosos mediante regex en `direccionDeSolicitud()` de `lib/services/support-requests.ts`.
- **Límites:** Componentes de Discord omitidos según requerimiento explícito del usuario. Preservadas todas las aserciones de tests existentes sin debilitamiento ni modificación de sellos SHA-256.
- **Verificación:**
  - `pnpm run format` y `pnpm run format:check` (100% Prettier compliant).
  - `pnpm run verify:fast` (código 0, 609 tests unitarios, 68 sellos SHA-256, 31 especificaciones OpenSpec).
  - `pnpm run verify:invariants` (código 0, 35 tests de acceso y modelo académico).
  - `pnpm run lint` (código 0, cero advertencias, cero errores ESLint).

- React Doctor: los dos avisos de tamaño son recomendaciones de mantenibilidad; no se desactiva la regla ni se fragmentan componentes para mejorar la puntuación.
- PR Review Agent: el padre de messagesEnd sí es message-history, fuera de la lista. Su diagnóstico del DOM es falso. La prueba de historial largo reveló un desfase distinto de 44px al aparecer el estado de envío en móvil; el efecto de scroll ahora depende también del feedback, con regresión en los cuatro anchos.

## Handoff: Avisos y mensajes, "Lo pendiente primero", 2026-10-13

- **Delivered:** full redesign of the communications screen and the header bell on desktop and phones. Unread band with one stacked sheet per section (divider tab, tone head, fan-out, mark as read), day-grouped history that lists only read items, Mensajes directory with search and "Por responder" for teachers, docked conversation column (full-screen layer on phones) with grouped turns, day separators, unread marker, optimistic sending, per-conversation drafts and Enter to send. Bell: desktop popover and draggable `vaul` sheet with "Sin leer" first.
- **Scope:** UI only. No Firestore rule, function or data model change. Read receipts deliberately left out (they need thread-level markers and expose teachers' reading activity). `deriveNotifications` gained an optional limit plus `kind` and `dueDate`; new pure helpers `stampLabel`, `dayLabel`, `groupMessages`, `firstUnreadMessageId` and `awaitsTeamReply`, and the shared `lib/hooks/use-clock.ts`.
- **Verification:** `pnpm test` (production build), `verify:fast` (657 tests, 75 sealed files including the new `tests/communications-thread.test.ts`, 32 specs), `verify:invariants`, lint, TypeScript and Prettier. Agent QA: communications area at 320/390/768/1440 in Chromium, `communications.reply` and `communications.messages` in Firefox and WebKit, `shell.notifications` at 320/768/1440 and its loading state.
- **Known and separate:** `shell.palette`, `shell.palette-empty` and `shell.motion` fail at 320px on `main` too (palette overlay leaves the bottom navigation 0.4px exposed). `api.performance.isolation` needs `--production`. Evidence and captures: `docs/design/communications-review.md`; visual system recorded in `DESIGN.md` ("Avisos y mensajes").

## Handoff: rediseño de Avisos y mensajes, 2026-09-09

- **Entrega:** bandeja institucional con riel, búsqueda de conversaciones, avisos en filas, fechas, estados vacíos y redactor móvil visible. Pestañas con teclado y orientación ARIA responsive; scroll limitado al historial.
- **Integración:** incorporado `main` #169; preservadas sus mejoras de carga y adaptado únicamente el skeleton de comunicaciones al nuevo contenedor.
- **Verificación:** `pnpm test` (build y 624 pruebas), lint y seis recorridos Playwright aprobados. Invariantes 35/35; verify:fast 606 pruebas, 67 sellos y 31 specs, con repetición final por hook de push.
- **Evidencia y límites:** `docs/design/communications-review.md`. Conversaciones de prueba con transporte sintético; sin cambios de backend ni datos reales. Revisión visual independiente con un ajuste ARIA corregido y probado; su veredicto final no pudo ejecutarse por cuota del subagente.

## Handoff: modernización de componentes UI con registros oficiales (beUI, ReUI, coss.com, beautifului, transitions.dev), 2026-09-08

- **Alcance entregado:** Integración directa de 8 componentes desde fuentes y registros oficiales (`beui.dev`, `reui.io`, Cal.com/`coss.com/ui`, `transitions.dev` y `beautifului.dev`), adaptados a la gobernanza de diseño OKLCH de `DESIGN.md` e iconografía exclusiva `@phosphor-icons/react`.
  1. _Pestañas del Aula:_ `MorphingTabs` de beUI con indicador deslizante y resortes amortiguados en `ClassroomView.tsx`.
  2. _Paleta de Comandos (Ctrl+K):_ `CommandPalette` de beUI con cursor reactivo determinista, filtro difuso y navegación de teclado en `app/command-palette.tsx`.
  3. _Acciones Masivas Flotantes:_ `ExpandableActionBar` de beUI para selección múltiple de participantes en `PeopleSection.tsx`.
  4. _Zona de Entrega de Tareas:_ `FileUpload` de beUI con drag-and-drop, validación de 25 MB y progreso animado a Firebase Storage en `SubmissionSlot.tsx`.
  5. _Pila de Notificaciones:_ `NotificationStack` de beUI/ReUI con agrupación cronológica (Hoy, Esta semana, Anteriores) y física de resorte en `app/notification-panel.tsx`.
  6. _Visor de Auditoría y Rectificaciones:_ `DiffTable` de beautifului.dev en `GradeHistoryDialog.tsx` con deltas numéricos y estilo semántico.
  7. _Cuadrícula de Horario:_ Scheduler Columns de Cal.com (`coss.com/ui`) con módulos académicos UBB (`ACADEMIC_SLOTS`) y badge de clase en vivo `LivePulse` en `PlannerGrid.tsx` y `PlannerBlock.tsx`.
  8. _Micro-swaps de Botones:_ Transiciones instantáneas CSS $\le 120\text{ms}$ de transitions.dev en botones de copiado y guardado (`CourseRail.tsx` y `GradesSection.tsx`).
- **Límites:** Cero regresión funcional en lógica académica, cero debilitamiento de tests, accesibilidad WCAG 2.2 y cumplimiento estricto con `DESIGN.md`.
- **Verificación:** `verify:fast` (606 pruebas unitarias, 67 sellos SHA-256, 31 especificaciones OpenSpec), `verify:invariants` (35 pruebas), `format:check` y `typecheck` aprobados con código de salida 0.

## Handoff: eliminación de biblioteca de estudio y desacople de KaTeX, 2026-09-08

- **Alcance entregado:** Eliminación integral de la biblioteca estática (`public/biblioteca/` y `https://ceoubb.com/biblioteca/index.html`), desvinculación de accesos en UI (`portal-shell.tsx`, `portal-sheets.tsx`, `ResourcesView.tsx`, `PostsSection.tsx`), redirección 307 en `next.config.ts` (`/biblioteca/:path*` -> `/`), actualización del Service Worker (`public/sw.js` a `v9` eliminando precaché y rutas obsoletas), desacoplamiento de dependencias de KaTeX a `public/vendor/katex/` para fórmulas en aula virtual, actualización de categorías de FAQ (`recursos`), ajuste de documentos de gobernanza (`AGENTS.md`, `DESIGN.md`, `openspec/specs/mobile/spec.md`) y actualización de sellos de prueba SHA-256.
- **Límites:** Cero regresión en renderizado LaTeX de publicaciones del aula. Cero debilitamiento de aserciones de pruebas.
- **Verificación:** `verify:fast`, `verify:invariants`, `format:check`, `typecheck`, `lint` y suite de tests ejecutados con éxito.

## Handoff: auditoría de seguridad 081, 2026-09-08

- **Seguimiento PR #163:** corregidos tres avisos CodeQL en mocks de URL; cerrada fuga de blobs al abrir pautas, con limpieza propia para el visor persistente; revocación paralela acotada y cubierta por regresión. React Doctor local 100/100, con una excepción puntual explicada para el cleanup asíncrono; sin reglas globales desactivadas. PR Agent no propuso cambios. Tras la revisión pasan lint, TypeScript, build, 578 pruebas completas y 569 de `verify:fast`.
- **Worktree y rama:** `C:/Users/Pipe/.codex/worktrees/1265/CEOUBB`, `codex/correcciones-auditoria-seguridad-081`, base `f9fc4e4`.
- **Implementación:** revocación Firebase/Turso y Callables, cierre global informado, contrato e inmutabilidad de entregas, matrícula en lectura/borrado, importación Moodle restringida por período con control concurrente, descarga autenticada e invalidación de enlaces históricos, QTI acotado y cuota atómica de soporte. Endurecidos login, Turnstile, Discord y promoción CI; actualizados los lockfiles vulnerables.
- **Evidencia y promoción:** [ejecución y límites de la auditoría](docs/security/auditoria-081-ejecucion.md). Las pruebas usan cuentas, archivos y proveedores sintéticos. No hubo despliegue ni modificaciones de producción. CORS/IAM efectivos, navegador nativo, permisos Discord y CSP con nonces siguen requiriendo validación específica.
- **Contrato de tests:** se conservan assertions existentes; fixtures completos de entrega y timestamps actuales de firmas positivas. Nuevas regresiones en `tests/security-audit-081.test.ts`, matriz Firebase ampliada y prueba de login en navegador.
- **Verificación:** build y suite completa 578/578; `verify:fast` con 568/568 pruebas, 65 sellos y 29 especificaciones; invariantes 35/35; emuladores 8/8; navegador 4/4; lint y sintaxis Functions aprobados. Auditorías de ambos lockfiles sin avisos. React Doctor 86/100, cinco advertencias de rendimiento revisadas y ningún bug diagnosticado pendiente.

## Handoff: pulido del campus, 2026-09-04

- **Ajuste solicitado:** restaurado únicamente el icono gris de calendario junto a «En tu agenda»; se mantiene un solo acceso contextual.

- **Correcciones:** navegación lateral blanca con selección azul tenue; retiradas las franjas decorativas de cuestionarios; entrada al aula alineada y subrayada al pasar el cursor, sin movimiento de tarjeta; columnas del calendario con la misma reserva de scrollbar.
- **Simplificación:** eliminada la promoción de biblioteca del dashboard y el botón superior de calendario. La agenda conserva un único acceso contextual, sin iconos repetidos. Login, Merriweather y `public/biblioteca/` preservados.
- **Regresión reproducible:** `e2e/campus-polish.spec.ts` comprueba dashboard, hover, calendario y cuestionarios a 1918, 1440, 900 y 390 px contra la base local de demostración.
- **Verificación del pulido:** cuatro recorridos de navegador aprobados; `verify:fast` completado con typecheck, 559 pruebas, 64 sellos y 29 especificaciones; lint sin errores. La revisión visual independiente pidió retirar el texto redundante «Controles en línea», ya eliminado y recapturado.

## Handoff: rediseño del campus, 2026-09-04

- **Alcance entregado:** portal autenticado y soporte, con navegación azul profundo, Merriweather conservada, cursos compactos, agenda contextual, estados vacíos honestos, accesos docentes móviles, categorías de recursos y entrada directa al formulario de contacto. Auditoría: `docs/design/campus-review.md`. Sistema construido: `DESIGN.md`.
- **Límites:** login y `public/biblioteca/` preservados; sin dependencias nuevas, cambios de seguridad, cambios de datos de producción ni despliegue. CSS de rediseño aislado en `app/campus.css`, importado después de las capas existentes.
- **Corrección funcional:** `nextEntry` no devuelve evaluaciones pasadas. Nueva prueba `tests/dashboard-agenda.test.ts`; se añadió exclusivamente su sello SHA-256, sin cambiar pruebas ni sellos anteriores.
- **Verificación:** `verify:fast` pasó con 559 pruebas y 29 especificaciones; `verify:invariants` pasó con 35 pruebas. Compilación de producción completada. La suite completa pasó con 577 pruebas en ejecución secuencial. La ejecución paralela tuvo un fallo de salida del proceso de interop, aunque sus subpruebas pasaron; su ejecución aislada pasó con 10 pruebas. No se modificaron aserciones para resolverlo. React Doctor: 90/100, tres advertencias en los módulos de interoperabilidad no modificados.
- **UX local:** recorridos en 1440 × 1000 y 390 × 844, búsqueda administrativa y acceso a gestión docente móvil. Se comprobaron controles cargados, teclado en mensajes, saltos de soporte y desbordamiento del documento. Capturas de desarrollo en `.impeccable/review/`. Revisión independiente de Impeccable: `ship` para las correcciones puntuadas de gestión docente y aula.
- **Accesibilidad:** axe sin infracciones detectadas en siete pantallas y dos tamaños, con reglas WCAG A/AA hasta 2.2. Se añadió foco y nombre accesible a la región desplazable del calendario, con comprobación de teclado. El resultado corresponde a los estados probados, no a una certificación completa.
- **Desarrollo:** servidor en `http://localhost:3000`, con `TURSO_DATABASE_URL=file:local.db` y `CEOUBB_ENVIRONMENT=preview`; ejecutar `pnpm dev --port 3000` con esas variables si se reinicia. Las cuentas de demostración pertenecen a la base local. Para pruebas de producción, quitar `CEOUBB_ENVIRONMENT=preview` del proceso de pruebas.
- **Limitaciones:** las funciones de Firebase requieren sus servicios y credenciales; no se fabricaron conversaciones o resultados de producción. La automatización de Brave fue detenida por Computadora al no poder determinar con suficiente certeza la URL de la ventana. No se afirma una entrega visual verificada dentro de Brave.

## 2026-08-31: CEO-71 — arnés y evidencia de carga institucional P0.7

```text
Date: 2026-08-31
Human maintainer: Juako
AI assistant: Codex
Branch: elpapijuaco325/ceo-71-implementar-arnes-y-ejecutar-pruebas-de-carga-para-3000 / PR #104
Goal: implementar un arnés distribuido y demostrar 3.000 sesiones concurrentes durante 30 minutos en Staging.
Files changed: load-tests/institutional-capacity.js, scripts/capacity-*.mjs,
  .github/workflows/capacity-load-test.yml, tests/capacity-load-test.test.ts,
  docs/operations/capacity-load-test.md, docs/operations/evidence/ceo-71-2026-08-31.{md,json},
  docs/specs/p0-pilot-safety.md, docs/institutional/moodle-adecca-comparison.md, openspec/.
External services changed: Staging recibió 15.000 identidades sintéticas, 12.000 estudiantes,
  3.000 secciones y 72.000 matrículas idempotentes; Email/Password se habilitó sólo durante el run
  y volvió a quedar deshabilitado; los seis bypasses Vercel fueron revocados. Producción no se modificó.
Checks passed: GitHub Actions #33399710498 con 6/6 shards y consolidación PASS; 3.000 sesiones
  autenticadas, meseta sincronizada de 1.860 s, p95 HTTP 472 ms, p99 785 ms, cero 5xx,
  cero errores de autorización y cero respuestas inesperadas; 4.247.686 lecturas y 60.705
  escrituras Firestore; proyección CLP 425 por estudiante-año. verify:fast 463/463, lint y
  pnpm test con build Next.js 16.3 + 488/488.
Checks not run: simulacro de restauración P0.8 y validación equivalente en producción.
Production deployed: no; la prueba se limitó por guardas a ceoubb-staging.vercel.app,
  centro-de-estudio-ubb-staging y ceoubb-staging Turso.
Known risks: la evidencia es específica del commit y de Staging, no un SLA; Turso Platform Usage
  no estaba configurado, por lo que se midieron solicitudes/latencia pero no filas del proveedor;
  RPO 1 h y RTO 4 h siguen pendientes de CEO-6/P0.8.
Next recommended action: fusionar PR #104 y ejecutar el simulacro de restauración P0.8 sin rebajar umbrales.
```

## 2026-08-29: CEO-79 — motor de cuestionarios rápidos e importador GIFT/CSV

```text
Date: 2026-08-29
Human maintainer: Juako
AI assistant: Codex
Branch: elpapijuaco325/ceo-79-motor-de-cuestionarios-rapidos-quizzes-e-importador-de
Goal: Importar bancos GIFT/CSV y rendir controles temporizados con auto-save, corrección inmediata y nota auditable.
Files changed: app/views/classroom/QuizzesSection.tsx, app/views/classroom/ClassroomView.tsx,
  app/views/classroom/classroom-utils.ts, app/globals.css, lib/quizzes.ts, lib/firebase/quizzes.ts,
  lib/firebase-classroom-client.ts, lib/grades.ts, firebase/functions/quiz-engine.js,
  firebase/functions/generated/grades.js, firebase/functions/index.js, firebase/firestore.rules,
  tests/quizzes.test.ts, tests/quiz-engine.test.ts, tests/grades.test.ts, docs/specs/p19-quiz-engine-gift-import.md
External services changed: ninguno; no se desplegaron Functions ni reglas.
Checks passed: typecheck, ESLint, Prettier, sintaxis de Functions, next build, suite integral 465/465,
  React Doctor sin hallazgos, test-locking, git diff --check y navegador docente a 1280 px/390 px sin overflow ni overlay.
Checks not run: emulador Firestore y matriz real owner/docente/estudiante en staging.
Production deployed: no
Known risks: GIFT Cloze, matching, ensayo, ponderación parcial y multimedia quedan fuera de alcance;
  Functions y reglas deben desplegarse juntas en staging antes del portal.
Next recommended action: ejecutar matriz multirol en staging, validar un control completo y promover reglas/Functions/portal en ese orden.
```

## Implemented milestones

### 0. CEO-12 — Ambiente staging aislado de producción — completado 2026-08-23, PR [#78](https://github.com/CEOUBB/CEOUBB/pull/78)

- Codex / Joaquín — provisionó Firebase `centro-de-estudio-ubb-staging`, Firestore y Storage en `southamerica-west1`, Google Authentication y las cuatro Cloud Functions del repositorio. Turso `ceoubb-staging` recibió las cinco migraciones vigentes y un fixture determinista de 4 usuarios, 2 secciones y 8 matrículas; Firestore recibió 24 documentos sintéticos.
- El portal resuelve Firebase por entorno con configuración completa o fallo cerrado. Vercel Preview usa exclusivamente los identificadores y la base staging mediante el alias OAuth autorizado `ceoubb-staging.vercel.app`, mientras Production conserva sus valores anteriores.
- `.github/workflows/firebase-release.yml` verifica, despliega y siembra staging antes de permitir una promoción productiva del mismo commit. GitHub autentica staging con OIDC restringido al repositorio y al Environment `Staging`; no existe una llave JSON persistente. El token Turso está separado entre Preview y Production.
- Smoke real [#32686413407](https://github.com/CEOUBB/CEOUBB/actions/runs/32686413407): verificación, OIDC, guardas de targets, despliegue Firebase y resembrado aprobados; Production quedó omitido. El primer token Turso emitido fue revocado antes de usarse y sólo el reemplazo cifrado permanece activo.
- Verificación local: `verify:fast` 253/253, invariantes 31/31, formato, lint, Functions, OpenSpec estricto y `pnpm test` con build Next.js 16.3 + 278/278. Producción no fue desplegada ni modificada.
- Contrato vivo: [`openspec/specs/operations/staging/spec.md`](../../openspec/specs/operations/staging/spec.md). Cambio archivado: [`2026-08-23-create-staging-environment`](../../openspec/changes/archive/2026-08-23-create-staging-environment/proposal.md). Runbook: [`docs/operations/staging.md`](../operations/staging.md).

### 1. Study library

- Created a multi-course study library for EDO, Estadística, Estática, Inglés Comunicacional I, Termodinámica Aplicada, and Programación en Ingeniería/MATLAB.
- Added long-form university-style practice exercises, worked solutions, hints, personal notes, and study routes.
- Added KaTeX and mathematical display assets so equations appear as mathematics instead of programming notation.
- Added offline content to the Android bundle.

### 2. Web portal and institutional identity

- Built the responsive Centro de Estudio UBB portal and institutional login page.
- Adopted UBB-inspired colors and provided an independent-project disclaimer.
- Connected the custom domain and kept the temporary Sites hostname as an authorized Firebase domain.
- Added privacy, sitemap, PWA manifest, service worker, and link-preview assets.

### 3. Authentication and role model

- Replaced prototype/local login with Firebase Google authentication.
- Enforced student, teacher, and owner roles by verified email domain and developer exceptions.
- Added an owner administration surface and role-aware classroom behavior.
- Added the developer collaborator account `felipearce.2004@gmail.com` consistently across application policy and Firebase rules.

### 4. Estática collaborative beta

- Added teacher posts, links, direct file uploads, editing, deletion, progress monitoring, and student read/download behavior.
- Added Firestore and Storage rules to prevent students from modifying teacher content or other students' progress.
- Added a 50 MiB upload boundary.
- Added the FCM Function and Android topic subscription for new course material.

### 5. Android release preparation

- Added native Firebase services and Google sign-in support.
- Added offline access, privacy access, notification channel, file provider, and deep-link declarations.
- Added release signing configuration that reads ignored local keystore properties.
- Added Google Play and App Store visual placeholders to the web login while official URLs are pending.

### 6a. CEOUBB Design System rebuild and institutional polish — merged 2026-08-13, `claude/design-system-institutional-polish` (commit `5cea715`, PR [#8](https://github.com/CEOUBB/CEOUBB/pull/8))

- Claude Code — rebuilt the whole web surface (access screen, portal, aula, calendario, recursos, administración, `/privacidad`, web study library) on the owner's **CEOUBB Design System** from claude.ai/design (project `1730f6d2-1697-4fd1-bad0-f4e0b2863cd8`): paper canvas `#f4f6f9`, one accent `#0055b8`, navy `#002b5c` for the single dark band per page, `#e2e8f0` hairlines, Inter with the DS type ramp, DS radii/shadow/motion scales, academic palette for course accents. Removed the marketing download banner and the four-colour institutional rule; the "próxima evaluación" card became a one-line strip above the course grid. Font swapped Geist → Inter. `app/globals.css`, `app/layout.tsx`, `app/Portal.tsx`, `app/portal-views.tsx`, `app/Classroom.tsx`, `lib/courses.ts`, `public/biblioteca/assets/styles.css`
- Claude Code — **institutional polish pass** on top of the Design System rebuild, aimed at the university presentation (Canvas-grade chrome). (1) Typographic pairing: `Merriweather` (`--font-display`, next/font, weights 600/700) signs page titles, section titles, course names, cover headlines, the brand lockup and the large grade/progress figures; `Manrope` keeps every operational surface; numerals moved to `lining-nums tabular-nums` (`--num`) and monospace reserved for registry codes only. (2) The global app bar became a solid UBB Midnight Navy band (58px, `--header-height`) closed by a 2px heraldic rule (royal blue / sky / gold / red); header controls, avatar and account menu re-toned for the dark surface. (3) Sidebar densified (40px rows, flat icons, flush active rail, hairline course tiles). (4) Dashboard: removed the "Periodo 2026-2" kicker above the h1, page heads gained a hairline rule, course grid became `auto-fill minmax(304px, 1fr)`, course card restructured with a `.course-body` wrapper for a full-bleed colour banner (16:5 image slot accepting a teacher-uploaded cover through `--course-image`; upload flow itself not built). (5) Aula: square underlined tabs, richer navy cover with the course-tone rule and the eyebrow demoted to a chip, redundant `01/02` unit numbering removed. (6) Calendar aside no longer vertically centred; timeline, resources and empty states re-toned. (7) Access screen moved off its off-palette blues onto DS tokens with a white form card. `design-ceoubb.md` updated (serif ramp, `app-bar`, `course-card-banner`, new Do/Don't rules). `app/globals.css`, `app/layout.tsx`, `app/portal-views.tsx`, `app/Classroom.tsx`, `design-ceoubb.md`

### 6b. CI/CD pipeline, pre-flight deploy gates, and fast test scripts — merged 2026-08-13 (PR [#9](https://github.com/CEOUBB/CEOUBB/pull/9))

- Antigravity — established the primary GitHub Actions CI pipeline (`.github/workflows/ci.yml`) gating pull requests and pushes to `main` on Firebase Cloud Functions syntax check, TypeScript typecheck (`tsc --noEmit`), ESLint, and full build/test suite execution with pnpm dependency caching.
- Antigravity — added pre-flight quality gates to `.github/workflows/deploy.yml` preventing untested Vercel preview or production deployments.
- Antigravity — added fast developer scripts to `package.json`: `pnpm run test:unit` (runs 23 pure unit tests in ~130ms without forcing `next build`), `pnpm run typecheck`, and `pnpm run check:functions`. Produced plans 007, 008, and 009 in `plans/`. `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `package.json`, `plans/`
- Claude Code — multi-course engine, material folders, gradebook (official grades + student simulator), live badges. `lib/courses.ts`, `lib/grades.ts`, `app/Classroom.tsx`, `app/portal-views.tsx`, `app/Portal.tsx`, `firebase/*.rules`, `tests/`
- Codex — portal polish: the upcoming-evaluation strip now offers `Ir al ramo`; unavailable header controls and the course-page role badge removed; sidebar navigation remains open; course rows use tone-coloured folders; course cards use colour-only banners; course reference (`código - sección`) copies from the classroom header; empty announcement states direct teachers to publish and students to the course library. `app/Portal.tsx`, `app/Classroom.tsx`, `app/portal-views.tsx`, `app/globals.css`, `lib/courses.ts`

Verified at merge: `pnpm run lint` clean for `app/` (pre-existing `no-img-element` warnings only), `pnpm test` 44/44. **Not verified:** signed-in screenshots and the aula/notas/participantes tabs behind the institutional login — a manual visual pass is still owed (no test UBB credentials in the agent environment).

### 7. Academic Time-Blocking Planner (P2) & Discord Serverless Automation — merged 2026-08-14 (PR [#10](https://github.com/CEOUBB/CEOUBB/pull/10) & commits `a1f32f3`..`0d7c97b`)

- Pipe / Antigravity / Claude Code — Weekly academic planner (08:00–21:00) with per-course filter, due-date ribbon, overlap column layout, "now" time indicator, spent-hours veil, directional week navigation, quick block removal button, and personal block creation with completion toggle. Pure aggregation engine in `lib/planner.ts` with Firestore persistence in `users/{userId}/calendar_events`. Firestore security rules updated and deployed to production. Unit test suite in `tests/planner.test.ts`. `lib/planner.ts`, `lib/firebase-classroom-client.ts`, `lib/portal-utils.ts`, `app/portal-views.tsx`, `app/Portal.tsx`, `app/Classroom.tsx`, `app/globals.css`, `firebase/firestore.rules`, `tests/planner.test.ts`.
- Pipe / Antigravity — AI Daily Standup & Task Launchpad Bot + Vercel Cron + Discord Serverless Interactions: automated standup powered by Gemini (`STANDUP_GEMINI_API_KEY`), Vercel Cron, and Discord REST/Interactions API. Serverless HTTP Discord Interactions route with Ed25519 cryptographic SPKI verification (`DISCORD_PUBLIC_KEY`), interactive Launchpad buttons with 1-click agent prompts and terminal starters. `app/api/discord/interactions/route.ts`, `app/api/cron/standup/route.ts`, `vercel.json`, `scripts/daily-standup-bot.js`.

### 8. Study Resources Hub (P3), Paper Header Redesign & Command Palette — completed 2026-08-14

- Rebuilt `ResourcesView` per spec `docs/specs/p3-study-resources-hub.md`: 4 structured blocks (Ecosistema CEOUBB, Asistentes de inteligencia artificial split into 100% gratis vs Plan gratuito*, Beneficios institucionales with verification routes, and Portales oficiales UBB). Added 13 vector/raster brand marks (`public/brand/adecca-mark.webp`, `public/brand/werken-mark.webp`), responsive mosaic grid, accessible focus-visible styles, and removed hardcoded 6-course dependency.
- Portal Header Redesign: migrated from solid navy chrome to paper canvas translucent header (`backdrop-filter: blur(16px)`), heraldic rule separator (royal blue / sky / gold / red), context trail, responsive collapses, and native `<details>` account menu with outside-click and Escape key dismissal.
- Global Command Palette (`app/command-palette.tsx`): native `<dialog>` command palette accessible via `Ctrl`/`⌘` + `K` and search control. Real-time filtering across views and courses with arrow key navigation, focus trap, and keyboard shortcuts.
- Sidebar Polish: fixed 268px sliding rail with `--rail-width`, `inert` attribute when closed for accessibility compliance, 18px icons, and two-line clamped course names.
- Files: `app/Portal.tsx`, `app/portal-views.tsx`, `app/command-palette.tsx`, `app/globals.css`, `docs/specs/p3-study-resources-hub.md`, `public/brand/adecca-mark.webp`, `public/brand/werken-mark.webp`.

### 9. Discord AI Bridges & Automation Suite — completed 2026-08-14

- Context history injection: `fetchChannelConversationContext` in `scripts/discord-context-helper.js` pulls the last 8 channel messages and quoted replies, injecting them into the prompt/system instruction across Antigravity, Claude, and Codex bridges (`scripts/discord-antigravity-bridge.js`, `scripts/discord-claude-bridge.js`, `scripts/discord-codex-bridge.js`).
- Persistent session storage on disk in `.cache/sessions-<bridge>.json`.
- Secure CLI process spawning with `spawnSafeCommand` preventing Windows command string escaping issues.
- Direct GitHub REST API integration for PR and commit queries in Antigravity Bridge.
- Slash commands `/doctor` (runs `typecheck`, `test:unit`, `lint` in background and outputs an embed) and `/review-pr [numero]` (audits GitHub PR diff against `AGENTS.md` and university scale standards using Gemini 3.7) in `scripts/daily-standup-bot.js`.
- GitHub Actions CI/CD Webhook route in `app/api/webhooks/github/route.ts` with HMAC-SHA256 signature verification (`lib/github-signature.ts`) and Gemini 3.7 automated failure diagnosis and fix suggestions in Discord.
- Created `#🧪-❙-tests` private testing channel on Discord with `@everyone` view access denied.
- Unit test suite: added `tests/github-webhook.test.ts` (37/37 tests passing).
- Files: `scripts/discord-context-helper.js`, `scripts/discord-antigravity-bridge.js`, `scripts/discord-claude-bridge.js`, `scripts/discord-codex-bridge.js`, `scripts/daily-standup-bot.js`, `app/api/webhooks/github/route.ts`, `lib/github-signature.ts`, `tests/github-webhook.test.ts`, `package.json`, `PLAN.md`, `PLAN_ARCHIVE.md`.

### 6. Firebase production setup completed on 2026-08-09

- Created the Storage bucket in Santiago.
- Published Storage rules.
- Enabled required Cloud Functions, Cloud Build, Artifact Registry, Cloud Run, Eventarc, Pub/Sub, Storage, and Firebase Extensions APIs.
- Updated Functions from deprecated Node.js 20 to Node.js 22.
- Added `@google-cloud/functions-framework` for pnpm-compatible Cloud Functions builds.
- Deployed `notifyStudentsOnCoursePost` and `deleteMyAccount` successfully.
- Enabled automatic cleanup for old Functions container images.

## Recent implementation history

| Commit    | Result                                                                         |
| --------- | ------------------------------------------------------------------------------ |
| `0681499` | Deployed Firebase Functions with Node.js 22 and Functions Framework dependency |
| `ab2d960` | Refined institutional login layout                                             |
| `0f6242b` | Removed standalone APK download from login                                     |
| `6a6384e` | Added mobile store placeholders                                                |
| `fbf4ea9` | Authorized the developer collaborator                                          |
| `37dc261` | Adopted UBB institutional visual identity                                      |
| `d99f935` | Fixed Firebase Google sign-in loop                                             |
| `dd040ea` | Added Android app and Firebase backend                                         |
| `540fce3` | Unified Firebase classroom work and store-compliance preparation               |

## Handoff template for future agents

Copy this block into the end of the relevant task update or replace the previous completed-task note:

```text
Date:
Human maintainer:
AI assistant:
Branch / commit:
Goal:
Files changed:
External services changed:
Checks passed:
Checks not run:
Production deployed: yes/no; target:
Known risks:
Next recommended action:
```

## Last handoff

Date: 2026-08-09  
Human maintainer: project owner  
AI assistant: Codex  
Branch / commit: `main` / baseline `0681499`  
Goal: finish the initial Firebase Storage and Functions production setup, then create cross-agent documentation.  
External services changed: Storage rules published; Cloud Functions and required Google Cloud APIs enabled; two Functions deployed in Santiago; Artifact Registry cleanup policy enabled.  
Checks passed: Storage rules compiled; Functions source syntax check; both Functions listed as active with Node.js 22.  
Checks not run: real multi-role upload test, physical-device FCM test, account-deletion end-to-end test, App Check validation.  
Production deployed: yes, Firebase project `centro-de-estudio-ubb`.  
Known risks: billing alerts and App Check remain unset; account-deletion compliance is unresolved; store approvals and iOS implementation remain pending.  
Next recommended action: execute P0.1–P0.3 with real owner, teacher, and student accounts before further feature development.

---

Date: 2026-08-09  
Human maintainer: project owner  
AI assistant: Claude Code  
Branch / commit: `main`, uncommitted at time of writing (baseline `eda2776`)  
Goal: redesign the institutional login screen (visual only; no auth, role, or rules changes).  
Files changed: `app/Portal.tsx` (`AccessScreen` markup), `app/globals.css` (access-screen styles).  
External services changed: none.  
Summary: replaced the centered single-column screen with a 50/50 split (deep-blue brand panel plus light action panel); the crest and wordmark form one large lockup with the eyebrow lifted out of the flex row so crest and wordmark share an exact vertical centre; the four-colour UBB band moved from a top stripe to the panel seam and its blue segment was brightened from `#0057a4` to `#0d8ae0` because the original was only 1.12:1 against the panel and read as a band starting 40% down; a cropped crest watermark at 6% opacity fills the brand panel; the login card, its `backdrop-filter`, and the store-badge caption were deleted.  
Checks passed: `npm test` 6/6; `npx eslint app/Portal.tsx` at lint parity with baseline (2 pre-existing errors, 4 pre-existing `no-img-element` warnings, none added); layout measured in-browser at 1920/1440/1024/900/390/320 with no horizontal overflow and no display-text clipping; crest/wordmark centre offset measured at 0px; WCAG AA contrast verified on every text pair (lowest 5.27:1); all four brand assets 200 OK; no console errors.  
Checks not run: real Google sign-in against Firebase from this session, visual screenshot capture (Browser pane was not displayed, so the page never composited frames), physical-device check.  
Production deployed: no.  
Known risks: the Android bundled login (`android/app/src/main/assets/www/`) still uses the previous layout and was deliberately left untouched, so web and Android login now differ visually.  
Next recommended action: sign in once with a real `@alumnos.ubiobio.cl` account to confirm the button's working/error states render correctly, then decide whether to propagate the layout to the Android asset bundle.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Claude Code
Branch / commit: `claude/nextjs-vercel-migration`, uncommitted (baseline `eda2776`)
Goal: migrate the web app from vinext/OpenAI Sites (Cloudflare D1 + R2) to Next.js on Vercel, per `PROMPT_NEXTJS_MIGRATION.md`.

Files changed:

- `package.json`: scripts now `next dev/build/start`; removed `vinext`, `vite`, `wrangler`, `@cloudflare/vite-plugin`, `@vitejs/plugin-react`, `@vitejs/plugin-rsc`, `react-server-dom-webpack`; added `next` 16.3.0 and `@libsql/client`.
- Deleted: `worker/index.ts`, `vite.config.ts`, `.openai/hosting.json`, `build/sites-vite-plugin.ts`, `examples/d1/`, `app/chatgpt-auth.ts` (unused OpenAI Sites helper).
- Deleted as dead code: `app/api/courses/estatica/{files,posts,progress}/route.ts` and `app/api/files/[id]/route.ts`. These had no callers anywhere in the repo — the UI uses Firebase for the classroom — and were the only consumers of R2. Their `posts`, `files`, and `progress` tables were removed from `db/schema.ts`.
- `db/index.ts`: Cloudflare D1 binding replaced with libSQL/Turso via `drizzle-orm/libsql`, driven by `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`, client cached per process.
- `app/Portal.tsx`: two `let stop… = () => undefined` declarations annotated `() => void`. Latent type error that `vinext build` never surfaced because it did not type check; `next build` does.
- `tests/rendered-html.test.mjs`: the three rendering tests called the deleted Worker entry through `dist/server/index.js`. They now spawn `next start` on port 3123 once and fetch over HTTP. Assertions unchanged.
- `eslint.config.mjs`: ignores `**/assets/vendor/**`, `android/**`, `firebase/**`.
- `next-env.d.ts`, `AGENTS.md`, `README.md`: framework references updated.

Chosen database: Turso/libSQL, not Neon or Vercel Postgres. Reason: the schema, the two committed Drizzle migrations, and the D1 export are all SQLite, so this is a driver swap with no dialect conversion, no migration rewrite, and a data migration that is a plain SQL dump import. Neon/Postgres would require converting `sqliteTable` to `pgTable`, regenerating migrations, and transforming the dump. Swap to Neon later if Postgres becomes a requirement.

External services changed: none. No Vercel project created, no Turso database created, no D1/R2 resource touched or deleted, no DNS change.

Checks passed:

- `next build`: compiles, type checks, 11 routes.
- `node --test tests/rendered-html.test.mjs`: 6/6.
- Both committed Drizzle migrations applied cleanly to a scratch libSQL file database.
- Every DB-backed route exercised against that database on `next dev`, signed out and with a seeded owner session: `/api/auth/me` returns `{"user":null}` signed out and the full user with `role: "owner"` when a session row exists (session/user join works); `/api/admin/users` returns 403 signed out and the user list for the owner; `/api/notifications` returns 401 signed out, an empty list with a session, and its POST upsert writes `readAt`; `/api/auth/logout` clears the cookie; `/api/auth/firebase` rejects an invalid ID token at Google's endpoint. No console errors on the rendered page.
- `.env.local` (git-ignored) holds `TURSO_DATABASE_URL=file:local.db` for local development; `local.db*` was added to `.gitignore`.

Checks not run:

- Anything against a hosted Turso database or the real production data. Verification used a local SQLite file, which exercises the driver and queries but not network latency, auth tokens, or Turso limits.
- Auth/role matrix with real Google accounts. Requires a deployed preview.
- D1 → Turso data migration and row-count comparison.
- Upload/download round-trip and the 50 MiB boundary. These now live entirely in Firebase Storage; the deleted D1/R2 routes had a 25 MiB limit and no callers.
- `npm ci` from the refreshed lockfile. A wrangler/miniflare dev server from another session held `node_modules` locked, so dependency removal was applied to `package.json` and `package-lock.json` via `npm install --package-lock-only`. The installed `node_modules` still contains the removed packages. Stop that dev server and run `npm ci` to confirm a clean install builds.

`npm run lint`: 10 errors remain, all pre-existing and untouched by this task — 2 `react-hooks` in `app/Portal.tsx`, 2 `no-html-link-for-pages` in `app/privacidad/page.tsx`, 6 in `public/biblioteca/assets/app.js`. The migration added none. Fix as separate work.

Production deployed: no. `ceoubb.com` still serves the OpenAI Sites deployment.

Known risks:

- No production data has moved. Cutting over before the D1 import would silently create an empty user/session table and log everyone out.
- `app/chatgpt-auth.ts` had uncommitted local edits from an earlier session and was deleted with them. The file was unreferenced and OpenAI Sites-specific, so it was in scope to delete, but those edits are unrecoverable.
- `firebase/functions` uses pnpm and is unaffected; the root project stays on npm.

Cutover runbook, owner-run, in order:

1. Stop the stale wrangler dev server, then `npm ci && npm run build` to verify a clean install.
2. `npx wrangler d1 export DB --remote --output=d1-export.sql` against the Sites D1 database.
3. Create the Turso database and import: `turso db shell <name> < d1-export.sql`.
4. Compare `SELECT count(*)` for `users`, `sessions`, `notifications`, and `notification_reads` between D1 and Turso before going further.
5. Create the Vercel project (zero config), set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, deploy a preview.
6. Add the Vercel preview hostname to Firebase Authentication authorized domains, or Google sign-in will fail on the preview.
7. Run the full role matrix on the preview: owner, collaborator, `@ubiobio.cl`, `@alumnos.ubiobio.cl`, rejected Gmail, rejected external university, signed-out visitor.
8. Only after the preview passes: move DNS with owner sign-off, then decommission the Sites project, D1, and R2.

Next recommended action: run steps 1–4 of the cutover runbook. The code is ready; everything remaining needs credentials this session does not have.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Codex
Branch / commit: `codex/fix-vercel-lockfile`, based on `7acead5`
Goal: fix the Vercel install failure caused by an obsolete root pnpm lockfile after the Next.js migration.
Files changed: deleted the obsolete root `pnpm-lock.yaml`; retained `package-lock.json` as the canonical web lockfile; updated `PLAN.md`.
External services changed: none.
Checks passed: clean `npm@11.6.2 ci`; `npm run build`; `npm test` with 6/6 tests passing.
Checks not run: Vercel redeployment. `npm run lint` still reports the same 10 pre-existing errors and 4 warnings documented by the migration handoff; this change adds no source lint findings.
Production deployed: no.
Known risks: `npm audit` reports 8 dependency advisories (1 low, 4 moderate, 3 high); dependency remediation was not mixed into this deployment fix.
Next recommended action: commit and merge this branch, then redeploy the Vercel project and confirm that the install step uses npm.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Codex
Branch / commit: `codex/stage-vercel-domain`, based on `7e5374e`
Goal: move `ceoubb.com` and `www.ceoubb.com` from OpenAI Sites to the existing Vercel project without interrupting the live site.
Files changed: `PLAN.md` only.
External services changed: attached `ceoubb.com` and `www.ceoubb.com` to Vercel project `ceoubb`; Namecheap DNS, OpenAI Sites, Firebase, Turso, and production traffic were not changed.
Checks passed: Vercel MCP confirmed production deployment `dpl_CdhC9bBrK9zmhUbFLxrxo8WRE5jM` is `READY`; the protected deployment rendered the homepage and `/api/auth/me` returned a signed-out response; Vercel confirmed both custom domains are owned by the current team and attached to the project; Vercel DNS verification reported the current OpenAI Sites records and the required replacement records.
Checks not run: real Google sign-in, role matrix, authenticated database routes, and DNS cutover verification. Vercel has no project environment variables, so these checks would not be valid yet.
Production deployed: no new deployment; no DNS cutover. OpenAI Sites remains live at `ceoubb.com`.
Known risks: `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are absent from Vercel. A valid institutional login would reach `getDb()` and fail until the Turso database is imported and those variables are configured. The Vercel hostname also needs confirmation in Firebase Authentication authorized domains before sign-in testing.
Next recommended action: import and compare the D1 data in Turso, configure both Turso variables in Vercel, redeploy and run the preview role matrix. After those checks pass, replace the two Namecheap `@` A records with `216.198.79.1` and `64.29.17.1`, replace the `www` CNAME with `797a21e0385c8eaf.vercel-dns-017.com`, preserve the email-forwarding SPF record, verify both domains in Vercel, and test `https://ceoubb.com` before decommissioning Sites.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Codex
Branch / commit: `codex/stage-vercel-domain`, based on `7e5374e`
Goal: preserve the OpenAI Sites D1 data in Turso and prepare the clean Vercel production deployment before the DNS cutover.
Files changed: `PLAN.md` only on the handoff branch. Temporary migration helpers were committed on isolated local branches and were not added to the production source.
External services changed: exported the Sites D1 database through a short-lived token-protected worker version; imported the complete export into Turso; restored Sites version 15 and removed the Sites migration secret; removed both temporary Vercel preview deployments and their environment variables; deployed clean production deployment `dpl_5sopBswfrCGhEVm8pAU5rgVRqkhw` with the configured Turso variables. Namecheap DNS and live production traffic were not changed.
Checks passed: source and Turso counts match exactly for all eight exported tables: `__appgarden_migrations=2`, `users=3`, `sessions=1`, `notification_reads=1`, and `files=0`, `notifications=0`, `posts=0`, `progress=0`; the clean Vercel deployment built successfully; `/` and `/api/auth/me` both returned HTTP 200; Vercel reconfirmed the preferred DNS targets as apex A records `216.198.79.1` and `64.29.17.1` plus `www` CNAME `797a21e0385c8eaf.vercel-dns-017.com`.
Checks not run: real Google sign-in, authenticated role matrix, and post-cutover checks on `https://ceoubb.com`; these require the DNS cutover.
Production deployed: yes to Vercel, but Namecheap still routes `ceoubb.com` to OpenAI Sites. Sites was restored to its pre-migration version after the export.
Known risks: the DNS cutover is still pending because the available Namecheap browser session is signed out. Do not decommission Sites, D1, or R2 until both hostnames route to Vercel and authentication is verified.
Next recommended action: the owner signs in to the open Namecheap tab, then Codex replaces only the two apex A records and the `www` CNAME, preserves the email-forwarding SPF record, waits for Vercel verification, and runs the production smoke tests.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Codex
Branch / commit: `codex/stage-vercel-domain`, based on `7e5374e`
Goal: complete the production DNS cutover from OpenAI Sites to Vercel.
Files changed: `PLAN.md` only.
External services changed: in Namecheap, replaced the two apex A records with `216.198.79.1` and `64.29.17.1`, and replaced the `www` CNAME with `797a21e0385c8eaf.vercel-dns-017.com`; preserved the email-forwarding SPF record and both Sites validation TXT records for rollback. Vercel issued automatically renewing certificates for both hostnames. The Sites source repository was returned to its original worker code, and the local D1 export plus temporary build archives were deleted after verification.
Checks passed: Namecheap displayed all three saved replacement records; the authoritative Namecheap resolver plus Cloudflare `1.1.1.1`, Google `8.8.8.8`, and Quad9 `9.9.9.9` returned the Vercel targets; Vercel reported `misconfigured=false` for both hostnames; HTTP reached Vercel and redirected to HTTPS; direct HTTPS checks against both Vercel edges returned HTTP 200 with valid certificates; the signed-out `/api/auth/me` route returned HTTP 200 on the clean production deployment.
Checks not run: real Google sign-in and the complete production role matrix. The local recursive resolver was still serving the previous apex A records from cache immediately after the cutover, while all independently queried public and authoritative resolvers had already updated.
Production deployed: yes. The clean Vercel deployment is active and DNS now routes both production hostnames to it.
Known risks: OpenAI Sites, D1, R2, and the two `_cf-custom-hostname` TXT records remain available as a rollback path. Do not remove them until authentication and the role matrix pass against the production hostname.
Next recommended action: test owner, collaborator, teacher, student, rejected account, and signed-out flows on `https://ceoubb.com`; after they pass, remove the obsolete Sites validation TXT records and deliberately decommission the old Sites infrastructure.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Claude Code
Branch / commit: `claude/security-audit-fixes`, based on `3fd25d0`
Goal: remediate the eight findings of the security audit performed against `7e5374e` and re-verified against `3fd25d0`.

Files changed: `lib/auth.ts`, `app/api/auth/firebase/route.ts`, `app/api/auth/me/route.ts`, `app/api/admin/users/route.ts`, `lib/firebase-classroom-client.ts`, `app/Portal.tsx`, `app/globals.css`, `next.config.ts`, `firebase/firestore.rules`, `firebase/storage.rules`, `android/app/src/main/java/cl/ubb/centroestudio/ClassroomService.java`, `tests/rendered-html.test.mjs`, `package-lock.json`.

External services changed: none. No rules were deployed, no Function was redeployed, no Vercel deployment was promoted.

Findings and remediation:

1. The web session recomputed every role from the email domain, so `users.role` was never read and `PATCH /api/admin/users` was a silent no-op. The stored column is now authoritative; the email domain decides the role only when the account is first created. The sign-in handler no longer rewrites the role on every login, and the institutional-domain allowlist gate is unchanged. A guard rejects rank changes on the two developer accounts.
2. Firestore rules let any user delete their own `users/{uid}` document; both clients then recreated it at the email-derived role on the next sign-in, so any demotion or suspension was self-revertible. Profile deletion is now owner-only. `deleteMyAccount` is unaffected because it runs through the Admin SDK.
3. No HTTP security response headers existed. `next.config.ts` now sends a Content-Security-Policy with `frame-ancestors 'none'`, plus `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and HSTS on every route.
4. The session cookie derived its `Secure` attribute from a request-supplied protocol. It is now set whenever `NODE_ENV` is production, on both the session cookie and the clearing cookie.
5. `deleteMyAccount` never removed the mirrored web account, so the `users` row and any unexpired sessions survived. `DELETE /api/auth/me` now removes the caller's sessions, notifications, notification reads, and user row, and clears the cookie.
6. Uploaded course files persisted a permanent unauthenticated Firebase download URL in the post document, bypassing the member-only Storage read rule. New uploads store only `storagePath`; web and Android resolve a URL on demand through `getDownloadURL`, which enforces the rules. Reads stay backward compatible with existing documents.
7. `npm audit` reported three high advisories, of which `ws` was reachable in production through `@libsql/client`. The lockfile now resolves `ws` 8.21.3 and the production tree reports zero vulnerabilities.
8. Firestore and Storage rules accepted an arbitrary `courseId`, and the notification Function derived its FCM topic from it. All course paths are pinned to `estatica`.

Checks passed: `npm test` 11/11, including five new assertions covering the role invariant, the cookie flag, the rules lockdown, the removal of persisted download URLs, and the response headers measured over HTTP. `npm run build` compiles and type checks. `npm run lint` reports 10 errors and 4 warnings, exactly the documented pre-existing baseline, with none added. `npx tsc --noEmit` clean. The production headers were verified in a browser against `next start` on the login page and the `/biblioteca/` library, with no CSP violations.

Checks not run: Google sign-in end to end, so the CSP was not exercised against the real Firebase Authentication popup; the multi-role matrix; the Firebase rules were not compiled or deployed and no Emulator Suite test exists; the Android change is uncompiled because the repository has no Gradle wrapper.

Production deployed: no.

Known risks:

- The CSP is the change most likely to break production. Deploy a Vercel preview and complete one real Google sign-in before promoting it.
- The Firestore and Storage rule changes must be deployed for findings 2 and 8 to take effect. Pinning the course paths to `estatica` will deny any other course id, which is correct today because both clients hardcode `estatica`.
- The Android change needs `gradle :app:assembleDebug` and a device test: upload a file, confirm it appears in the feed and opens. The posts listener now resolves one download URL per file per snapshot; acceptable for the beta, worth batching if the file count grows.
- Finding 6 stops new leaks but does not revoke download URLs already stored on existing posts. Rotating those object tokens is a separate console task.
- Residual on finding 2: a suspended account can still reset its role by deleting its entire Google-linked account and registering again, which is inherent to deriving roles from an email domain. Closing that needs an email-keyed blocklist checked on profile creation; deferred until suspension is actually used.
- Four moderate advisories remain in `drizzle-kit` through `esbuild`. They are devDependency-only and need a breaking major, so they were left alone.

Next recommended action: deploy a Vercel preview from this branch, complete one institutional sign-in to validate the CSP, then deploy the Firestore and Storage rules and run the P0.1 and P0.2 matrices before promoting to production.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Claude Code
Branch / commit: working tree on `main`, based on `15cb2a2`. Not committed.
Goal: act on the five architecture findings raised by the architecture review of `15cb2a2` — one access policy, one classroom module, delete the dead notification bell, shrink the session module, and replace source-text tests with behavioural ones.

Files changed: `lib/access-policy.ts`, `lib/auth.ts`, `lib/firebase-classroom-client.ts`, `app/Portal.tsx`, `app/globals.css`, `app/api/auth/firebase/route.ts`, `app/api/auth/me/route.ts`, `app/api/admin/users/route.ts`, `db/schema.ts`, `drizzle/0002_drop_rut_password_notifications.sql`, `drizzle/meta/*`, `tests/rendered-html.test.mjs`, `tests/access-policy.test.ts` (new), `package.json`, `tsconfig.json`, `AGENTS.md`. Deleted: `app/api/notifications/route.ts`.

External services changed: none. No migration was applied, no rules were deployed, no Function was redeployed, no Vercel deployment was promoted.

What changed and why:

1. Access policy. `roleForEmail` moved into `lib/access-policy.ts`, which now also exports `AccountRole`, `STUDENT_DOMAIN`, `TEACHER_DOMAIN` and an `ACCESS_CASES` matrix. The three TypeScript copies were deleted: `roleForEmail` in `lib/auth.ts`, `roleFor` in `lib/firebase-classroom-client.ts`, and the inline ternary in `app/Portal.tsx` that decided a post author's role. The rules files and the Android service still hold their own copies because they cannot import TypeScript; a conformance test now asserts they name the same owner addresses and domains.
2. Classroom module. `lib/firebase-classroom-client.ts` no longer hands raw Firestore records to React. `watchClassroom(teaching, onChange, onError)` syncs the profile once, subscribes to posts and to progress, and emits shaped `ClassroomPost` / `ClassroomFile` / `ClassroomStudent` values. `EstaticaClassroom` lost about 50 lines of mapping and orchestration and now holds one `ClassroomState`. `updateClassroomPost(id, Record<string,string>)` was replaced by `editClassroomPost` and `renameClassroomFile`. Commands wait for the Firebase user instead of re-running the profile sync, which removes one Firestore read and one write per publish, upload and progress tick.
3. Notification bell. `GET/POST /api/notifications`, the `notifications` and `notification_reads` tables, the `NotificationMenu` component with its 30-second poll, its CSS, and the cascade deletes in `DELETE /api/auth/me` are gone. The table had no writer and filtered on the retired course id `estatica-440299`, so the bell was permanently empty. FCM on `course_estatica_students` remains the only notification path.
4. Session module. `lib/auth.ts` dropped `hashPassword`, `verifyPassword`, `isValidRut`, `formatRut`, `normalizeRut`, `findUserByIdentifier`, `canPublish` and `publicRut` — all unreachable since password login and RUT identity were retired to `410` routes. `users.rut`, `users.password_salt` and `users.password_hash` were dropped from the schema, and `rut` was removed from `PublicUser` and from the account popover, where it always rendered an empty string.
5. Test seam. `tests/access-policy.test.ts` calls the policy directly under `--experimental-strip-types`. `tests/rendered-html.test.mjs` now migrates a throwaway libSQL database, seeds an owner, a teacher and a student, and starts `next start` against it, so sessions, expiry, forged tokens, logout, the `Secure` cookie flag and the owner-only administration endpoint are exercised over HTTP instead of matched with regular expressions. Nine source-text assertions were replaced by fourteen behavioural ones; the remaining regex tests cover the store badges and the Firebase rules, which no test process can execute.

Checks passed: `npm test` 24/24 — `next build` compiles and type checks, then both test files pass. `npx tsc --noEmit` clean. `npm run lint` reports 8 errors and 9 warnings, all pre-existing in `app/privacidad/page.tsx` and `public/biblioteca/assets/app.js`, none in the changed files. The access screen was loaded in a browser against the running dev server: it renders and the console is clean.

Checks not run: no institutional Google sign-in, so the deepened classroom module was not exercised against real Firestore — posts, files, progress, upload and the teacher tools are unverified end to end. The Firebase rules were not compiled or deployed. The Android app was not built; it was not modified either. The role matrix was tested at the web session and administration layer only, not through Firebase Authentication.

Production deployed: no.

Known risks:

- `drizzle/0002_drop_rut_password_notifications.sql` is destructive and MUST be applied to Turso before this code is deployed. `POST /api/auth/firebase` no longer writes `rut`, `password_salt` or `password_hash`, so sign-in will fail against the old schema on the `NOT NULL` constraints. The migration also drops `files`, `posts`, `progress`, `notifications` and `notification_reads`; the first three were already orphaned by the Vercel migration and hold retired D1 classroom data. Take a Turso backup first.
- The classroom refactor is the change with the least verification. Before promoting, sign in on a preview as a teacher and as a student and check: the post feed loads, a file upload appears and opens, rename and delete work, and a student's progress checkbox persists across a reload.
- `tsconfig.json` gained `allowImportingTsExtensions`, which is required for the test to import `lib/access-policy.ts` by path. It permits `.ts` import specifiers everywhere; no application module uses one.
- The remaining regex assertions on the Firebase rules are still a drift alarm, not a proof. Emulator Suite rule tests are still the right next step and are still absent.

Next recommended action: review the diff, then apply `drizzle/0002` to a Turso branch or copy and deploy a Vercel preview against it. Complete one institutional sign-in as a teacher and one as a student to validate the deepened classroom module before promoting to production.

---

Date: 2026-08-09
Human maintainer: project owner
AI assistant: Antigravity
Branch / commit: working tree on `main`. Not committed.
Goal: complete transition from npm to pnpm and remove npm entirely across the project, enforce pnpm policy in `AGENTS.md`, update lockfile and dev environment scripts.

Files changed:

- `package-lock.json`: deleted.
- `pnpm-lock.yaml`: generated and updated via `pnpm install` / `pnpm approve-builds`.
- `package.json`: added `"packageManager": "pnpm@11.18.0"`.
- `.claude/launch.json`: updated `"runtimeExecutable"` to `"pnpm"`.
- `README.md`: updated all commands to `pnpm`.
- `AGENTS.md`: updated architecture, setup, testing commands, and added strict policy prohibiting npm/bun and mandating `pnpm` (with `npx` permitted for tools that cannot run via `pnpm dlx`).
- `PLAN.md`: updated handoff documentation.

Checks passed: `pnpm install --frozen-lockfile` clean; `pnpm test` 24/24 tests passed (Next.js production build succeeded and both test suites passed).
Checks not run: Vercel preview deployment. `pnpm run lint` reports 8 errors and 9 warnings (pre-existing baseline).

Production deployed: no.
Known risks: None added by the package manager migration.
Next recommended action: Proceed with preview testing and deployment as planned.

---

Date: 2026-08-10
Human maintainer: project owner
AI assistant: Claude Code
Branch / commit: working tree on `main`. Not committed.
Goal: raise the visual and interaction quality of the web portal without introducing a second design language, remove dead UI, and close the accessibility and notation gaps that the existing design system already required.

Approach: targeted evolution inside the design system documented in `AGENTS.md` ("Web design system"). No UI kit, animation library, or icon set was added. The existing Tailwind-preflight + CSS custom properties + Motion + Phosphor + Geist stack was kept, because adding shadcn/HeroUI/GSAP here would have created exactly the templated look the request asked to remove, and `AGENTS.md` prefers targeted changes over broad rewrites.

Files changed:

- `app/globals.css`: `--ink-3` darkened from `#6b8ba3` to `#517488`; form placeholder switched from `#93aec2` to `--ink-3`; deleted the dead `.icon-action`, `.notification-menu`, `.notification-popover`, `.notification-kind` and `.unit-menu` rule sets; `.course-sidecards` replaced by `.course-facts`; `.resource-cards`/`.coverage` replaced by `.resource-layout`/`.resource-primary`/`.resource-aside`/`.coverage-list`; added `.math`, `.course-head`, `.timeline-when`, `.tool-status.ok`, `.tool-status.bad`; course-card spacing tightened; `.materials-view` given `align-items: start` and `.teacher-tools` made sticky; store badges lifted from `grayscale(1)/opacity .55` to `grayscale(1) contrast(.9)/opacity .78`; `.course-cover h2` selector updated to `h1`; matching updates in the 1100px and 800px breakpoints.
- `app/Portal.tsx`: removed the `NotificationMenu` component, the `NotificationItem` type, its header instance and the `Bell` import; removed the four dead "Actividades" sidebar buttons that all called `setTab("home")`; the four learning-outcome equations and the three cover equations are now native MathML instead of monospace text; the three eyebrow-labelled sidecards became one `<dl>` facts panel; the redundant `<h1>Portada del curso</h1>` is suppressed on the course home tab and the cover heading promoted to `h1`; course cards gained a per-course next-evaluation line via the new `nextForCourse`/`shortDate` helpers and moved the notice count into a card head row; calendar rows gained a computed `countdown` value; `ResourcesView` rewritten from three equal cards into an asymmetric primary/secondary layout that absorbs the former standalone "Cobertura del banco" section; classroom status messages carry a `Note` tone (`info`/`ok`/`bad`) instead of a bare string, so failures no longer render identically to successes, and the element gained `role="status"`; `0 inscritos` replaced by `studentCount()`; the admin role `<select>` gained an `aria-label`.
- `mathml.d.ts`: new. Declares the MathML intrinsic elements used, because `@types/react` 19.2 does not ship them. Runtime support is already in React 19 and in all current browsers.

Why MathML rather than KaTeX: `AGENTS.md` requires conventional mathematical notation and forbids programming-style notation. The portal was rendering `ΣF = 0`, `F ≤ μₛN` and `I = Ī + Ad²` in Geist Mono. Native MathML produces correct italic variables, upright operators, real subscripts/superscripts and a true overbar with no dependency, no webfont, and no CSP change, and it is announced correctly by screen readers.

Checks passed: `pnpm test` 24/24 (production build compiles and type checks, then both suites pass). `npx tsc --noEmit` clean. `pnpm run lint` reports 8 errors and 9 warnings, byte-identical to the pre-change baseline (verified by stashing); all are pre-existing in `app/privacidad/page.tsx` and `public/biblioteca/assets/app.js`. Every portal screen was rendered against the dev server at 1440px, 1000px and 390px and inspected: access, dashboard, calendar, resources, admin, classroom home, classroom materials. The error tone was exercised by submitting the publish form and confirming the message renders on the red surface with `role="status"`.

Contrast: `--ink-3` at `#6b8ba3` measured 3.42:1 on `--paper` and 3.59:1 on `--card`, failing WCAG AA for body text; it is the site's most-used secondary colour. `#517488` measures 4.76:1 on paper, 5.00:1 on card and 4.62:1 on wash. The old placeholder `#93aec2` measured 2.31:1 on white.

Checks not run: no institutional Google sign-in, so the classroom was inspected as owner with an owner session seeded directly into the local database. The teacher and student views of `course-facts`, the progress table and the materials list were not seen with real Firebase data. Android was not built and was not modified; its study-library copy is untouched and remains on the older dark theme, as `AGENTS.md` records. Firebase rules were not touched, compiled or deployed.

Production deployed: no.

Known risks:

- `mathml.d.ts` augments the React JSX namespace. If `@types/react` later ships MathML elements, this file should be deleted rather than left to conflict.
- The classroom equations are decorative-adjacent but are now real MathML; if the Android bundled library is ever brought onto this theme, it needs the same treatment rather than a third notation style.
- `window.prompt`/`window.confirm` are still used for editing posts and renaming files. They are the largest remaining polish gap in the teacher flow and were left alone deliberately: replacing them is a dialog-system change, not a styling change, and is worth its own scoped task.

Next recommended action: sign in on a preview as a teacher and as a student to confirm the `course-facts` panel, the progress table and the materials list read correctly with real Firebase data, then decide whether to replace the `prompt`/`confirm` interactions with in-page dialogs.

---

Date: 2026-08-11
Human maintainer: project owner
AI assistant: Claude Code
Branch / commit: `claude/perf-plans`, branched from `76f20bb`.
Goal: execute the six performance plans generated by the `improve` skill in `plans/` (that directory is gitignored, so it is not part of this branch).

Files changed:

- `app/layout.tsx` (plan 001, 006): `generateMetadata()` and its `headers()` call replaced by a static `export const metadata` with `metadataBase: new URL("https://ceoubb.com")`. Reading request headers in the root layout was opting every route in the app into dynamic rendering. The hand-written `openGraph.images` and `twitter.images` entries were removed in favour of the file convention.
- `app/opengraph-image.jpg`, `app/opengraph-image.alt.txt` (plan 006): new. `public/og.png` (1 540 663 B, 1730 × 909) deleted and replaced by a 1200 × 630 JPEG of 64 555 B, re-encoded from the same artwork with `pnpm dlx sharp-cli` (not added to `package.json`). The PNG candidate came out at 857 435 B, so the plan's ≤ 300 000 B decision rule selected JPEG. Next.js now derives `og:image:type`, `og:image:width` and `og:image:height` from the file, which also fixes the previously declared 1728 × 920 against a real 1730 × 909.
- `next.config.ts` (plan 002): four `Cache-Control` entries appended after the existing security-header entry — `/sw.js` `no-cache, no-store, must-revalidate`; `/biblioteca/:path*` `max-age=300, stale-while-revalidate=86400`; `/biblioteca/assets/vendor/:path*` `max-age=31536000, immutable`; `/:path(brand|icons)/:file*` `max-age=86400, stale-while-revalidate=604800`.
- `public/sw.js` (plan 004): cache key bumped to `centro-estudio-ubb-v6`. The blocking `await cache.put` before `return response` is gone; writes now run under `event.waitUntil`. Routing split into `cacheFirst` (for `IMMUTABLE` = `/_next/static/` and `/biblioteca/assets/vendor/`, and `REVALIDATE` = the three unfingerprinted library assets) and `networkFirst` (everything else, including all HTML). The offline navigation fallback to `/` is unchanged.
- `public/biblioteca/assets/app.js` (plan 005): the `[data-complete]` handler no longer calls `render()`. A new `refreshCounts()` updates only the nav counters and course-card counts, so ticking one checkbox no longer re-parses every KaTeX expression on screen.
- `app/portal-ui.tsx`, `app/EstaticaClassroom.tsx` (plan 003): new. `app/Portal.tsx` went from 782 to 423 lines; the classroom half now loads through `next/dynamic(..., { ssr: false })` and is the only importer of `lib/firebase-classroom-client`.
- `lib/firebase-classroom-client.ts` (plan 003): `firebase/firestore` and `firebase/storage` are now behind memoised dynamic imports (`firestore()` / `cloudStorage()`); only `firebase/auth` remains a static import. `watchClassroom` still returns its unsubscribe function synchronously.
- `tests/rendered-html.test.mjs`: four tests added — public pages are not `no-store`, library cache headers and a never-stored service worker, the service worker does not block on its cache write, and no chunk referenced by `/` contains the Firestore or Cloud Storage SDK.
- `app/Portal.tsx`, `app/globals.css`, `mathml.d.ts`, `.gitignore`: carry the previous session's uncommitted design work, now committed alongside the split because plan 003 moved parts of that work into the two new files and the two changes can no longer be separated.

Measured result:

- `/` and `/privacidad` are prerendered again (`○` in the route table; both present in `.next/prerender-manifest.json`). Before: all ten routes `ƒ`.
- Chunks referenced by `/`: 1 349 048 B raw / 407 045 B gzipped before, 840 949 B / 259 289 B after — 147 756 gzipped bytes removed (−36.3 %). The Firestore/Storage SDK is no longer requested by `/` at all. The drop is 1.5 % under plan 003's stated 150 000 B threshold because removing Firestore forced Turbopack to emit `firebase/auth` (66 364 B gzipped) as its own chunk, which `/` still requests deliberately — the login button needs it. That 66 KB was never Firestore's to give back.
- Social preview image: 1 540 663 B → 64 555 B, and the declared dimensions now match the file.

Deviation from the plans: plan 002 step 2 orders the `/biblioteca/assets/vendor/:path*` rule before the broader `/biblioteca/:path*` rule while also (correctly) citing the Next.js rule that the last matching entry wins for a given header key. Those two statements contradict each other; with the plan's ordering the vendored KaTeX was served `max-age=300` and the plan's own test failed. The broad rule is therefore placed first and the vendor rule second, which is what produces the intended `immutable` on the vendored assets.

Checks passed: `pnpm test` — 28/28 (production build compiles and type checks, then both suites pass). `pnpm exec tsc --noEmit -p tsconfig.json` — clean. `pnpm run lint` — `✖ 17 problems (8 errors, 9 warnings)`, byte-identical to the documented pre-existing baseline; all findings are in `app/privacidad/page.tsx` and `public/biblioteca/assets/app.js`. Build route table and `.next/prerender-manifest.json` inspected. Generated `og:` tags read out of the prerendered HTML.

Note for the plans: `pnpm dlx tsc` resolves to an unrelated squatted `tsc@2.0.4` package that exits nonzero. Use `pnpm exec tsc` instead.

Checks not run (manual, need a real browser or real Firebase accounts):

- Plan 003 step 8, the 13-row classroom matrix. Rows 3 (lazy chunk arrives on entering the classroom), 12 (leave the classroom before the chunk resolves) and 4 (progress write through the new `await firestore()` path) are the ones this change actually puts at risk.
- Plan 004 step 4, the 8-row service-worker matrix, especially row 6: the library must still render fully offline.
- Plan 005's browser matrix for the incremental-render change.
- Plan 006 step 6: scraping a preview URL with WhatsApp, the Facebook debugger and the X card validator.

Production deployed: no. Nothing was deployed; no DNS, Firebase rule, Functions or billing change was made.

Known risks:

- `https://ceoubb.com/og.png` now 404s. Social platforms cache preview images for days to weeks, so already-shared links keep showing the old card until their cache expires.
- The service worker's caching policy and the new `Cache-Control` headers are two layers of one policy. Changing either without the other produces either a wasted header or a stale-content bug.
- The classroom is a live surface with no automated coverage. The 13-row matrix is the real gate on plan 003, not `pnpm test`.
- Preview deployments now advertise the production Open Graph image, because `metadataBase` is hardcoded to `https://ceoubb.com`. Intentional and harmless while the image is environment-independent.

Next recommended action: deploy a Vercel preview from this branch, then run the three manual matrices above (classroom as teacher and as student, service worker offline, and a social scrape of the preview URL) before merging to `main`.

---

Date: 2026-08-11
Human maintainer: project owner
AI assistant: Antigravity (Gemini 3.6 Flash)
Branch / commit: `main`
Goal: performed exhaustive functional/technical comparison of Moodle UBB, Adecca UBB, and CEOUBB, created strategic comparison document, and updated AGENTS.md to explicitly state that CEOUBB is building a Learning Management System (LMS).
Files changed: `AGENTS.md`, `PLAN.md`, `C:\Users\Pipe\.gemini\antigravity\brain\143490a5-3eda-4cd6-b081-6a10725eb9ee\ceoubb_moodle_adecca_comparison.md`
External services changed: none.
Checks passed: `pnpm test` (all 28 tests passing).
Checks not run: none.
Production deployed: no.
Known risks: none.
Next recommended action: begin Phase 1 of LMS roadmap (dynamic multi-course database schema and enrollment engine).

---

Date: 2026-08-11
Human maintainer: project owner
AI assistant: Antigravity (Gemini 3.6 Flash)
Branch / commit: `codex/update-deps`, based on `6b16275`
Goal: update all web and Firebase dependencies to their latest compatible versions across the repository, carrying over uncommitted changes to AGENTS.md and PLAN.md into a single pull request.
Files changed: `package.json`, `pnpm-lock.yaml`, `firebase/functions/pnpm-lock.yaml`, `AGENTS.md`, `PLAN.md`
External services changed: none.
Checks passed: `pnpm exec tsc --noEmit` (clean), `pnpm run check` in `firebase/functions` (clean), `pnpm run lint` (17 pre-existing findings baseline preserved), `pnpm test` (Next.js 16.3.0 Turbopack build + 28/28 integration tests passing).
Checks not run: none.
Production deployed: no.
Known risks: none.
Next recommended action: merge the opened Pull Request to `main`.

## 2026-08-11 — Multi-course engine, gradebook and live badges

Owner/agent: Claude Code. Branch: `main`, uncommitted. Production was **not** modified.

### Why

Two analysis documents compared CEOUBB against Moodle UBB and Adecca UBB and listed seven functional gaps. The owner selected three of them for this pass: the multi-course engine with hierarchical materials, the gradebook (official plus a student what-if simulator), and live badges with a dynamic calendar. "Mi Bodega" (the personal file locker) was explicitly deferred because it is the feature with the highest recurring Storage cost and the least demonstrated demand.

Two items from the proposed roadmap were deliberately **not** built: a `courses` table and an `enrollments` table in Turso, and a student enrollment engine. The Mechanical Engineering cohort takes the same six ramos, Turso only stores sessions and the user directory, and a static registry plus wildcard rules covers the same ground with no migration and no rules deploy per new course. If per-student enrollment ever becomes real (different cohorts, elective ramos), that is the point to revisit it.

### What changed

New modules:

- `lib/courses.ts` — the course registry. Ids, codes, tones, cover copy, learning outcomes and the known evaluation dates for the six ramos of 2026-2. Replaces the `courses` and `agenda` arrays that used to live inside `app/Portal.tsx`.
- `lib/grades.ts` — pure grade arithmetic on the Chilean 1,0–7,0 scale. `summarize` and `requiredGrade`; no Firebase import.
- `app/Classroom.tsx` — the generic classroom, replacing `app/EstaticaClassroom.tsx`. Takes a `Course` and works for any ramo.
- `app/portal-views.tsx` — dashboard, calendar, resources and administration, split out of `app/Portal.tsx` so that file is the shell only.
- `tests/grades.test.ts` — nine cases over `lib/grades.ts`, wired into `pnpm test`.

Changed:

- `lib/firebase-classroom-client.ts` — every function now takes `courseId` first. Adds the gradebook, official-grades and simulation reads/writes, plus two portal-wide collection-group subscriptions: `watchCourseActivity` (badges) and `watchGradebooks` (calendar).
- `firebase/firestore.rules`, `firebase/storage.rules` — `courses/estatica/...` became `courses/{courseId}/...`, guarded by `validCourse(courseId)` matching `^[a-z][a-z0-9-]{1,30}$` on every write path. Adds `meta/{documentId}` and `grades/{userId}` (teacher-write, student-read-own) and the two `{path=**}` read rules that collection-group queries require.
- `app/globals.css` — new blocks for the material folders and the grade tables. Same tokens, same radius scale, no new visual language.
- `AGENTS.md` — classroom data paths, the client seam, the grade seam, the repository map and the test seams.
- `tests/rendered-html.test.mjs` — the rule test used to assert that a `courseId` wildcard did **not** exist. It now asserts the opposite plus the `validCourse` guard count, so adding an unguarded course write path fails the build.

Feature notes:

- Materials are grouped into collapsible folders using native `<details>`. Folder names come from the course's RA codes plus "Certámenes anteriores" and "General"; teachers pick or type one through a `<datalist>`. Existing posts with no folder fall into "General".
- The gradebook is teacher-authored at `courses/{courseId}/meta/gradebook`. Students see the scheme read-only, see their official grades read-only, and can type a private what-if score into any evaluation that has no official grade yet. The summary shows the weighted average of what is already graded and, for both the 4,0 passing grade and the course's eximición grade, the score still needed across everything pending — reported as already secured, still reachable with a number, or no longer reachable.
- Course cards show unread counts derived from `localStorage` (`ceoubb:seen`) against the collection-group activity feed. No per-user unread tracking was added to Firestore; a student who clears site data simply sees everything as new once.
- The calendar aggregates the registry's known dates plus every dated item of every published gradebook. A course with a gradebook uses the gradebook; a course without one falls back to the registry.
- The fake "Aula piloto de Estática disponible" welcome post that used to be prepended client-side is gone. The posts list now has a real empty state.

### Checks

- `pnpm run lint`: 8 errors, 9 warnings — identical to the pre-change baseline, verified with `git stash`. All 8 errors are pre-existing in `app/privacidad/page.tsx` (`no-html-link-for-pages`) and `public/biblioteca/assets/app.js`. No new lint error was introduced.
- `pnpm test`: 37/37 pass, including the production build.
- `next dev` smoke test: the access screen renders at `http://localhost:3000` with no console errors.

### Not verified — manual follow-up required

Everything behind the institutional Google sign-in is unverified, because signing in requires UBB credentials. Before this is called done, run against the real project:

1. Owner account: open each of the six ramos, define a gradebook on one, enter official grades for a student, confirm the weight total and the eximición field persist.
2. Student account (`@alumnos.ubiobio.cl`): confirm the scheme is read-only, the simulation persists across devices, official grades lock their row, and the "necesitas X,X" line matches a hand calculation.
3. Confirm a student cannot write `meta/gradebook` or another student's `grades` document — the rules must reject it, not the UI.
4. Teacher account (`@ubiobio.cl`): upload a file into a folder in a non-Estática ramo, confirm it lands under the right course path and that the student sees it grouped.
5. Confirm the Android app still reads and writes Estática after the rules deploy. It pins `COURSE_ID = "estatica"`, which the wildcard rules cover, but this must be checked on a device.
6. Confirm the two collection-group queries do not prompt for a composite index in the Firebase console. Single-field indexes are automatic and collection-group scoped by default, so no `firestore.indexes.json` entry was added — if the console asks for one, add it before deploying.

### Deployment handoff

Nothing was deployed. The rules changes must land before the web deploy, otherwise any non-Estática course write is denied in production. Run from `firebase/`:

    pnpm dlx firebase-tools@latest deploy --project centro-de-estudio-ubb --only firestore
    pnpm dlx firebase-tools@latest deploy --project centro-de-estudio-ubb --only storage

No Turso migration is needed — the schema is untouched. No Firebase Functions change.

### Remaining risks

- The two recursive read rules grant any signed-in member read access to any collection named `posts` or `meta` anywhere in the database. Only `courses/*` has them today. If a `posts` or `meta` subcollection is ever added somewhere private, that rule must be narrowed first.
- `validCourse` accepts any well-formed id rather than an enumerated list, so a student could create junk progress documents under a nonexistent course id (only under their own uid). This was chosen over enumeration so that adding a ramo does not require a rules deploy. If junk appears, switch to an explicit list and keep it in sync with `lib/courses.ts`.
- The five non-Estática ramos have no learning outcomes in the registry, so their classrooms show the empty state on the portada. That is honest, not a bug, but it is worth loading the real programa for each ramo.
- Official grades are personal academic data. The privacy page at `/privacidad` was not updated for this and should be reviewed before teachers start entering real grades.

### Next recommended step

Deploy the two rules sets to `centro-de-estudio-ubb`, then run the manual matrix above with one owner, one teacher and one student account before deploying the web to Vercel.

### 2026-08-11 addendum — the static registry is scaffolding, not the architecture

Owner directive, recorded after the section above was written: courses and enrollments **must** move to the database. The target is a university-scale deployment — potentially thousands of courses and thousands of students — and a hardcoded catalogue cannot serve that. The "Why" section above argues that a static registry is sufficient; that reasoning holds only for the current single-cohort pilot and must not be read as a settled decision. Do not cite it to justify skipping the database work.

What was done in response, without building the database layer yet:

- The view components were decoupled from the registry. `CoursesDashboard`, `CalendarView` and `ResourcesView` now receive `courses: Course[]` as a prop, and `calendarEntries` takes the list as its first argument. `app/Portal.tsx` is the only module that imports `COURSES`, through a single `const courses = COURSES` line. Swapping in a database-backed enrollment query is a one-line change there plus the fetch itself.
- `AGENTS.md` now describes `lib/courses.ts` as a placeholder for a `courses` table plus an `enrollments` table (`userId`, `courseId`, `role`, `period`), and forbids importing `COURSES` from a view component.

Three things that are correct at six courses and wrong at university scale, to be fixed as part of that migration rather than after it:

1. `watchCourseActivity` sweeps the newest posts across every course in the database and filters client-side, capped at 120 documents. Past roughly a few dozen active courses, a student's own course posts stop fitting in that window and the unread badges silently show nothing. Fix: filter by the user's enrolled courses, or keep a per-user aggregate unread document.
2. `watchGradebooks` reads every published gradebook in the database with no limit, on every portal load. Six document reads today, thousands per session at scale. Fix: same filter.
3. `isMember()` in `firebase/firestore.rules` grants any signed-in UBB account read access to every course's posts and gradebook. Harmless while one cohort shares the same six ramos; a privacy problem the moment unrelated carreras or facultades share the project. Fix: gate course reads on an enrollment check in the rules. This is the item to treat as release-blocking before the platform is opened beyond the pilot cohort.

_Superseded on 2026-08-11 (second revision)._ This addendum left the catalogue location open and warned that splitting it across Turso and Firestore "is the option that will hurt". That question is now settled the other way: Turso is the system of record and Firestore holds a narrow, single-writer enrollment projection so the rules can call `exists()`. See "P1 — Academic data model (canonical spec)" above, which supersedes this addendum wherever the two disagree — including the entity list, which now covers facultades, departamentos, carreras, periodos and secciones rather than just courses and enrollments.

### Next recommended step (revised)

Unchanged for this pass: deploy the two rules sets and run the manual matrix. After that, the next substantial piece of work is the courses/enrollments data model, and item 3 above should land with it.

## 2026-08-11 — Documentation revision for university scale and official adoption

### Why

Owner direction: the objective is to present CEOUBB to Universidad del Bío-Bío as **the next official LMS**, serving thousands of students, many courses and multiple carreras, in the same role Moodle UBB and Adecca UBB occupy today. Both planning documents still described a single-cohort pilot, carried stale entries, and split the same scale work across three places. Nothing in this pass changed application code.

### What changed

`PLAN.md`:

- Header records the current baseline commit and states the adoption objective.
- Active work table: the two merged branches marked `DONE`; the data-model row rewritten around course identity and the settled storage split; twelve rows added covering the pilot authorization (`BLOCKED`, owner), institutional SSO, removal of the personal-Gmail superusers, grade audit trail, backups, CI and rules tests, staging, capacity targets, pagination and batch limits, interoperability, accessibility and the governance dossier.
- Risks: "Hard-coded single-course beta" replaced by "Static catalogue and no enrollment model", which names the real defect — `courseId` has no section and no period, so paralelos and successive years collide. Six new risk sections: no grade audit trail, no backups or proven restore, consumer identity and personal-account superusers, single environment and no CI, no capacity or cost model, governance and continuity. The stale notification-bell residual defect corrected to record its 2026-08-09 removal.
- Prioritized work split into two tracks. P0 (pilot safety) gains P0.7 capacity and cost targets, P0.8 backups and a drilled restore, P0.9 grade audit trail, P0.10 CI and rules emulator tests, P0.11 staging. New P0B track (institutional adoption dossier): identity, records integration, interoperability and Moodle migration, legal and data protection, accessibility conformance, ownership and continuity, pilot evidence.
- "P1 — Multi-course collaboration" and "P1 — Backend consolidation" merged into "P1 — Academic data model (canonical spec)", now the single description of that migration; the 2026-08-11 addendum is marked superseded where it disagrees.
- Recommended execution order rewritten as two parallel tracks.

`ceoubb_moodle_adecca_comparison.md`: retitled as an adoption dossier; the matrix split into teaching features and institutional fitness, with sixteen new rows (hierarchy, secciones, periods, SSO, SIS, actas, interoperability, migration path, role depth, audit trail, backups, staging, accessibility, data protection, tenancy, licensing, capacity and cost, support). New section 7 (adoption readiness, including a capacity-target table to fill in), section 8 (recommended path: authorized pilot first), section 9 (honest assessment). Roadmap gained a Phase 0 production baseline ahead of the feature phases and a Phase 6 for adoption.

### Decisions recorded

1. **Catalogue storage is settled**: Turso is the system of record; Firestore holds a single-writer enrollment projection so rules can call `exists()`. This reverses the earlier warning against splitting.
2. **Course identity becomes asignatura × período × sección**, and must change before a second cohort exists.
3. **The domain-to-role invariant is authentication only.** Authorization moves to per-enrollment roles. `AGENTS.md` states it as absolute; amending it is deliberate work, not drift.
4. **Do not propose adoption first.** Seek a written authorization for an institutional pilot with one departamento or carrera, keep the non-official disclaimer in the UI until it exists, and let the pilot produce the evidence.

### Checks

Documentation only. No code, rules, schema or dependency changed, so no test run applies. Nothing deployed.

### Remaining risks

Unchanged by this pass, and now written down rather than implied: no enrollment model, no audit trail, no backups, no CI, no staging, no capacity or cost figures, no institutional agreement. The capacity table in P0.7 is deliberately left as _to define_ — those numbers need the owner.

### Next recommended step

Unchanged for the code: deploy the two rules sets and run the manual matrix. In parallel, the owner should start P0B.7 item 1 (the pilot authorization) and fill in the P0.7 capacity and cost targets, because both gate work that otherwise stalls.

## Completed active-work entries (moved out of `PLAN.md` 2026-08-12)

- DONE — Claude Code, `claude/nextjs-vercel-migration`: migrate web from vinext/OpenAI Sites to Next.js/Vercel. Merged (`76f20bb`, PR #4). `package.json`, `db/`, `app/api/`, `tests/`, `AGENTS.md`, Vercel, Turso.
- DONE — Project owner / Codex, `codex/stage-vercel-domain`: move `ceoubb.com` and `www.ceoubb.com` from OpenAI Sites to Vercel, D1 data preserved in Turso. Vercel, Turso, Namecheap DNS, Firebase Auth.
- DONE — Claude Code, `claude/security-audit-fixes`: remediate the eight findings of the 2026-08-09 security audit. Merged (`15cb2a2`, PR #3). Firebase rules deploy and Android build still pending. `lib/`, `app/`, `next.config.ts`, `firebase/*.rules`, `android/ClassroomService.java`, `tests/`.
- DONE — Pipe / Antigravity, `main` (`bbc53c5`): Linear webhook handler and Discord notification protocol for AI agents. `app/api/webhooks/linear/route.ts`, `AGENTS.md`, `.agents/rules/discord_notifications.md`.
- DONE — Pipe / Antigravity, `main`: local Discord AI agent bridges for Claude Code (`claude-sonnet-5`) and Codex (`gpt-5.6-luna`); multi-turn session persistence (`--session-id` / `-r`), reply detection, formal Spanish system prompt, Windows startup VBS/PowerShell scripts, `pnpm run bot:autostart:codex`. `scripts/discord-claude-bridge.js`, `scripts/discord-codex-bridge.js`, `scripts/*.vbs`, `scripts/*.ps1`, `package.json`.
- DONE — Claude Code, `claude/discord-hardening`: verify Linear webhook signature and timestamp on `POST /api/webhooks/linear`, trim Discord agent roles to least privilege, delete the duplicate `Captain Hook` webhook in `#🎯-❙-linear`, fold `Gestion` into `Devops`, rotate the Discord webhook whose token was committed publicly. Lint and 44/44 tests pass. `LINEAR_WEBHOOK_SECRET` and `DISCORD_LINEAR_WEBHOOK_URL` must both be set in Vercel before deploy or the endpoint returns 500. The `Bot` role still holds `Administrator`; only the server owner can change it. `app/api/webhooks/linear/route.ts`, `lib/linear-signature.ts`, `tests/linear-webhook.test.ts`, `package.json`, Discord server, Vercel.
- DONE — Pipe / Antigravity (Multi-Subagent SDD Team), `SPEC-P0-REACT-DOCTOR`: Full React Doctor quality & frontend reliability remediation executing `docs/specs/p0-react-doctor-remediation.md`. Extracted `lib/portal-utils.ts` for Fast Refresh purity (`only-export-components`), pinned Chilean timezone (`America/Santiago`, `es-CL`) across all date formatters (`HYD-1`), eliminated client-owned authorization writes (`SEC-1`), migrated internal navigation to Next.js `Link` and static images to `next/image` (`RTE-1`, `RTE-2`), switched Framer Motion to `LazyMotion` / `motion/react-m` (`PERF-1`), single-pass iteration refactoring (`.flatMap()`), parallelized Cloud Function async execution (`Promise.all()`), sanitized WebView dynamic HTML sinks, and added supply-chain hardening (`pnpm-workspace.yaml`). All 44 tests pass, Next.js 16 Turbo production build succeeds, ESLint and Typecheck pass with 0 errors. `lib/portal-utils.ts`, `app/portal-ui.tsx`, `app/portal-views.tsx`, `app/Portal.tsx`, `app/Classroom.tsx`, `app/animated-menu.tsx`, `lib/firebase-classroom-client.ts`, `lib/courses.ts`, `lib/grades.ts`, `firebase/functions/index.js`, `pnpm-workspace.yaml`, `android/.../assets/classroom.js`.

## Completed active-work entries (moved out of `PLAN.md` 2026-08-14)

- DONE — Pipe / Antigravity / Claude Code, `p2-academic-time-blocking-planner`: Weekly academic planner (08:00–21:00) with per-course filter, due-date ribbon, overlap column layout, "now" time indicator, spent-hours veil, directional week navigation, quick block removal button, and personal block creation with completion toggle. Pure aggregation engine in `lib/planner.ts` with Firestore persistence in `users/{userId}/calendar_events`. Firestore security rules updated and deployed to production. Unit test suite in `tests/planner.test.ts`. Merged in PR #10 with follow-up UI/UX/motion polish. `lib/planner.ts`, `lib/firebase-classroom-client.ts`, `lib/portal-utils.ts`, `app/portal-views.tsx`, `app/Portal.tsx`, `app/Classroom.tsx`, `app/globals.css`, `firebase/firestore.rules`, `tests/planner.test.ts`.
- DONE — Pipe / Antigravity, `main`: AI Daily Standup & Task Launchpad Bot + Vercel Cron + Discord Serverless Interactions. Automated standup powered by Gemini (`STANDUP_GEMINI_API_KEY`), Vercel Cron, and Discord REST/Interactions API. Serverless HTTP Discord Interactions route with Ed25519 cryptographic SPKI verification (`DISCORD_PUBLIC_KEY`), interactive Launchpad buttons with 1-click agent prompts and terminal starters. Rules deployed to Firebase. `app/api/discord/interactions/route.ts`, `app/api/cron/standup/route.ts`, `vercel.json`, `scripts/daily-standup-bot.js`.
- DONE — Pipe / Antigravity / Claude Code, `p3-study-resources-hub`: Study Resources Hub rebuilt per spec `docs/specs/p3-study-resources-hub.md`. 4 structured blocks (Ecosistema CEOUBB, Asistentes de IA 100% gratis vs Plan gratuito*, Beneficios institucionales con verificación institucional, Portales oficiales UBB). 13 SVG/raster brand marks (`public/brand/adecca-mark.webp`, `public/brand/werken-mark.webp`), responsive mosaic grid, accessible focus-visible states, removed hardcoded 6-course dependency. `app/portal-views.tsx`, `app/globals.css`, `app/Portal.tsx`, `docs/specs/p3-study-resources-hub.md`, `public/brand/`.
- DONE — Pipe / Claude Code, `feat/portal-header-search-and-resources-hub`: Rediseño de los bloques de IA y beneficios en Recursos. Las fichas de IA pierden la descripción por herramienta y pasan a chips de marca (`.brand-chip` / `.chip-grid`); la condición de uso se explica una sola vez en el encabezado del grupo (`Gratis, sin cuotas` / `Gratis, con cuotas`), lo que retira el sistema de notas al pie con `*` y `**`. Los beneficios dejan de ser una lista continua de siete filas y se agrupan en dos mosaicos rotulados (`Gratis mientras estudias` / `Tarifa estudiante`) reutilizando `.brand-tile`, con una línea de beneficio por servicio y la verificación resumida en una sola nota de bloque; se eliminan `.perk-list`, `.perk-row` y `.perk-mark`. Verificado con `pnpm run typecheck`, `pnpm run lint` y `pnpm test` (build + 53/53). La verificación visual en navegador no se pudo ejecutar: el panel de vista previa rechazó la navegación en esa sesión. `app/portal-views.tsx`, `app/globals.css`.
- DONE — Pipe / Antigravity / Claude Code, `portal-header-redesign`: Portal Header Redesign + Global Command Palette. Migrated header from solid navy to paper canvas translucent header (`backdrop-filter: blur(16px)`), heraldic rule separator, context trail, responsive collapses, and native `<details>` account menu with outside-click & Escape dismissal. Added native `<dialog>` global command palette (`app/command-palette.tsx`, `Ctrl`/`⌘` + `K`) with keyboard navigation and focus trapping. Added sidebar polish with `inert` attribute when closed, fixed 268px sliding rail, 18px icons, and two-line clamped course names. `app/Portal.tsx`, `app/command-palette.tsx`, `app/globals.css`.

## Completed active-work entries (moved out of `PLAN.md` 2026-08-16)

- DONE — Pipe / Antigravity / Claude Code, `feat/ci-cd-automations`: **P6 — Automatizaciones de CI/CD y Calidad de Integración.** Spec `docs/specs/p6-ci-cd-automation-enhancements.md` (`VERIFICADA`):
  - `.github/labeler.yml` y `.github/workflows/labeler.yml` con `actions/labeler@v5` para etiquetado automático por rutas (`📱 mobile / android`, `🔥 firebase / backend`, `🌐 web / frontend`, `📝 documentation`, `⚙️ ci / cd`).
  - `.github/workflows/semantic-pr.yml` con `amannn/action-semantic-pull-request@v5` para control de Conventional Commits y títulos en Español.
  - `.github/workflows/android-ci.yml` para compilación nativa de Capacitor (`assembleDebug lintDebug`) con JDK 21 (Temurin), caché Gradle y alerta de Discord en `#🚨-❙-alertas`.
  - `scripts/check-bundle-size.mjs` y `.github/workflows/bundle-analysis.yml` para presupuesto de First Load JS y reporte en `GITHUB_STEP_SUMMARY`.
  - `tests/ci-workflows.test.ts` con cobertura de sintaxis de workflows, configuración de labeler, linter de títulos y presupuesto de bundle.
  - Verificación: `pnpm run test:unit` (100/100), `pnpm test` (123/123), `pnpm run typecheck`, `pnpm run lint`, `check:functions` y `check:rules` en verde.

- DONE — Pipe / Antigravity, `feat/code-structure-refactor`: **Refactorización de Arquitectura, Modularidad y Tests.** Ejecución consolidada de los planes de mejora estructural:
  - Plan 010: Modularización de `app/Classroom.tsx` en vistas dedicadas bajo `app/views/classroom/` (`ClassroomView.tsx`, `PostsSection.tsx`, `MaterialsSection.tsx`, `GradesSection.tsx`, `ProgressSection.tsx`, `PeopleSection.tsx`, `classroom-utils.ts`).
  - Plan 011: Desacoplamiento de `app/api/discord/interactions/route.ts` en módulos `lib/discord/` (`signature.ts`, `agent-prompt.ts`, `messages.ts`, `pr-reviewer.ts`, `diagnostics.ts`, `gemini-copilot.ts`) y eliminación de plantillas duplicadas.
  - Plan 012: Creación de clientes compartidos en `lib/services/` (`linear.ts`, `github.ts`, `gemini.ts`) para centralizar integraciones externas y fallbacks de IA.
  - Plan 013: Descomposición de `lib/firebase-classroom-client.ts` en dominios desacoplados (`lib/firebase/posts.ts`, `storage.ts`, `grades.ts`, `calendar.ts`, `profile.ts`, `mappers.ts`, `sdk.ts`) con re-exportación retrocompatible.
  - Plan 014: Limpieza de stubs 410 obsoletos (`app/api/auth/login`, `app/api/auth/register`) y unificación de `doctor.config.json`.
  - Plan 015: Ampliación de pruebas unitarias en `tests/` (`admin-api.test.ts`, `firebase-mappers.test.ts`, `discord-interactions.test.ts`, `services.test.ts`), elevando la suite unitaria a 95 tests (118 totales en `pnpm test`).
  - Verificación: `pnpm run lint`, `pnpm run typecheck`, `pnpm run check:functions`, `pnpm run test:unit` (95/95) y `pnpm test` (118/118) en verde.

- DONE — Pipe / Claude Code, `claude/mobile-ux-polish`: **P6 — Pase de UI/UX móvil sobre el portal.** Verificado en emulador de Android Studio (API 36, 1080×2400):
  - Áreas seguras (`--safe-top`, `--safe-bottom`, `--header-offset`) con soporte para Android 15 edge-to-edge.
  - Barra de búsqueda móvil completa (<768px) en cabecera y hoja modal con aspa de cierre.
  - Integración de `useHardwareBack` con soporte prioritario para modales y diálogos `<dialog open>`.
  - Rediseño de calendario en móvil (carril horizontal con máscara, franja horaria de 54px, diálogo `BlockDialog` desde abajo).
  - Pestaña de navegación móvil «Recursos» apuntando a la vista de estudio institucional.
  - Ficha de próxima evaluación rediseñada para teléfonos con color oscurecido contra tinta (`color-mix`).
  - Tacto y densidad con `@media (hover: none)`, objetivos de 44px, `touch-action: manipulation`, `overscroll-behavior: contain`.
  - Bloqueo de orientación vertical en `AndroidManifest.xml` e `Info.plist`.
  - Verificación: `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit` (58/58) y `pnpm test` (81/81) en verde.

## 2026-08-20: CEO-10 — alertas de gasto de Google Cloud

Date: 2026-08-20

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-10-configurar-alertas-de-gasto-en-google-cloud` / commit de esta PR

Goal: configurar y verificar alertas de gasto para el proyecto Firebase de producción.

Files changed: `docs/operations/google-cloud-budget-alerts.md`, `docs/specs/p0-pilot-safety.md`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: Cloud Billing Budget API habilitada en `centro-de-estudio-ubb`; presupuesto mensual de CLP 10.000 creado para el proyecto, con alertas de gasto real al 50%, 80% y 100% dirigidas a los roles IAM de facturación y propietarios del proyecto.

Checks passed: lectura posterior por Cloud Billing Budget API; verificación visual de alcance, monto, período y umbrales en Google Cloud Console; destinatarios confirmados contra las políticas IAM de la cuenta de facturación y del proyecto; `pnpm run format:check`; `pnpm run lint`; `pnpm run typecheck`; `pnpm test` (208/208).

Checks not run: no se forzó gasto real para disparar correos; la entrega efectiva se comprobará al cruzar el primer umbral.

Production deployed: yes; configuración de facturación de Google Cloud para `centro-de-estudio-ubb`.

Known risks: las alertas no cortan gasto y los costos pueden demorar varias horas en aparecer. La cuenta sigue en Free Trial; sin activación pagada antes del vencimiento, Google Cloud detendrá los recursos. P0.7 todavía no define capacidad ni costo por estudiante.

Next recommended action: activar la cuenta pagada antes del fin de la prueba y ejecutar P0.5 App Check antes de ampliar la beta.

## 2026-08-20 — CEO-58: motor de renderizado multimodal académico

### Contexto y responsable

- Humano: Juako.
- Agente: Codex.
- Rama: `elpapijuaco325/ceo-58-feateditor-motor-de-renderizado-multimodal-con-soporte-katex`.
- Pull request: [#55](https://github.com/CEOUBB/CEOUBB/pull/55), no borrador; Linear CEO-58 en `In Review`.
- Objetivo: entregar `<AcademicContentRenderer />` para Markdown con LaTeX y HTML enriquecido seguro, sin FOUC, con código científico copiable y callouts institucionales.

### Cambios realizados

- Pipeline SSR determinista en `lib/academic-content.ts` con Unified/Remark/Rehype, sanitización AST previa a transformaciones confiables y salida común para Markdown o HTML.
- KaTeX inline y de bloque con MathML y hoja de estilos cargada desde el layout inicial; JetBrains Mono se integra mediante `next/font`.
- Highlighting acotado sin autodetección para Python, MATLAB, C, SQL y R; lenguajes desconocidos degradan a texto escapado.
- `AcademicContentRenderer` mantiene el render inicial del servidor y delega sólo la acción de copia a un boundary cliente accesible con botón nativo y `aria-live`.
- `.academic-prose` incorpora callouts `callout-notice` y `callout-assessment`, tablas con overflow local, ecuaciones responsivas, código, foco y reglas de impresión.
- Spec OpenSpec `content/academic-rendering` y nueve pruebas focales con test-locking SHA-256.

### Verificación

- `pnpm run verify:fast`: 200/200 tras integrar `origin/main`.
- `pnpm run verify:invariants`: 31/31.
- `pnpm run lint`, `pnpm run typecheck` y `pnpm run format:check`: limpios.
- `pnpm test`: build de Next.js 16.3.0 y 225/225 pruebas.
- QA en navegador a 1280×900 y 375×812: KaTeX y CSS presentes en el HTML inicial, sin delimitadores LaTeX visibles, sin overflow global ni errores de consola; tabla, callouts, código y confirmación de copia verificados.

### Estado operativo y riesgos

- No hubo despliegue ni cambios de datos, Firebase, autenticación o políticas de acceso.
- El costo de render es proporcional al contenido y no abre consultas ni listeners; la integración del renderer en el futuro editor pertenece a CEO-59/CEO-60.
- `pnpm peers check` conserva una incompatibilidad preexistente entre ESLint 9 y `@eslint/js` 10; no afecta lint, build ni pruebas de este cambio.

### Próximo paso recomendado

Consumir `AcademicContentRenderer` desde los tres modos del editor de CEO-59 y desde las publicaciones del aula, conservando el mismo contrato de formato y sanitización.

## 2026-08-20: CEO-61 — retrocompatibilidad y paridad móvil de publicaciones

Date: 2026-08-20

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-61-testclassroom-retrocompatibilidad-de-publicaciones-seguridad` / commit de esta PR

Goal: preservar publicaciones históricas de texto plano y entregar tablas Markdown seguras con paridad de layout entre el portal web y la WebView remota de Capacitor Android.

Files changed: `lib/rich-text.ts`, `app/views/classroom/RichText.tsx`, `app/globals.css`, `tests/rich-text.test.ts`, `openspec/specs/classroom/rich-posts/spec.md`, `docs/specs/p16-classroom-retrocompatibility-mobile-parity.md`, `.agents/.test-hashes.json`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: CEO-61 consultado y actualizado en Linear; PR [#57](https://github.com/CEOUBB/CEOUBB/pull/57) creado en GitHub; sin cambios en Firebase, Turso, Vercel ni producción.

Checks passed: prueba focalizada de rich text (9/9); `pnpm run verify:fast` (201/201, hashes de 24 archivos y 9/9 specs OpenSpec); `pnpm run verify:invariants` (31/31 y reglas Firebase); `pnpm run lint`; `pnpm run typecheck`; `pnpm run format:check`; `pnpm run test:unit` (201/201); `pnpm test` (build Next.js 16.3 y 226/226); QA Chromium a 360×800 sin overflow global ni errores de consola.

Checks not run: gesto horizontal en dispositivo Android físico; la paridad móvil se verificó mediante el componente remoto compartido, contratos CSS y viewport móvil de Chromium.

Production deployed: no.

Known risks: el comportamiento táctil final depende del motor WebView presente en el dispositivo; debe confirmarse sobre Android después de disponer del preview. No hay deuda nueva de escala porque el cambio es lineal sobre el body acotado y no agrega consultas ni listeners.

Next recommended action: revisar y fusionar la PR; después desplegar el bundle y ejecutar el smoke test físico con una tabla de seis columnas, una línea de código extensa y una fórmula KaTeX ancha.

## 2026-08-21: CEO-9 — capacidad, costo y continuidad

Date: 2026-08-21

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-9-definir-cuantos-estudiantes-y-ramos-tenemos-que-aguantar-y` / commit de esta PR

Goal: convertir “escala institucional” en objetivos cuantificados y verificables de población, secciones, simultaneidad, costo por estudiante, disponibilidad y recuperación.

Files changed: `docs/operations/capacity-cost-baseline.md`, `docs/specs/p0-pilot-safety.md`, `docs/institutional/moodle-adecca-comparison.md`, `openspec/specs/operations/capacity-cost/spec.md`, cambio OpenSpec archivado `define-capacity-cost-baseline`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: CEO-9 consultado en Linear; precios verificados en fuentes oficiales UBB, Google Cloud/Firebase, Vercel y Turso. Sin cambios en Firebase, Cloud Billing, Turso, Vercel ni producción.

Checks passed: cambio OpenSpec estricto válido y archivado; `pnpm run verify:fast` (201/201, hashes 24/24 y 10/10 specs); `pnpm run verify:invariants` (31/31 y reglas Firebase); `pnpm run lint`; `pnpm run typecheck`; `pnpm run format:check`; `pnpm test` (build Next.js 16.3 y 226/226).

Checks not run: prueba real de 3.000 sesiones concurrentes y simulacro de restauración. Ambos requieren staging y permanecen como evidencia obligatoria, sin rebajar umbrales.

Production deployed: no.

Known risks: 3.000 secciones es una envolvente derivada porque no existe un extracto DARCA vigente en el repositorio; CLP 450 es un modelo de infraestructura, no costo total institucional; Cloud Storage concentra más de la mitad del caso base; SLO/RPO/RTO son objetivos hasta que staging los demuestre.

Next recommended action: provisionar staging, ejecutar la carga de 3.000 sesiones durante 30 minutos, capturar lecturas/costo y realizar el simulacro RPO 1 h / RTO 4 h.

## 2026-08-23: CEO-16 — carga masiva de matrículas desde CSV

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-16-poder-cargar-matriculas-masivamente-desde-una-planilla` / `f0a5022`

Pull request: [#68](https://github.com/CEOUBB/CEOUBB/pull/68), no borrador.

Goal: permitir que el equipo docente cargue hasta 12.000 matrículas por sección desde CSV, revise cada resultado antes de escribir y repita el mismo archivo sin crear duplicados.

Files changed: parser y plan puro en `lib/bulk-enrollment.ts`; persistencia, autorización, lotes y reclamo en `lib/services/bulk-enrollment.ts`; rutas `app/api/enrollments/import/`; reclamo desde `app/api/auth/firebase/route.ts`; importador docente y estilos en `app/views/classroom/EnrollmentImport.tsx`, `PeopleSection.tsx`, `ClassroomView.tsx` y `app/globals.css`; tabla y migración en `db/schema.ts` y `drizzle/0006_curly_kylun.sql`; pruebas en `tests/bulk-enrollment.test.ts` y `tests/academic-model.test.ts`; contrato en `docs/specs/p17-bulk-enrollment-import.md`.

External services changed: rama y PR #68 publicados en GitHub. Sin cambios en Firebase, Turso, Vercel ni producción.

Checks passed: prueba focal 11/11 sobre libSQL migrado; `pnpm run verify:fast` 239/239 con hashes 29/29 y OpenSpec 14/14; `pnpm run verify:invariants` 32/32 y reglas Firebase; `pnpm run lint`; `pnpm run typecheck`; `pnpm run format:check`; `pnpm test` con build Next.js 16.3.0 y 264/264; React Doctor changed-scope 90/100 sin hallazgos en archivos CEO-16; QA Chromium 1440×1000 y 390×844 para preview, aplicación, repetición idempotente, rechazo de Gmail, paginación, accesibilidad básica, overflow y consola; endpoint sin sesión verificado con HTTP 401 acotado.

Checks not run: carga end-to-end de 12.000 filas contra Turso y Firestore de staging; proyección con credenciales Firebase reales; smoke test en WebView Android físico. Los límites, lotes de 100/400 y DOM de 50 filas sí quedaron protegidos por contrato y pruebas deterministas.

Production deployed: no.

Known risks: el entorno destino fallará cerrado en el importador hasta aplicar `0006_curly_kylun.sql`; una caída de Firestore después del commit Turso deja una salida durable en `matriculas_pendientes` y requiere repetir la carga o iniciar sesión para reparar la proyección; el presupuesto de latencia para 12.000 filas sigue siendo deuda de validación de staging, no una consulta ni escritura sin límite.

Next recommended action: revisar y fusionar la PR, aplicar la migración 0006 en Turso antes del despliegue, ejecutar un smoke test con sección sintética y credenciales Firebase, y medir la carga máxima en staging antes de habilitarla institucionalmente.

## 2026-08-23: CEO-40 — carpeta legal de tratamiento, retención y salida

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-40-preparar-la-carpeta-legal-convenio-retencion-y-borrado-de` / `b58f57d`; PR [#69](https://github.com/CEOUBB/CEOUBB/pull/69).

Goal: preparar para revisión de Jurídica el convenio UBB-responsable / CEOUBB-encargado, los plazos y métodos de eliminación, el procedimiento de derechos sin WhatsApp, la residencia y transferencias, y la devolución o supresión si el proyecto termina.

Files changed: `docs/legal/README.md`, cinco documentos de `docs/legal/`, `README.md`, `docs/specs/p0b-adoption.md`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: rama publicada y PR #69 creado en GitHub. Se consultaron fuentes oficiales BCN/Ley Chile, Ministerio de Economía, Google/Firebase, Vercel, Turso y Sentry. Sin cambios en Firebase, Turso, Vercel, Sentry, correo ni producción.

Checks passed: enlaces internos de la carpeta; escaneo de patrones de secretos; `git diff --check`; `pnpm run format:check`; `pnpm run lint`; `pnpm test` con build Next.js 16.3, TypeScript y 252/252 pruebas.

Checks not run: revisión o aprobación jurídica; verificación en consola de región de Storage, Turso y Sentry; prueba real del buzón `contacto@ceoubb.com`; borrado integral multisistema; respaldo y simulacro de restauración. Son bloqueos externos u operativos documentados, no afirmaciones cerradas por esta PR.

Production deployed: no.

Known risks: el operador legal de CEOUBB todavía no está individualizado; el convenio y la autorización del piloto no están firmados; los plazos son una propuesta pendiente de normativa académica UBB; Vercel, Auth/FCM, Turso y Sentry implican o pueden implicar tratamiento internacional; los dos caminos actuales de eliminación son parciales; no hay respaldo ni restore probado.

Next recommended action: Jurídica y DTI completan las partes y bases legales, validan la tabla de retención y subencargados, provisionan el canal de derechos, cierran borrado/backup/residencia y recién entonces firman el convenio y autorizan datos reales.

## 2026-08-23: CEO-7 — historial inmutable de cambios de notas

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-7-guardar-historial-de-cambios-de-notas-quien-cambio-que-y` / `5c6b496` más commit de handoff

Goal: registrar quién cambió cada nota, cuándo lo hizo y cuáles fueron los valores anterior y nuevo, sin permitir que la aplicación edite, elimine u omita esa evidencia.

Files changed: `firebase/functions/grade-audit.js`, `firebase/functions/index.js`, `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `lib/firebase/grades.ts`, `lib/firebase/sdk.ts`, `tests/grade-audit.test.ts`, pruebas de reglas/render, `openspec/specs/grades/spec.md`, cambio OpenSpec archivado `2026-08-23-add-immutable-grade-audit-trail`, `docs/specs/p17-immutable-grade-audit-trail.md`, `docs/specs/p0-pilot-safety.md`, documentación Firebase y `PLAN.md`.

External services changed: rama publicada y PR [#70](https://github.com/CEOUBB/CEOUBB/pull/70) creado en GitHub. Sin cambios en Firebase, Turso, Vercel ni producción.

Checks passed: RED registrado por ausencia del módulo; suite focal 9/9; `pnpm run verify:fast` 236/236 con 29 hashes; `pnpm run verify:invariants` 31/31; `pnpm run lint`; `pnpm run format:check`; `pnpm run check:functions`; carga local de `saveAuditedStudentScores`, `saveAuditedGradebook`, `notifyStudentsOnCoursePost` y `deleteMyAccount`; `pnpm test` con build Next.js 16.3 y 261/261; OpenSpec validado y archivado.

Checks not run: Emulator Suite de reglas y matriz manual con cuentas owner/docente/estudiante; P0.10 todavía no provee ese arnés. No se verificó producción porque este PR no despliega infraestructura.

Production deployed: no.

Known risks: el despliegue debe respetar Functions -> portal -> índice -> reglas para no bloquear escrituras; no existe historial retroactivo para notas anteriores; la vista read-only del historial sigue pendiente para completar el criterio “surfaced” de P0.9.

Next recommended action: revisar y fusionar PR #70; luego desplegar en el orden documentado, ejecutar la matriz multirol y comprobar que una corrección 5,0 -> 6,0 produce una entrada inmutable visible sólo para el equipo docente, owner y el estudiante afectado.

## 2026-08-23: CEO-25 — rol de ayudante por ramo

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-25-agregar-el-rol-de-ayudante` / commit de esta PR

Goal: permitir que una cuenta estudiantil colabore como ayudante sólo en las secciones asignadas, con capacidad para publicar y subir material sin promoción global ni acceso a datos docentes sensibles.

Files changed: `lib/section-roles.ts`, `lib/services/academic-catalog.ts`, `lib/services/enrollment-projection.ts`, `lib/portal-utils.ts`, `app/api/auth/me/route.ts`, `app/api/enrollments/me/route.ts`, `app/Portal.tsx`, `app/portal-shell.tsx`, `app/views/classroom/`, `firebase/firestore.rules`, `firebase/storage.rules`, `tests/assistant-role.test.ts`, `package.json`, `.agents/.test-hashes.json`, `openspec/specs/academic/spec.md`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: ninguno; no se desplegaron reglas, no se mutaron matrículas y no se modificó producción.

Checks passed: cambio OpenSpec estricto válido; prueba focal de ayudantía 5/5; `pnpm run verify:fast` (232/232, 29 hashes y 14 specs); `pnpm run verify:invariants` (31/31 y reglas Firebase); `pnpm run lint`; `pnpm run typecheck`; `pnpm run format:check`; `pnpm test` (build Next.js 16.3 y 257/257); React Doctor `--scope changed --base origin/main --include-untracked --blocking warning` sin hallazgos.

Checks not run: Firebase Emulator Suite y smoke test con una matrícula real `assistant`; el repositorio aún no dispone del arnés de emuladores y este cambio no autoriza mutaciones en producción.

Production deployed: no.

Known risks: las nuevas capacidades no funcionarán en producción hasta desplegar ambas reglas después del merge. CEO-25 consume roles ya presentes en Turso y su proyección, pero no incluye una interfaz docente para nombrar o revocar ayudantes; ese flujo permanece en el backlog de participantes.

Next recommended action: revisar y fusionar la PR, desplegar Firestore y Storage de forma selectiva, asignar una matrícula `assistant` mediante el flujo académico autorizado y ejecutar la matriz ayudante/estudiante en dos secciones distintas.

## 2026-08-24: CEO-18 — cierre de semestre y archivo de secciones

Date: 2026-08-24

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-18-cierre-de-semestre-archivar-ramos-del-periodo-anterior` / `92379b3`; PR [#76](https://github.com/CEOUBB/CEOUBB/pull/76).

Goal: sacar los ramos de períodos cerrados del trabajo vigente sin borrar su historia, mantenerlos consultables en solo lectura y preservar una matrícula independiente cuando un estudiante repite una asignatura en otra sección.

Files changed: `lib/services/academic-period-archive.ts`, `lib/services/academic-catalog.ts`, `lib/services/enrollment-projection.ts`, `lib/courses.ts`, `lib/portal-utils.ts`, rutas `app/api/admin/periods/`, sesión y matrículas, portal, administración y aula, reglas Firestore/Storage, Functions de notas, `tests/semester-archival.test.ts`, contrato OpenSpec, especificación SDD, hashes y `PLAN.md`.

External services changed: rama publicada y PR [#76](https://github.com/CEOUBB/CEOUBB/pull/76) creado en GitHub; CEO-18 actualizado en Linear. No se archivaron períodos reales, no se desplegaron Functions ni reglas y no se modificaron Firebase, Turso o Vercel de producción.

Checks passed: prueba focal CEO-18 6/6; `pnpm run verify:fast` 254/254 con 32 hashes y 14 specs; `pnpm run lint`; `pnpm run typecheck`; `pnpm run check:functions`; React Doctor changed-scope 89/100; comprobación local de escritorio y móvil con contenido, árbol interactivo y sin overlay; `pnpm test` con build Next.js 16.3 y 279/279 pruebas.

Checks not run: Emulator Suite de reglas y matriz autenticada owner/docente/estudiante con datos reales; el repositorio todavía no dispone del arnés de emuladores y esta tarea no autoriza mutaciones de producción.

Production deployed: no.

Known risks: las reglas dependen de la nueva proyección `academicSections`/`academicPeriods`; desplegarlas antes de sincronizar los períodos abiertos bloquearía correctamente pero prematuramente toda escritura. El orden obligatorio es portal y backfill, Functions, Storage y Firestore rules, seguido por la matriz multirol. Un fallo de Turso posterior a la proyección deja Firebase en el estado seguro de solo lectura y requiere repetir la operación idempotente.

Next recommended action: revisar y fusionar la PR; desplegar el portal, sincronizar todos los períodos abiertos mediante la ruta owner-only, publicar Functions y reglas, verificar una sección vigente y otra archivada con estudiante/docente y sólo entonces archivar el primer período real.

## 2026-08-23: CEO-24 — directorio de participantes

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-24-mejorar-la-lista-de-participantes-buscador-roles-y-contacto` / `7ab8e1b` más commit de handoff; PR [#74](https://github.com/CEOUBB/CEOUBB/pull/74).

Goal: reemplazar la grilla plana por un directorio útil para secciones de 300 o más personas, con búsqueda, separación por función académica y contacto individual.

Files changed: `app/api/sections/[sectionId]/participants/route.ts`, `app/views/classroom/PeopleSection.tsx`, `app/globals.css`, `lib/participants.ts`, `lib/services/academic-catalog.ts`, `tests/participants.test.ts`, `package.json`, `.agents/.test-hashes.json`, `docs/specs/p18-participant-directory.md`, `PLAN.md`, `docs/archive/PLAN_ARCHIVE.md`.

External services changed: rama publicada y PR #74 creado en GitHub. Sin cambios en Turso, Firebase, Vercel, datos ni producción.

Checks passed: prueba focal 5/5; `pnpm run verify:fast` 253/253 con 32 hashes y 14 specs; `pnpm run verify:invariants` 31/31; `pnpm run format:check`; `pnpm run lint`; `pnpm run check:functions`; `pnpm test` con build Next.js 16.3 y 278/278. QA local con 304 matrículas: búsqueda, filtros, agrupación, contacto, paginación 24 → 48, API autenticada `200` y anónima `401`, escritorio y 390 × 844 sin overflow ni errores de consola; Axe sobre el directorio con 0 infracciones y 0 resultados incompletos.

Checks not run: matriz con matrículas institucionales reales ni WebView Android física; se usaron datos Turso locales sintéticos y Chromium responsive. React Doctor conserva una advertencia revisada por carga autenticada dentro de un efecto; el flujo usa aborto y versión de solicitud para descartar carreras.

Production deployed: no.

Known risks: la búsqueda `%término%` queda acotada a una sección, pero debe medirse con la distribución real antes de superar la envolvente institucional; la disponibilidad del grupo Ayudantes depende de matrículas `assistant` ya creadas y esta PR no asigna ni revoca roles; el correo abre el cliente local mediante `mailto:` y no garantiza entrega.

Next recommended action: revisar y fusionar PR #74; validar el preview con una matrícula real de cada rol y luego abordar la administración docente para asignar o revocar ayudantes por sección.

## 2026-08-23: CEO-26 — centro de avisos y mensajes

Date: 2026-08-23

Human maintainer: Juako

AI assistant: Codex

Branch / commit: `elpapijuaco325/ceo-26-centro-de-avisos-y-mensajes-dentro-de-la-plataforma` / `15818db` más commit de handoff; PR [#75](https://github.com/CEOUBB/CEOUBB/pull/75).

Goal: ofrecer en web y Capacitor un lugar persistente para revisar publicaciones recientes desde la última visita y mantener una conversación privada entre cada estudiante y el equipo docente de su sección.

Files changed: `lib/communications.ts`, `lib/firebase/communications.ts`, `lib/firebase-classroom-client.ts`, `app/Portal.tsx`, `app/portal-types.ts`, `app/portal-shell.tsx`, `app/views/CommunicationsCenter.tsx`, `app/globals.css`, `firebase/firestore.rules`, `tests/communications.test.ts`, candados de reglas/render, `package.json`, `.agents/.test-hashes.json`, `openspec/specs/communications/center/spec.md`, cambio OpenSpec archivado `2026-08-23-add-communications-center`, `PLAN.md` y `docs/archive/PLAN_ARCHIVE.md`.

External services changed: rama publicada y PR #75 creado en GitHub. Sin cambios en Firebase, Turso, Vercel, FCM ni producción.

Checks passed: RED por ausencia inicial de `lib/communications.ts`; prueba focal 9/9; `pnpm run verify:fast` 257/257 y test-locking 32/32; `pnpm run verify:invariants` 31/31; `pnpm run lint`; `pnpm run typecheck`; `pnpm run format:check`; `pnpm run check:functions`; `pnpm test` con build Next.js 16.3 y 282/282; React Doctor sobre líneas modificadas sin hallazgos; OpenSpec estricto y 15 specs vivas válidas; QA Chromium a 1280, 390 y 320 px sin errores de consola ni overflow, con objetivos táctiles mínimos de 44 px.

Checks not run: Firebase Emulator Suite y smoke multirol con cuentas reales de estudiante, docente/coordinación y secciones cruzadas; el repositorio aún no dispone del arnés de emuladores y esta PR no autoriza mutaciones en producción. El flujo visual se verificó con fixtures sintéticos temporales no versionados.

Production deployed: no.

Known risks: las reglas de Firestore deben desplegarse antes que el portal; un docente ve los 25 hilos más recientes por sección y la paginación histórica queda como deuda explícita fuera de CEO-26; no existe política automática de retención o eliminación de mensajes; la matriz multirol en staging sigue siendo obligatoria antes de producción.

Next recommended action: revisar y fusionar la PR; después desplegar reglas de Firestore, publicar el portal y ejecutar la matriz multirol, incluida una lectura IDOR entre estudiantes y una sección no asignada al docente.

## Completed active-work entries (moved out of `PLAN.md` 2026-08-28)

- DONE — Codex / Juako, `elpapijuaco325/ceo-74-generacion-y-certificacion-oficial-de-actas-de-notas-finales`: **CEO-74 — Generación y certificación docente de actas finales DUE 5420/2023 (2026-08-29).** PR [#96](https://github.com/CEOUBB/CEOUBB/pull/96) (commit `ebef192`). Implementa el cálculo institucional 60/40 con `round1`, condición obligatoria o voluntaria de evaluación integradora, resumen de aprobados/reprobados/pendientes, nómina activa completa y acotada desde Turso, escritura de integradoras por la mutación auditada y exportaciones locales XLSX/PDF con identidad docente, instante y huella SHA-256. El libro incluye `Acta final`, `Carga Intranet`, `Detalle evaluaciones` y `Resumen`; ambos artefactos preservan el descargo de independencia y no se presentan como sustituto jurídico del acta DARCA. Verificación: focal 22/22, `verify:fast` 440/440 y 25/25 specs, invariantes 33/33, build Next.js 16.3 + suite integral 465/465, typecheck, lint y formato limpios, QA estructural y visual de XLSX/PDF y React Doctor 98/100 sin hallazgos nuevos. Especificación: `docs/specs/p19-final-grade-records.md` (`VERIFICADA`).
- DONE — Antigravity, `feat/fix-react-doctor-findings`: **CEO-DOCTOR — Resolución Integral de Diagnósticos de React Doctor y Modularización de Componentes (2026-08-28).** PR [#93](https://github.com/CEOUBB/CEOUBB/pull/93) (commit `078ef25`). Resuelve el 100% de diagnósticos, modularizando `app/Portal.tsx` en `usePortalCore`, `portalSessionReducer` y `LoadingScreen`, dividiendo `PrivacyPage` en subcomponentes por sección, implementando `AbortController` y `URL.revokeObjectURL` para seguridad de ciclo de vida, optimizando búsquedas con `RegExp` y concurrencia por lotes. Verificación: `verify:fast` (427/427 tests pasados en <3.0s), invariantes (32/32 tests), build de producción Next.js 16.3 + suite integral (452/452 tests), `format:check` y `lint` 100% limpios, 16/16 checks de CI en verde en GitHub Actions y React Doctor 100/100 (0 errores, 0 advertencias). OpenSpec: `fix-react-doctor-findings`.
- DONE — Antigravity, `fix_ceo17_linear_issue`: **CEO-17 — Paginación de listas grandes y partición de notas (2026-08-27).** PR [#87](https://github.com/CEOUBB/CEOUBB/pull/87) (commit `1b9c065`). Paginación en cliente para cursos masivos (>300 estudiantes) en libro de notas (`TeacherGrades`), nómina docente de avance (`ProgressSection`), y filtrado insensible a acentos/mayúsculas en materiales y participantes. Verificación de invariantes de partición en lotes $\le 400$ operaciones en `saveSectionScores` y `chunkOperations`. Verificación: `verify:fast` (405/405 tests pasados en <3.0s), invariantes (32/32 tests), build de producción Next.js 16.3 + suite integral (430/430 tests), typecheck, lint, formato Prettier, OpenSpec estricto y React Doctor 0 issues en el ámbito modificado. OpenSpec: `paginate-large-course-lists`.
- DONE — Antigravity, `feat/perf-optimizations`: **CEO-PERF — Optimizaciones de rendimiento full-stack y escalabilidad del sistema (2026-08-26).** PR [#86](https://github.com/CEOUBB/CEOUBB/pull/86) (commit `f072bc3`). Implementa optimizaciones de persistencia relacional en Turso (eliminación de `upper`/`lower` en filtros indexados, multi-row batch inserts en importación de Moodle, índice compuesto en `matriculas(usuario_id, estado)` con migración `0009`, deduplicación de consultas en `/api/enrollments/me`), optimizaciones de frontend (eliminación de hashing FNV-1a y JSON.stringify recursivo en `RichText.tsx`, aislamiento de estado de edición en `PostsSection.tsx`), Next.js bundle & API (optimización de package imports para `@phosphor-icons/react` en `next.config.ts`, paralelización de llamadas GitHub en `pr-reviewer.ts`, catálogo docente condicional al cursor en `/api/teacher/courses`), y assets móviles (poda de fuentes Merriweather y desacoplamiento de KaTeX global en `layout.tsx`, alineación de privacidad en Sentry). Verificación: `verify:fast` 396/396, invariantes 32/32, build Next.js 16.3 + suite integral 421/421, `lint` y `format:check` limpios, React Doctor sin nuevos hallazgos. OpenSpec: `optimize-system-performance`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-12-crear-un-ambiente-de-pruebas-separado-de-produccion`: **CEO-12 — Ambiente staging separado de producción (2026-08-23).** PR [#78](https://github.com/CEOUBB/CEOUBB/pull/78) (commit `1835e25`). Firebase `centro-de-estudio-ubb-staging` en `southamerica-west1`, Turso `ceoubb-staging`, resolución estricta por entorno (`staging` vs `production`), sembrado sintético idempotente con 5 facultades, 5 programas, 5 secciones, 20 usuarios y 32 notas. Verificación: `verify:fast` 255/255, invariantes 31/31, build + suite integral 280/280, smoke test y OpenSpec estricto archivado. Capacidad viva: [`operations/staging`](../../openspec/specs/operations/staging/spec.md); cambio archivado: [`2026-08-23-create-staging-environment`](../../openspec/changes/archive/2026-08-23-create-staging-environment/proposal.md).
- DONE — Codex / Juako, `elpapijuaco325/ceo-39-poder-importar-cursos-que-ya-existen-en-moodle-ubb`: **CEO-39 — Importación de cursos y respaldos Moodle UBB (2026-08-23).** PR [#66](https://github.com/CEOUBB/CEOUBB/pull/66) (commit `635d035`). Implementa análisis local acotado de `.mbz` TGZ/ZIP y nóminas CSV; previsualización; conversión segura de secciones, `page`, `label`, `url`, `assign`, `book`, `resource`, `folder` y paquetes SCORM descargables; restauración idempotente por IDs deterministas; cargas Storage con verificación SHA-1; API autorizada por matrícula docente; nómina estudiantil existente o pendiente por 90 días; bitácora Turso y reporte JSON con omisiones explícitas. Migración `drizzle/0007_purple_tyger.sql`. Verificación: focal 10/10; `verify:fast` 237/237; invariantes 31/31; build y suite integral 262/262; typecheck, lint, formato, Functions y OpenSpec estricto limpios. Capacidad viva: [`integrations/moodle-course-import`](../../openspec/specs/integrations/moodle-course-import/spec.md); cambio archivado: [`2026-08-23-import-moodle-course-backups`](../../openspec/changes/archive/2026-08-23-import-moodle-course-backups/proposal.md).
- DONE — Codex / Juako, `elpapijuaco325/ceo-18-cierre-de-semestre-archivar-ramos-del-periodo-anterior`: **CEO-18 — Cierre de semestre y archivo de secciones (2026-08-24).** PR [#76](https://github.com/CEOUBB/CEOUBB/pull/76) (commit `46e687a`). El owner puede archivar un período sin borrar secciones, matrículas ni aula; la proyección estrecha sección-período bloquea mutaciones en Firestore, Storage y Functions, mientras Web/Capacitor separa el historial paginado y muestra el aula en solo lectura. Repetir asignatura conserva dos identidades de sección y matrícula. Verificación: prueba focal 6/6, `verify:fast` 254/254, 14 specs, lint/Functions limpios, React Doctor 89/100, navegador escritorio/móvil sin overlay y `pnpm test` con build Next.js 16.3 y 279/279. Spec: `docs/specs/p18-semester-archival.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-21-que-el-profe-pueda-dejar-un-comentario-en-cada-nota`: **CEO-21 — Retroalimentación privada por nota (2026-08-23).** PR [#73](https://github.com/CEOUBB/CEOUBB/pull/73) (commit `5da4f6e`). Cada nota oficial admite un comentario privado de hasta 2.000 caracteres; una Callable dedicada valida docente y matrícula, exige la nota previa y escribe comentario más auditoría en una transacción. Vaciar la nota también retira y audita su comentario. El estudiante lo lee sólo desde su documento en tabla web y hoja móvil; la matriz docente monta un único editor accesible, sin nuevas consultas, listeners, índices ni dependencias. Verificación: contrato 7/7, `verify:fast` 255/255, invariantes 31/31, build y suite integral 280/280, lint/typecheck/formato/Functions limpios, React Doctor changed-scope sin hallazgos y OpenSpec estricto archivado. Spec viva: [`grades`](../../openspec/specs/grades/spec.md); cambio archivado: [`2026-08-23-add-private-grade-feedback`](../../openspec/changes/archive/2026-08-23-add-private-grade-feedback/proposal.md).
- DONE — Codex / Juako, `elpapijuaco325/ceo-24-mejorar-la-lista-de-participantes-buscador-roles-y-contacto`: **CEO-24 — Directorio de participantes (2026-08-23).** PR [#74](https://github.com/CEOUBB/CEOUBB/pull/74) (commit `58be04b`). Padrón Turso autorizado por matrícula, búsqueda y filtros servidor, cursor estable, separación equipo docente/ayudantes/estudiantes, contacto individual y estados accesibles en Web/Capacitor. QA con 304 matrículas: búsqueda, filtros, grupos, correo, carga 24 → 48, móvil 390 × 844 sin overflow y Axe 0/0. Verificación: `verify:fast` 253/253, invariantes 31/31, formato/lint/Functions limpios y `pnpm test` con build Next.js 16.3 + 278/278. Spec: `docs/specs/p18-participant-directory.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-26-centro-de-avisos-y-mensajes-dentro-de-la-plataforma`: **CEO-26 — Centro de avisos y mensajes dentro de la plataforma (2026-08-23).** PR [#75](https://github.com/CEOUBB/CEOUBB/pull/75) (commit `a8a7b44`). Avisos recientes de publicaciones matriculadas, contador y cursores leídos persistentes; un hilo privado por estudiante/sección con respuestas de docentes/coordinación, mensajes inmutables y autor/reloj verificados. Límites: 40 secciones, 25 hilos por sección, 100 mensajes, 200 cursores y 120 resultados combinados. Verificación: focal 9/9, `verify:fast` 257/257, invariantes 31/31, build Next.js 16.3 y suite integral 282/282, lint/formato/Functions limpios, React Doctor sin hallazgos y navegador 1280/390/320 px sin errores ni overflow. Spec viva: [`communications/center`](../../openspec/specs/communications/center/spec.md); cambio archivado: [`2026-08-23-add-communications-center`](../../openspec/changes/archive/2026-08-23-add-communications-center/proposal.md).
- DONE — Codex / Juako, `elpapijuaco325/ceo-47-activar-app-check-para-que-solo-nuestras-apps-usen-el`: **CEO-47 — App Check para Web y Android (2026-08-23).** PR [#77](https://github.com/CEOUBB/CEOUBB/pull/77) (commit `80926e9`). reCAPTCHA Enterprise protege el portal y la WebView remota; Play Integrity se instala antes de Firebase Auth nativo. Las APIs y ambos proveedores quedaron registrados con TTL de una hora; Firestore, Storage y Authentication siguen `UNENFORCED`, y las callable Functions declaran observación explícita. El runbook exige 24 horas, ≥99 % de tokens válidos y enforcement escalonado con reversa. Verificación: focal 6/6, `verify:fast` 254/254, invariantes 31/31, build Next.js + suite integral 279/279, Android `assembleDebug` 197/197, lint/formato/Functions limpios. Spec: `docs/specs/p18-firebase-app-check-rollout.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-42-auditar-la-accesibilidad-del-portal-y-la-biblioteca`: **CEO-42 — Auditoría y declaración WCAG 2.2 AA (2026-08-23).** PR [#65](https://github.com/CEOUBB/CEOUBB/pull/65) (commit `7871020`). Portal, vista docente, biblioteca y documentos públicos incorporan bypass, foco contextual, nombres/roles/estados dinámicos, formularios asociados, objetivos de 24 px, contraste de texto y controles, movimiento reducido y reflujo sin desplazamiento horizontal a 320 px. `/accesibilidad` publica alcance, fecha, tecnologías, método, compatibilidad, contacto, exclusiones y el descargo independiente; sitemap y entradas principales la enlazan. La biblioteca versiona CSS/JS y eleva el service worker a `v8` para invalidar la caché anterior. Auditoría de navegador: seis superficies a 320/640 CSS px, árbol accesible y consola limpia. Verificación: accesibilidad 7/7, `verify:fast` 234/234, invariantes 31/31, formato/lint/Functions limpios y `pnpm test` 259/259. Spec: `docs/specs/p17-wcag-22-aa-conformance.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-25-agregar-el-rol-de-ayudante`: **CEO-25 — Rol de ayudante por ramo (2026-08-23).** PR [#67](https://github.com/CEOUBB/CEOUBB/pull/67) (commit `99ff3bc`). La sesión transporta matrículas acotadas `{ sectionId, role }`; el portal resuelve el rol de la sección abierta y muestra «Ayudante» sin alterar la identidad global de estudiante. `assistant` puede publicar y administrar únicamente contenido propio; notas, progreso agregado y live class permanecen bajo autorización docente. Firestore y Storage aplican la misma separación sin agregar sentencias `allow`, consultas ni listeners. Verificación: prueba focal 5/5, `verify:fast` 232/232, invariantes 31/31, lint/typecheck/formato limpios, build Next.js 16.3 + suite integral 257/257 y React Doctor changed-scope sin hallazgos. Spec viva: `openspec/specs/academic/spec.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-7-guardar-historial-de-cambios-de-notas-quien-cambio-que-y`: **CEO-7 — Historial inmutable de cambios de notas (2026-08-23).** PR [#70](https://github.com/CEOUBB/CEOUBB/pull/70) (commit `9fd8365`). Notas y ponderaciones se escriben por Functions autenticadas; estado y evidencia con autor, reloj de servidor y valores anterior/nuevo comparten transacción. Las reglas bloquean todo bypass cliente y la lectura estudiantil queda aislada por UID. Lotes: 100 estudiantes por invocación, diez transacciones concurrentes. Verificación: `verify:fast` 236/236, invariantes 31/31, build y suite integral 261/261, lint/formato/Functions limpios.
- DONE — Codex / Juako, `elpapijuaco325/ceo-40-preparar-la-carpeta-legal-convenio-retencion-y-borrado-de`: **CEO-40 — Carpeta legal: convenio, retención y borrado de datos (2026-08-23).** PR [#69](https://github.com/CEOUBB/CEOUBB/pull/69) (commit `46fde50`). `docs/legal/` separa el rol contractual futuro (UBB responsable, operador legal de CEOUBB encargado) de la condición independiente actual; propone tabla de retención y supresión verificable, canal de derechos sin WhatsApp, registro honesto de residencia/subencargados y plan de salida.
- DONE — Codex / Juako, `elpapijuaco325/ceo-27-panel-del-docente-para-administrar-su-ramo`: **CEO-27 — Panel docente para administrar su ramo (2026-08-23).** PR [#64](https://github.com/CEOUBB/CEOUBB/pull/64) (commit `56ffb67`). El docente y el owner disponen de `Administrar ramos` para crear una sección con catálogo académico, editar su ficha, configurar evaluaciones que suman exactamente 100% y designar o retirar ayudantes institucionales sin perder su matrícula previa. Turso crea sección, perfil y matrícula mediante batch atómico; una falla de proyección Firestore compensa el cambio. El portal dejó el catálogo estático y carga sólo matrículas activas; todas las listas se acotan a 100 y la evaluación seleccionada abre un único listener documental. Verificación: focal CEO-27 9/9, `verify:fast` 236/236, invariantes 31/31, build + suite integral 261/261, lint/formato/Functions limpios, React Doctor sin hallazgos. Especificación verificada: `docs/specs/p17-teacher-course-management.md`; OpenSpec archivado como `2026-08-23-add-teacher-course-management`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-16-poder-cargar-matriculas-masivamente-desde-una-planilla`: **CEO-16 — Carga masiva de matrículas desde CSV (2026-08-23).** PR [#68](https://github.com/CEOUBB/CEOUBB/pull/68) (commit `1e9df38`). Implementación y spec `VERIFICADA`: previsualización sin mutaciones, autorización por sección, batches atómicos e idempotentes en Turso, pendientes por correo para cuentas sin primer ingreso, proyección Firestore por lotes e interfaz docente paginada. Verificación: focal 11/11 con batch de más de 100 filas, fast 239/239, invariantes 32/32, build y suite completa 264/264, React Doctor changed-scope 90/100 sin hallazgos propios y QA web/móvil sin overflow ni errores. Spec: `docs/specs/p17-bulk-enrollment-import.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-59-feateditor-modo-multimodal-en-tres-pestanas`: **CEO-59 — Editor académico en tres pestañas (2026-08-20).** PR [#59](https://github.com/CEOUBB/CEOUBB/pull/59) (commit `8b90aa5`). `MultimodalEditor` integra modos Visual, Markdown + LaTeX y HTML libre sobre el contrato controlado `body: string`; el conversor conserva como HTML recuperable aquello que Markdown no representa y la proyección visual descarta nodos ejecutables sin `dangerouslySetInnerHTML`. La barra ofrece negrita, cursiva, subrayado, alineaciones, tabla, fórmula, código, callout y enlace; incluye atajos `Ctrl/Cmd+B/I/K`, pestañas automáticas, foco itinerante, anuncios accesibles y controles táctiles de 44 px. Archivos principales: `app/views/classroom/MultimodalEditor.tsx`, `lib/multimodal-editor.ts`, `app/globals.css` y `tests/multimodal-editor.test.ts`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-57-feateditor-blindaje-de-diseno-institucional-y-sanitizacion`: **CEO-57 — Blindaje institucional y sanitización de contenido académico (2026-08-20).** PR [#56](https://github.com/CEOUBB/CEOUBB/pull/56) (commit `6044074`). `sanitizeAcademicHtml` usa `isomorphic-dompurify@3.0.0` con allowlist por elemento, elimina scripts/eventos/estilos Word-Moodle/custom elements, falla cerrado ante protocolos y credenciales, limita imágenes a HTTPS/internas y refuerza enlaces externos con `noopener noreferrer`. `AcademicProse` es el único sink React; `.academic-prose` consume Manrope/Merriweather, tokens CEOUBB, código desplazable e imágenes acotadas. Las tablas se envuelven de forma idempotente en una región enfocable con scroll horizontal. Spec: `docs/specs/p15-academic-prose-sanitization.md`; capacidad viva: `openspec/specs/editor/academic-content/spec.md`; cambio archivado: `2026-08-20-add-academic-prose-sanitization`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-60-feataula-asistente-de-publicacion-y-split-button-para-profesores`: **CEO-60 — Asistente de publicación y split-button (2026-08-20).** PR [#58](https://github.com/CEOUBB/CEOUBB/pull/58) (commit `c1a09a6`). Implementa acceso principal síncrono desde `ceoubb_default_editor`, wizard accesible de tipo/modo/destino, menú de cambio inmediato, preferencia local tolerante a fallos y publicación silenciosa retrocompatible. `notifyStudents: false` corta FCM; el campo ausente conserva la conducta histórica. No añade consultas, listeners, dependencias ni escrituras por estudiante. Specs: `docs/specs/p15-publication-wizard.md`, capacidad `openspec/specs/classroom/publication-wizard/` y archivo `openspec/changes/archive/2026-08-20-add-publication-wizard/`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-61-testclassroom-retrocompatibilidad-de-publicaciones-seguridad`: **CEO-61 — Retrocompatibilidad, seguridad y paridad móvil de publicaciones (2026-08-20).** PR [#57](https://github.com/CEOUBB/CEOUBB/pull/57) (commit `959b7bc`). Avisos históricos conservan CRLF y texto dentro de `.academic-prose`; tablas Markdown de seis columnas se construyen con nodos React semánticos seguros; tabla, código y KaTeX confinan overflow horizontal táctil sin ampliar el feed en Web/Capacitor. Sin dependencias, consultas, migraciones ni renderer Android paralelo. Spec: `docs/specs/p16-classroom-retrocompatibility-mobile-parity.md`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-55-editor-rico-para-publicaciones-markdown-bloques-de-codigo-y`: **CEO-55 — Publicaciones técnicas con Markdown, bloques de código y fórmulas (2026-08-20).** PR [#52](https://github.com/CEOUBB/CEOUBB/pull/52) (commit `31c07f2`). Conserva `body: string`, reutiliza KaTeX vendorizado, no añade dependencias ni implementación Android paralela, limita nuevas escrituras a 40.000 caracteres y no agrega consultas. `RichText` construye nodos React escapados sin `dangerouslySetInnerHTML`; KaTeX opera con `trust: false`, límites de expansión/tamaño y fallback al TeX fuente. Creación y edición comparten `RichPostEditor` con vista previa diferida; texto plano histórico sigue visible sin migración. Verificación: `verify:fast` 189/189, `verify:invariants` 31/31, ESLint y Prettier limpios, OpenSpec válido, test-locking 23 archivos y `pnpm test` 214/214 tras build Next.js 16. Espec viva: `classroom/rich-posts`; cambio archivado: `2026-08-20-add-rich-classroom-posts`.
- DONE — Codex / Juako, `elpapijuaco325/ceo-56-banner-de-clase-en-vivo-zoom-teams-en-la-portada-del-ramo`: **CEO-56 — Banner de clase en vivo Zoom/Teams (2026-08-20).** PR [#53](https://github.com/CEOUBB/CEOUBB/pull/53) (commit `5621744`). Contrato HTTPS limitado a Zoom/Teams, documento fijo `meta/live-class`, listener O(1) por aula abierta, edición del equipo docente actual, eliminación en tiempo real y banner responsive antes de avisos sin reservar espacio al estudiante. Las reglas preservan matrícula, `teachesSection` y las 21 sentencias `allow`; ayudantías quedan fuera hasta que exista el rol de sección `assistant`. Verificación: `verify:fast` 191/191, invariantes 31/31, lint/typecheck/Functions limpios, build + suite total 216/216, React Doctor changed-scope sin hallazgos y navegador 1280/390 px sin overflow ni errores. Specs: `docs/specs/p8-live-class-banner.md` y capacidad OpenSpec `classroom/live-class`.
- DONE — Claude Code, `claude/ceo-11-issue-98568f`: **P14 — Privacidad y términos para datos académicos reales (CEO-11, 2026-08-20).** PR [#49](https://github.com/CEOUBB/CEOUBB/pull/49) (commit `260c258`). Cambio OpenSpec `expand-privacy-for-academic-data`, capacidad `legal/privacy-and-terms`: inventario de datos académicos en `app/privacidad/page.tsx`, divulgación de destinatarios para rol owner, marco legal bajo Ley 21.719, retención de IP de auditoría por 12 meses (`AUDIT_IP_RETENTION_MONTHS = 12`) y purga en `app/api/cron/audit-retention/route.ts`, derechos del titular con canal `contacto@ceoubb.com`, términos de uso en `app/terminos/page.tsx`, fijación de telemetría Sentry (`maskAllText`, `maskAllInputs`, `blockAllMedia`). Verificación: `verify:fast` (169/169), `verify:invariants` (31/31), `lint` (0/0), `pnpm test` (194/194).
- DONE — Antigravity, `fix/deep-security-and-isolation-remediation`: **P13 — Remediación de Seguridad en Profundidad, Aislamiento de Datos y Blindaje de Invariantes (2026-08-19).** PR [#42](https://github.com/CEOUBB/CEOUBB/pull/42) (commit `56e4575`). Spec `docs/specs/p13-deep-application-security-and-isolation-remediation.md` (`VERIFICADA`): normalización de UID en proyección de matrículas, protección IDOR en entregas de evaluaciones, blindaje contra inyección de comandos en Discord bridge, sincronización dual-store de roles en el servidor (`PATCH /api/admin/users`), aislamiento de diagnóstico Sentry (`/api/sentry-test`), saneamiento de protocolos de enlaces (`http://`, `https://`), protección de cuenta propietaria en `DELETE /api/auth/me`, higiene en webhooks y firmas criptográficas (`lib/linear-signature.ts`). Verificación: `verify:fast` (157/157), `verify:invariants` (31/31), `lint` limpio, `pnpm test` (182/182).
- DONE — Claude Code, `feat/ceo-deliberate-ui-ux-remediation`: **P11 — Remediación UI/UX Deliberate, SSOT Tipográfica Manrope/Merriweather y Rendimiento de Movimiento (2026-08-19).** PR [#40](https://github.com/CEOUBB/CEOUBB/pull/40) (commit `d90fec9`). Spec `docs/specs/p11-ui-ux-deliberate-remediation.md` (`VERIFICADA`): SSOT tipográfica Merriweather/Manrope en `DESIGN.md`, `AGENTS.md`, etc.; limpieza de kickers/eyebrows; numerales tabulares `.num`; accesibilidad `:focus-visible` y `:active` inmediato; rendimiento de movimiento con transforms GPU (`translateY`, `scaleX`) y `useReducedMotion()`; calibración de tokens y colores institucionales. Verificación: `verify:fast` (146/146), `verify:invariants` (31/31), `typecheck`, `lint` y `deliberate check` limpios.
- DONE — Pipe / Antigravity / Claude Code, `feat/nucleo-academico-institucional`: **P10 — Núcleo académico institucional, aislamiento por matrícula y tiempo real acotado (2026-08-17).** PR [#35](https://github.com/CEOUBB/CEOUBB/pull/35) (commit `4c45789`). Spec `docs/specs/p10-institutional-lms-evolution.md`: modelo de datos relacional en Turso (`db/schema.ts`, migración `0004_dear_lorna_dane.sql`), eliminación de `DEVELOPER_EMAILS` personales en favor de `users.role = 'owner'`, proyección de matrículas a `enrollments/{uid}/sections/{seccionId}`, consultas acotadas O(1) por sección en `watchCourseActivity` y `watchGradebooks`, partición de matriz de notas en lotes de 400 (`saveSectionScores`), entregas de evaluaciones con comprobante en `courses/{seccionId}/submissions/{evalId}/{uid}/`. Verificación: `typecheck`, `lint`, `verify:fast` (146/146), `verify:invariants` y `pnpm test`.
- DONE — Antigravity, `feat/react-doctor-100-health-score`: **React Doctor 100 Health Score & Frontend Reliability Remediations (2026-08-17).** PR [#31](https://github.com/CEOUBB/CEOUBB/pull/31) (commit `ac00856`). 100/100 en React Doctor con 0 advertencias y 0 errores: modularización de `app/Portal.tsx` (`portal-screens.tsx`, `portal-shell.tsx`, `portal-sheets.tsx`, `portal-types.ts`), `CalendarView.tsx` (`CalendarHeader.tsx`), migración de layout animations a GPU transforms, unificación de estado atómico con `useReducer`, limpieza de código muerto y exports no utilizados, eliminación de mutaciones de autorización desde cliente, e integración de listeners Capacitor en `useHardwareBack`.
- DONE — Antigravity, `feat/governance-sdd-evolution`: **P9: Evolución del Arnés de Desarrollo, Gobernanza de Contexto y SDD Enterprise (2026-08-17).** PR [#29](https://github.com/CEOUBB/CEOUBB/pull/29) (commit `be70ac7`). Spec `docs/specs/p9-enterprise-harness-evolution.md`: test-locking determinista SHA-256 (`scripts/verify-test-hashes.mjs`), puertas de verificación rápida `verify:fast` (<3s) e invariantes, reglas modulares `.agents/rules/*.mdc`, ADRs formales 0001-0004 en `docs/architecture/adr/`, SDD v4.0.0.
- DONE — Antigravity, `feat/governance-sdd-evolution`: **Dual-store user role mutation sync (2026-08-17).** PR [#29](https://github.com/CEOUBB/CEOUBB/pull/29) (commit `be70ac7`). Resuelve desincronización de roles docentes entre Turso (`users.role`) y Firestore (`users/{uid}.role`) vía `updateRemoteUserRole` y `AdminView.tsx`.
- DONE — Antigravity, `feat/perf-and-scalability-remediations`: **P8: Optimizaciones de Rendimiento, Escalabilidad y Desacoplamiento de Carga (2026-08-16).** PR [#26](https://github.com/CEOUBB/CEOUBB/pull/26) (commit `c836e36`). Spec `docs/specs/p8-performance-and-scalability-remediations.md`: índices en FK `sessions.user_id`, función `pruneExpiredSessions`, paginación y búsqueda en `GET /api/admin/users` y `AdminView`, code-splitting dinámico en `app/Portal.tsx`, mapa O(1) en `CoursesDashboard`, memoización de filas de notas en `GradesSection` y lotes `WriteBatch` en Cloud Functions.
- DONE — Antigravity, `feat/ci-cd-automations`: **Automatización de Releases y Distribución de APK (2026-08-16).** PR [#21](https://github.com/CEOUBB/CEOUBB/pull/21) (commit `d8e2563`).
- DONE — Codex / Joaquín, `codex/teacher-assignment-preview`: **P7 — Espacio docente CEOUBB: preview navegable (2026-08-15).** PR [#15](https://github.com/CEOUBB/CEOUBB/pull/15) (commit `8129596`). Implementó inicio docente, actividades, autoría progresiva, cola paginada, mesa de corrección, libro de calificaciones y `Vista estudiante` read-only con fixtures en memoria en `/preview/docente`, montado sobre el shell real del portal. Spec: [`docs/specs/p7-teacher-workspace-preview.md`](../../docs/specs/p7-teacher-workspace-preview.md).
- DONE — Claude Code, `claude/capacitor-migration`: **P5 — Migración de Arquitectura Móvil a Capacitor (2026-08-15).** PR [#13](https://github.com/CEOUBB/CEOUBB/pull/13) (commit `57482ef`). Reemplazó el WebView nativo por Capacitor 7 runtime remote-first, puente `lib/mobile-bridge.ts`, soporte Google Sign-In nativo + `signInWithCredential`, navegación móvil `app/mobile-shell.tsx` con hojas `vaul`, push notifications FCM en `lib/push-notifications.ts`, y visor de archivos nativo en `lib/native-files.ts`. Spec: [`docs/specs/p5-capacitor-mobile-migration.md`](../../docs/specs/p5-capacitor-mobile-migration.md).
- DONE — Pipe / Antigravity / Claude Code, `feat/nucleo-academico-institucional`: **P1 / P10 — Modelo Académico Relacional, Aislamiento por Matrícula y Retiro de Cuentas Personales (2026-08-17).** PR [#35](https://github.com/CEOUBB/CEOUBB/pull/35) (commit `4c45789`). Identidad canónica de sección (_asignatura $\times$ período $\times$ sección_), aislamiento por regla `isEnrolled()` en Firestore, eliminación de barridos `collectionGroup`, entregas de evaluaciones con comprobante, y eliminación de cuentas personales superuser en favor de `users.role = 'owner'`. Specs: [`docs/specs/p1-academic-model.md`](../../docs/specs/p1-academic-model.md) y [`docs/specs/p10-institutional-lms-evolution.md`](../../docs/specs/p10-institutional-lms-evolution.md).

## 2026-08-26: CEO-63, CEO-64 — /contacto y /faq con formulario de soporte institucional

```text
Date: 2026-08-26
Human maintainer: Felipe Arce
AI assistant: Claude (Opus 5)
Branch / commit: felipearce2004/ceo-63-64-contacto-y-faq / PR #81 (commit 7bbf64a)
Goal: Publicar /contacto y /faq, con formulario de soporte que entrega al buzón institucional.
Files changed: app/contacto/*, app/faq/*, app/api/soporte/route.ts, lib/support-request.ts,
  lib/services/support-{mail,requests}.ts, db/schema.ts, drizzle/0008_solicitudes_soporte.sql,
  app/globals.css, app/sitemap.xml/route.ts, app/Portal.tsx, app/portal-shell.tsx, app/site-footer.tsx,
  app/{privacidad,accesibilidad,terminos}/page.tsx, public/biblioteca/index.html, app/api/admin/users/route.ts, package.json,
  tests/support-{request,mail,api,pages}.test.ts
External services changed: Brevo autenticado sobre subdominio notificaciones.ceoubb.com con DKIM/SPF.
Checks passed: typecheck, lint, verify:fast, verify:invariants, pnpm test (405/405, build incluido),
  detector de impeccable sin hallazgos en código nuevo, verificación en navegador a 320px y 1280px.
Checks not run: auditoría manual con lector de pantalla.
Production deployed: no
Known risks: retención de solicitudes 12 meses; migración 0008 manual por metadatos drizzle desalineados.
Next recommended action: configurar variables de entorno de Brevo en Vercel y aplicar migración en producción.
```

### Decisiones clave

- **Zod entra como dependencia autorizada:** Se levantó la restricción de `AGENTS.md` §5.5 para Zod y se migró la validación de parámetros de consulta de `app/api/admin/users/route.ts`.
- **Sonner descartado para soporte:** Se utiliza región `aria-live` persistente y panel de confirmación en reemplazo del formulario.
- **Brevo como proveedor de correo:** Nivel recurrente permanente de 300 correos/día sin tarjeta.
- **Subdominio de envío:** `notificaciones.ceoubb.com` para no colisionar con los registros de Zoho Mail en el dominio raíz.
- **Retención:** 12 meses con hash con pimienta para la dirección del remitente.
- **Sin rayas largas en el texto publicado:** Regla aplicada en todas las páginas públicas.

## 2026-08-26: CEO-66, CEO-65 — panel de notificaciones en cabecera y configuración de perfil/preferencias

```text
Date: 2026-08-26
Human maintainer: Felipe Arce
AI assistant: Claude (Opus 5)
Branch / commit: felipearce2004/ceo-66-65-notificaciones-y-configuracion / PR #88 (commit ca3da5c)
Goal: Panel de notificaciones en campana del header y pantalla de Configuración en el portal con foto, preferencias de push, reducción de movimiento y gestión de sesiones.
Files changed: app/views/SettingsView.tsx, app/notifications-panel.tsx, lib/communications.ts,
  lib/services/user-preferences.ts, db/schema.ts, drizzle/0010_users_photo_url.sql,
  firebase/firestore.rules, firebase/storage.rules, firebase/functions/index.js,
  tests/user-settings.test.ts, tests/notifications.test.ts
External services changed: ninguno directo; requiere publicar reglas y nuevo índice compuesto de Firestore.
Checks passed: typecheck, lint, verify:fast, verify:invariants, pnpm test (421/421).
Checks not run: prueba física de push en Android con tokens FCM reales.
Production deployed: no
Known risks: publicar índice en Firestore antes de desplegar funciones para evitar FAILED_PRECONDITION.
```

### Decisiones clave

- **Panel sin colección propia adicional:** `deriveNotifications` reordena actividad e hilos ya suscritos.
- **Configuración como Screen del portal:** Mantiene el montaje de sesión y accesibilidad sobre `#contenido-principal`.
- **Precedencia de foto de perfil:** Propia -> Google -> Iniciales.
- **Preferencias en Firestore de solo lectura para cliente:** Escrituras vía `PUT /api/profile/preferences` con Zod.
- **Revocación de sesiones con ID derivado:** `sessionPublicId` vía segundo SHA-256 para no exponer hash de token.
- **Push dirigido por token:** `notifyStudentsOnCoursePost` resuelve matrículas de sección por grupo de colección y envía por lotes con `sendEachForMulticast`.
