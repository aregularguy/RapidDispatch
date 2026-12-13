# RapidDispatch

Ambulance booking and dispatch for one city (Hyderabad). A dispatcher creates a booking, assigns the
nearest free ambulance and moves the trip through its statuses until the patient reaches hospital.
Made-up data only; never real patient information.

Folder-specific rules: `api/AGENTS.md` (backend) and `web/AGENTS.md` (frontend).

## Layout

- `api/` Express 5 + TypeScript (strict, ESM, NodeNext). Plain SQL through `pg`, migrations in
  `api/migrations`. The queue consumer is a second entry point (`src/consumer.ts`) in the same package,
  run as its own process.
- `web/` Next.js 16 dispatcher page, TanStack Query, Tailwind 4.
- `docker-compose.yml` Postgres 16 (host port **5433**, because 5432 is often taken by a local install)
  and LocalStack (SQS only, port 4566). Postgres creates `rapid_dispatch` and `rapid_dispatch_test`.

## Commands

- Whole app in Docker, from the root: `docker compose up --build`, then http://localhost:3000
  (db, localstack, a one-shot migrate+seed, api, consumer, web). Host ports: `DB_PORT`, `LOCALSTACK_PORT`,
  `API_PORT`, `WEB_PORT`.
- Infra only, for local dev: `docker compose up -d db localstack`, `docker compose ps`
- From `api/`: `npm run dev`, `npm run consumer`, `npm run typecheck`, `npm test` (unit + integration;
  integration needs the db container), `npm run test:unit`, `npm run test:int`, `npm run test:sqs`
  (needs the localstack container),
  `npm run migrate up`, `npm run seed`
- From `web/`: `npm run dev`, `npm run build`, `npx tsc --noEmit`

## Domain rules (from the brief; tests must cover them)

- Status order: `requested -> assigned -> en_route -> at_pickup -> to_hospital -> completed`.
  `cancelled` is allowed from any status before `to_hospital`. Every other move returns **409**.
- The transition table lives in one pure function so it is easy to test and change.
- Every status change writes a row to `booking_status_history`.
- Completed or cancelled frees the ambulance in the same transaction.
- Assign picks the nearest available ambulance by straight-line (Haversine) distance. Critical bookings
  get the nearest free ALS ambulance; if none is free, the nearest of any type.
- One ambulance can never be on two active bookings, even when two dispatchers click assign at once.
  Enforced in the database (row locks plus the `bookings_one_active_per_ambulance` partial unique
  index), not only in application code.
- Publish `booking.assigned` and `booking.completed` after the transaction commits. The consumer logs
  the SMS text. The queue sits behind an interface with SQS and in-memory versions.

## Conventions

- No `any`. TypeScript strict on both sides.
- Do not add an npm dependency without asking. Lockfiles must install with plain `npm ci` (Docker and CI do);
  `api/.npmrc` and `web/.npmrc` keep `legacy-peer-deps=false`.
- Never run `npm ci` (even `--dry-run`) in a folder whose dev server is running: it deletes `node_modules`.
- API errors are `{ "error": "<message>", "details"?: ... }`: validation 400, missing 404, bad move 409.
- If an API response shape changes, update `web/src/types/api.ts` in the same change.
- Every booking in the API carries `allowedNext` (from the transition table). The web draws its buttons
  from it, so status rules exist only in `api/src/domain/status.ts`.
- The web calls `/api/*`; `web/next.config.ts` rewrites that to `API_URL` (default `http://localhost:4000`).

## Working agreement

- Do not commit or push. The developer reviews each slice and commits it.
- Work in slices; stop at the end of each slice with a summary of changed files and how it was checked.
- Before saying a slice is done: `npm run typecheck` and `npm test` in `api/`, and
  `npx tsc --noEmit` in `web/` once it has code.

## AI notes

When the developer corrects an AI suggestion, or a test catches an AI mistake, add one line to
`docs/ai-notes.md`: what was suggested, what was wrong, what we did instead. Keep it honest and specific.
