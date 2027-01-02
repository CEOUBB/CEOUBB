# P23: Live ADECCA connection and sign-in

**Status:** IMPLEMENTED, switched off · **Version:** 1.0.0 · **Date:** 2027-01-01

P22 governs the importer of local packages and keeps its rules unchanged: that importer never receives credentials, cookies or ADECCA URLs. This document governs the separate live connection, which reads ADECCA with the credentials of the person who asks for it.

## 1. Authorization

The maintainer holds written authorization from the university's Dirección de Informática, confirmed in a final reply for everything described in the request.

**Allowed**

- Institutional credentials in transit through CEOUBB's servers, without being stored.
- Secure storage of ADECCA session tokens while they are valid.
- Reading, storing and syncing academic information available in ADECCA: courses, grades, evaluations, schedules, files and resources.
- Replicating the requests that ADECCA itself makes, for authentication and synchronization.

**Conditions**

- Access only with each user's own credentials and express consent, limited to that user's permissions.
- Security, confidentiality and protection of personal data; encryption and revocation of sessions.
- No distribution to unauthorized third parties and no interference with university services.
- CEOUBB presents itself as independent and not official.

The university may modify or revoke the authorization, and a future SSO or institutional API may replace this connection. The authorization covers authentication, reading and synchronization. It does not mention modifying data, so CEOUBB makes no write call to ADECCA.

## 2. Scope

Included: sign-in for students, connection of an existing account, current courses, content tree, file metadata of `recursos` activities, and on-demand downloads.

Excluded: grades (they will come from Moodle), student lists or any data about other people, forums, assignments, quizzes, calendar, submissions, Mahara, and every write call. Past courses are not requested; a course that leaves the current list stays readable if it was already synced.

## 3. Requirements

- **REQ-ADECCA-20 (switch):** WHILE `NEXT_PUBLIC_CEOUBB_ADECCA` is not the literal `enabled`, the system SHALL answer 404 on every ADECCA route, SHALL hide every ADECCA entry point and SHALL NOT touch the tables of this feature in its routes. IF the switch is on and `ADECCA_SESSION_KEY` is absent or is not 32 bytes in base64, THEN the system SHALL refuse every ADECCA operation and the interface SHALL show the connection as unavailable.
- **REQ-ADECCA-21 (consent):** The system SHALL show what is read, what is stored, how to disconnect and that CEOUBB is independent before it requests credentials, SHALL reject credentials without the current consent version, and SHALL store that version with its date.
- **REQ-ADECCA-22 (identity):** The system SHALL read the email only from `correo_oficial` in the signed-in user's own `/perfil`, SHALL reject a repeated or editable field, and SHALL keep a one-to-one relation between ADECCA ids and CEOUBB accounts.
  - Connecting requires that the normalized email equals the email of the CEOUBB account.
  - ADECCA sign-in opens only accounts whose email derives to `student` in `roleForEmail()` and whose stored role is `student`. It creates the Firebase identity and the account when absent, and returns a custom token that goes through the same `POST /api/auth/firebase` exchange as Google.
