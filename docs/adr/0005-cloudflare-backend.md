# ADR 0005: Callables, Files and Scheduled Content on Cloudflare Workers

- **Status:** Accepted
- **Date:** 2026-12-24
- **Deciders:** CEOUBB owner

## Context

Cloud Functions and Cloud Storage require the Firebase Blaze plan. The projects have no active billing and the owner decided not to pay while the platform is in testing. Firestore, Authentication and Cloud Messaging stay on the free Spark plan, so quizzes, audited grades, team submissions, file uploads, scheduled content and push notifications had no working backend.

## Decision

The existing Cloudflare Worker serves that backend. `cloudflare-worker.js` sends `/api/functions/*` and `/api/files/*` to `cloudflare/backend.ts` before Next.js.

- **REQ-CF-01, one source of business logic.** `firebase/functions/` keeps the code. `alias` in `wrangler.jsonc` replaces the Google SDKs with `cloudflare/firestore.ts` (REST transactions), `messaging.ts`, `storage.ts` and `functions.ts`. QA still runs the same files in the Functions emulator.
- **REQ-CF-02, identity.** Every request carries a Firebase ID token. The Worker checks its RS256 signature against Google's keys, plus issuer, audience, expiry and the account revocation. Only an explicit list of callables is reachable.
- **REQ-CF-03, files.** Bytes live in the Workers KV namespace `FILES`, up to 25 MB each. `cloudflare/files.ts` repeats `firebase/storage.rules`; `qa/security/cloudflare-backend.test.mjs` runs both against the same matrix of accounts, paths and actions and requires equal answers. Files have no public links, so every download checks current enrollment. Avatars and SCORM packages use the same namespace through `lib/services/file-store.ts`.
- **REQ-CF-04, notifications.** The browser calls `announceCoursePost` after creating an aviso. The server accepts only the author, within ten minutes, once per aviso. Batches beyond one invocation's budget go through the `WORKER_SELF_REFERENCE` binding, authenticated with `CRON_SECRET`.
- **REQ-CF-05, schedule.** The `*/5 * * * *` trigger publishes due content and purges expired trash, sequentially and within the subrequest budget. What does not fit waits for the next run.

## Limits of the free plan

| Limit                                    | Consequence                                                     |
| :--------------------------------------- | :-------------------------------------------------------------- |
| 50 external requests per invocation      | Grades travel in groups of 8 students; pushes in groups of 38   |
| 25 MiB per KV value                      | The per file maximum dropped from 50 MB to 25 MB                |
| 1 GB stored and 1,000 KV writes per day  | Enough for testing, not for the institutional scale             |
| 10 ms of CPU per invocation              | Bodies are streamed to and from KV without being read           |
| 5 cron triggers per account              | Production and preview use two each                             |
| KV is eventually consistent (about 60 s) | A deleted file can remain readable elsewhere for up to a minute |

Moving to the institutional scale means replacing the `FILES` namespace with R2 or returning to Cloud Storage. Only `cloudflare/files.ts`, `cloudflare/storage.ts` and `lib/services/file-store.ts` touch the namespace.

## Consequences

- `firebase/storage.rules` still protects QA and any object left in the old bucket. A change there must be repeated in `cloudflare/files.ts`; the matrix test fails otherwise.
- `projectCoursePostActivity` has no trigger on Cloudflare: `NEXT_PUBLIC_CEOUBB_ACTIVITY_PROJECTION` must stay disabled.
- Files are no longer stored in Santiago. `docs/legal/04-residencia-subencargados-y-transferencias.md` records Cloudflare as their processor.
