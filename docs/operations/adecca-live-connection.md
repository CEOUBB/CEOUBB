# Enabling the live ADECCA connection

The feature ships switched off. Merging to `main` publishes production, and with the switch off the published code never reads or writes the new tables, except for the daily cleanup and account deletion, which run only when the feature is configured. Specification: `docs/specs/p23-adecca-live-connection.md`.

## Order

1. Complete the release conditions in section 7 of the specification.
2. Apply `drizzle/0017_adecca_conexion.sql` to the production database with the usual manual procedure. It only creates four tables and their indexes, so the published version keeps working before and after. Check the result with `scripts/verify-turso-production-schema.mjs`.
3. Create the secret in the Worker. It must be 32 random bytes in base64:

   ```bash
   node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))" | pnpm exec wrangler secret put ADECCA_SESSION_KEY --name ceoubb
   ```

   Use a different value in staging.

4. Set the variable `NEXT_PUBLIC_CEOUBB_ADECCA` to `enabled` in the GitHub environment `Staging` or `Production`, and run the deployment again. The value is fixed at build time.
5. Connect a real account and download one file before announcing the option.

## Turning it off

- **Immediately:** delete `ADECCA_SESSION_KEY` from the Worker. Every ADECCA operation is refused and Google sign-in is unaffected. Stored sessions become unreadable.
- **Completely:** remove the variable and deploy again.

Changing the secret invalidates every stored session and file link. Users connect again and update their courses; no CEOUBB data is lost.

## Retention

| Data                            | Kept until                                                    |
| :------------------------------ | :------------------------------------------------------------ |
| Password                        | The login request ends; it is never stored                    |
| Encrypted ADECCA session        | It expires (four hours at most) and the daily task removes it |
| Consent, ADECCA id, synced data | The user disconnects or deletes the account                   |
| Login attempts, as keyed hashes | 15 minutes; the next attempt or the daily task removes them   |

## Testing without ADECCA

`pnpm qa --area adecca` starts `qa/fake-adecca.ts` with synthetic data. `QA_ADECCA=disabled pnpm qa --scenario auth.login` builds with the switch off. `ADECCA_ORIGIN` works only in that disposable runtime.