- **REQ-ADECCA-23 (origin):** The client SHALL send requests only to `https://adecca.ubiobio.cl` and SHALL refuse redirects and file links to any other origin. `ADECCA_ORIGIN` SHALL be accepted only for `http://127.0.0.1` in the validated disposable QA runtime; any other runtime SHALL throw.
- **REQ-ADECCA-24 (credentials):** The password SHALL exist only in the request that performs the login. It SHALL NOT reach the database, logs, Sentry, error messages, URLs, analytics or client storage. Routes SHALL check origin, session, JSON type, size and schema.
- **REQ-ADECCA-25 (session):** The system SHALL encrypt the ADECCA session with AES-256-GCM, a random IV and the user id as additional data, SHALL honor the shortest cookie expiry with a ceiling of four hours, and SHALL delete the ciphertext after expiry. Disconnecting or deleting the account SHALL delete the session and all synced data even when ADECCA does not respond.
- **REQ-ADECCA-26 (attempts):** The system SHALL admit 5 logins per 15 minutes for each submitted identifier and each signed-in user, and 30 failed logins per 15 minutes for each network origin, and SHALL store those subjects only as keyed hashes. The anonymous route SHALL also require Turnstile.
- **REQ-ADECCA-27 (requests):** The client SHALL serialize requests, SHALL make at most 20 per operation including retries and redirects, SHALL retry an unanswered read up to three attempts, and SHALL retry `/session/do_login` only when the connection never opened.
- **REQ-ADECCA-28 (private sync):** Synced data SHALL be readable only by its owner, teachers and administrators included in the exclusion, and SHALL NOT create or alter sections, enrollments or roles. A failed or expired sync SHALL leave the stored data unchanged.
- **REQ-ADECCA-29 (files):** The system SHALL open only activities whose `icono` is `recursos`. Downloads SHALL take a CEOUBB id, use the link that ADECCA supplied without altering it, stream at most 50 MiB and answer with `attachment`, `nosniff` and `private, no-store`.
- **REQ-ADECCA-30 (interface):** The interface SHALL present every state of section 5 in Spanish, by keyboard and touch, at mobile and desktop widths.
- **REQ-ADECCA-31 (test server):** Automated tests and QA SHALL use the synthetic server in `qa/fake-adecca.ts` and SHALL NOT contact ADECCA.

## 4. Scenarios

```gherkin
Feature: Account matching

  Scenario: Google first, ADECCA later
    Given a student who already entered with Google
    When the student connects an ADECCA account whose correo_oficial equals the account email
    Then the ADECCA id is linked to that account

  Scenario: ADECCA first, Google later
    Given a student without a CEOUBB account
    When the student signs in with ADECCA and later with Google using the same email
    Then both sign-ins open the same Firebase uid and the same Turso user

  Scenario Outline: A connection is refused without changes
    Given a signed-in user
    When ADECCA reports <condition>
    Then nothing is linked and the interface explains the reason

    Examples:
      | condition                                     |
      | a different correo_oficial                    |
      | no correo_oficial or a non-institutional one  |
      | an ADECCA id linked to another account        |
      | an ADECCA id other than the one already linked |

  Scenario: Teachers and owners cannot be opened through ADECCA
    Given a correo_oficial that derives to teacher, or an account with role owner
    When someone signs in with ADECCA
    Then the system opens no session and refers to Google

  Scenario: An external owner keeps entering with Google
    Given an account with an external address and the stored role owner
    When that person signs in with Google
    Then the session opens as before
    And connecting ADECCA is refused with an explanation

Feature: Session and sync

  Scenario: The ADECCA session expires
    Given a connected student with synced courses
    When ADECCA answers that the session ended
    Then the CEOUBB session stays open, the synced data stays readable and the interface asks for the password again

  Scenario: ADECCA is down while disconnecting
    Given a connected student
    When the student disconnects and ADECCA does not respond
    Then the stored session and every synced record are deleted

  Scenario: Another user requests a synced file
    Given a file synced by one student
    When another student, a teacher or an administrator requests its id
    Then the system answers 404 without contacting ADECCA

  Scenario: The feature is off
    Given a build without the switch
    When anyone opens the access screen or calls an ADECCA route
    Then no ADECCA option appears and the route answers 404
```

## 5. Design

