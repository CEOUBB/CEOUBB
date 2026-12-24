# System Architecture Overview

Centro de Estudio UBB (CEOUBB) is an independent learning management system for students and faculty of Universidad del Bío-Bío. It is designed for institutional scale (more than 5,000 students and thousands of course sections). It is not an official university service.

## Topology

```mermaid
flowchart TD
    Web["Browser"]
    App["Android app (Capacitor 8)"]
    subgraph Worker ["Cloudflare Worker"]
        Next["Next.js 16 App Router (OpenNext)<br/>pages, session, /api"]
        Backend["cloudflare/backend.ts<br/>/api/functions, /api/files"]
        Cron["Scheduled content and retention"]
    end
    Turso[("Turso / libSQL<br/>system of record")]
    KV[("Workers KV<br/>files")]
    Firestore[("Cloud Firestore<br/>classroom data")]
    Auth["Firebase Authentication"]
    FCM["Cloud Messaging"]

    Web --> Next
    App --> Next
    Web --> Backend
    App --> Backend
    Web -->|"sign-in"| Auth
    App -->|"sign-in"| Auth
    Web -->|"listeners, security rules"| Firestore
    App -->|"listeners, security rules"| Firestore
    Next --> Turso
    Next -->|"enrollment projection"| Firestore
    Backend --> KV
    Backend -->|"REST transactions"| Firestore
    Backend --> FCM
    Cron --> Turso
    Cron --> Firestore
    FCM --> App
```

## Layers

### System of record: Turso

Holds the academic structure, users, web sessions, enrollments and audit logs. The schema is in `db/schema.ts` and its migrations in `drizzle/`. Queries are bounded with `.limit()` and paginated.

### Classroom data: Cloud Firestore

Holds course content, grades, submissions, messages and calendars. Clients read it in real time under `firebase/firestore.rules`. The server writes a one-way copy of each active enrollment at `enrollments/{uid}/sections/{sectionId}`; the rules require that document before opening a section. See [ADR 0001](../adr/0001-turso-firestore-split.md).

### Server operations and files: Cloudflare Workers

`cloudflare-worker.js` sends `/api/functions/*` and `/api/files/*` to `cloudflare/backend.ts` before Next.js. Both require a verified Firebase ID token. Business logic stays in `firebase/functions/`; the Worker replaces the Google SDKs with the modules in `cloudflare/`. Files live in Workers KV under the same access policy as `firebase/storage.rules`. See [ADR 0005](../adr/0005-cloudflare-backend.md).

### Identity and roles

Users sign in with Google. `roleForEmail()` in `lib/access-policy.ts` maps `@alumnos.ubiobio.cl` to `student` and `@ubiobio.cl` to `teacher`, and rejects every other domain. The `owner` rank is an administrative state stored in Turso, never derived from an address. See [ADR 0003](../adr/0003-domain-role-derivation.md).

### Mobile application

The Capacitor app loads `https://ceoubb.com` and adds native sign-in, notifications and file handling through `lib/mobile-bridge.ts` and `lib/native-files.ts`. `capacitor/www/` holds only the page shown without a connection. See [ADR 0002](../adr/0002-capacitor-mobile-runtime.md).

## Related documents

- [Staging and release flow](../operations/staging.md)
- [Agent QA](../testing/agent-qa.md)
- [Data residency and subprocessors](../legal/04-residencia-subencargados-y-transferencias.md)
