# AI usage log

Running log of where AI suggestions needed correcting. The short note in the README is written from this.

Tool: Claude Code (desktop app).

| Date | What the AI suggested | What was wrong | What we did |
|---|---|---|---|
| 2026-12-12 | `git init -b main` | Needs Git 2.28+; this machine had 2.24 | Used `git init` + `git checkout -b main`; check tool versions before giving commands |
| 2026-12-13 | Map container Postgres to host port 5432 | A local PostgreSQL 14 service already held 5432, so migrations hit the wrong server ("role rapid does not exist") | Moved the container to host port 5433 |
| 2026-12-13 | Full-trip status test built its booking with the `insertBooking()` test helper and expected a `requested` history row | That helper skips the API and writes no history, so the test failed against correct code | Created the booking through `POST /bookings` in that test |
| 2026-12-13 | `useNow` clock hook read `Date.now()` in its initial render | Next 16 with `cacheComponents` prerenders the page at build time; `npm run build` failed because the time would be frozen into the static shell | Rewrote it with `useSyncExternalStore`: `null` on the server, live time in the browser |
| 2026-12-13 | Lockfiles written under a global `legacy-peer-deps=true` | `npm ci` in Docker rejected them as out of sync (missing peer packages) | Regenerated both lockfiles with normal peer handling; added `api/.npmrc` and `web/.npmrc` pinning `legacy-peer-deps=false` |
| 2026-12-13 | Ran `npm ci --dry-run` to check the new lockfiles | Despite "dry run", npm deleted `api/node_modules` and most of `web/node_modules` while the dev servers were running | Stopped the dev servers, reinstalled with `npm ci`, cleared `web/.next`, reran all tests, restarted the app. Lockfile checks now happen only in Docker/CI. |
| 2026-12-13 | First IST-boundary test for the daily summary only checked the total count | A sabotage run (day computed in UTC instead of IST) still passed: the chosen bookings gave the same count either way | Gave each boundary booking its own status and asserted which ones were counted; the sabotage now fails the test |