| Part             | Location                                                                     |
| :--------------- | :--------------------------------------------------------------------------- |
| Switch           | `lib/adecca/live-switch.ts`                                                  |
| Client, parsers  | `lib/adecca/live-client.ts`                                                  |
| Encryption       | `lib/adecca/vault.ts`                                                        |
| Route checks     | `lib/adecca/live-route.ts`, `lib/adecca/live-http.ts`                        |
| Connection, sync | `lib/services/adecca-connection.ts`                                          |
| Account matching | `lib/services/adecca-sign-in.ts`, `lib/services/firebase-identity.ts`        |
| Routes           | `app/api/auth/adecca`, `app/api/adecca/**`                                   |
| Interface        | `app/components/AdeccaAccessForm.tsx`, `app/views/adecca/`                   |
| Tables           | `adecca_accounts`, `adecca_courses`, `adecca_files`, `adecca_login_attempts` |
| Migration        | `drizzle/0017_adecca_conexion.sql`                                           |

Courses are synced at login and on request; a tree is read when its course is opened for the first time or updated, and files are read when the user opens an activity. Nothing polls ADECCA. Opening an activity may mark it as visited there, and the interface says so.

Interface states: switch off, unavailable, not connected, consent, login, wrong credentials, missing or different email, account already linked, too many attempts, connected, syncing, empty, partial failure, expired, disconnect confirmation and external account.

## 6. Threat notes

| Threat                                                             | Control                                                                                                      | Remainder                                                                                            |
| :----------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| Somebody edits `correo_oficial` in ADECCA to enter another account | The field must appear once and without the class `editable`; only student accounts open                      | The server of ADECCA might accept a hand-made edit. Informática must confirm it does not (section 7) |
| Markup injected through another profile field forges the span      | A second declaration of `correo_oficial` is rejected                                                         | It was not verified that ADECCA escapes the free text of `/perfil`                                   |
| Theft of the database                                              | Sessions and file links are encrypted with a key that lives only in the Worker; identifiers are keyed hashes | Course names, trees and file names are stored in clear text                                          |
| Moving a ciphertext between accounts                               | The user id is additional authenticated data                                                                 | None known                                                                                           |
| Password guessing or locking accounts in ADECCA                    | Turnstile and the limits of REQ-ADECCA-26                                                                    | Anyone can exhaust the 5 attempts of an identifier for 15 minutes; Google keeps working              |
| Hostile content from ADECCA                                        | Zod validation, text only, bounded sizes, attachments in a sandboxed response                                | The binary content of a file is not scanned                                                          |
| Request forgery toward other hosts                                 | Fixed origin, manual redirects, links checked before storage and before use                                  | None known                                                                                           |
| Opening an activity starts an attempt                              | Only `recursos` activities are requested                                                                     | A visit may be recorded in ADECCA                                                                    |

"Cerrar todas las sesiones" revokes CEOUBB sessions and leaves the encrypted ADECCA session until it expires or the user disconnects.

## 7. Release conditions

The order of release is in `docs/operations/adecca-live-connection.md`. The switch stays off until all of these hold:

- [ ] Informática confirms that the account holder cannot change `correo_oficial`, through the interface or through a hand-made request, and that every account has it. It becomes proof of identity.
- [ ] Migration 0017 is applied and `ADECCA_SESSION_KEY` exists in the Worker.
- [ ] A real connection from Cloudflare succeeds. Login, courses, tree, files and one download were confirmed only from Node on Windows.
- [ ] In a real Firebase project, a student created through ADECCA signs in with Google and keeps the same uid. The emulator confirms it, but Firebase documents different linking rules for Google addresses outside `gmail.com`, so the emulator is not proof.
- [ ] The service account may create Firebase users.
- [ ] The sign-in and a download work in the Android application on a device.

## 8. Tasks

- [x] **T1, REQ-ADECCA-20..29:** client, encryption, connection, account matching and routes with tests.
- [x] **T2, REQ-ADECCA-25/26:** migration, account deletion and daily cleanup.
- [x] **T3, REQ-ADECCA-21/30:** access screen and portal view.
- [x] **T4, REQ-ADECCA-31:** synthetic server and QA scenarios.
- [x] **T5:** privacy policy, operations guide and `AGENTS.md`.
- [ ] **T6:** release conditions of section 7.
