# AI usage log

Running log of where AI suggestions needed correcting. The short note in the README is written from this.

Tool: Claude Code (desktop app).

| Date | What the AI suggested | What was wrong | What we did |
|---|---|---|---|
| 2026-12-12 | `git init -b main` | Needs Git 2.28+; this machine had 2.24 | Used `git init` + `git checkout -b main`; check tool versions before giving commands |
| 2026-12-13 | Map container Postgres to host port 5432 | A local PostgreSQL 14 service already held 5432, so migrations hit the wrong server ("role rapid does not exist") | Moved the container to host port 5433 |
| 2026-12-13 | Full-trip status test built its booking with the `insertBooking()` test helper and expected a `requested` history row | That helper skips the API and writes no history, so the test failed against correct code | Created the booking through `POST /bookings` in that test |
| 2026-12-13 | `useNow` clock hook read `Date.now()` in its initial render | Next 16 with `cacheComponents` prerenders the page at build time; `npm run build` failed because the time would be frozen into the static shell | Rewrote it with `useSyncExternalStore`: `null` on the server, live time in the browser |
