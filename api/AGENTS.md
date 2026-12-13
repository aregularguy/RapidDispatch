# API rules

Shared rules are in the root `AGENTS.md`. This file covers `api/` only.

## Layers

```
routes/    parse + validate (zod) -> call a service -> send JSON. No SQL here.
services/  business steps and SQL. Anything with more than one write runs in withTransaction().
domain/    pure functions: status transitions, distance, ambulance ranking. No I/O, no imports from db.
http/      HttpError, the error middleware, the validate helper.
queue/     EventPublisher / EventConsumer interfaces and their SQS and in-memory versions.
db/        pool, withTransaction, seed.
```

- Routes stay thin. If a route needs an `if` about business rules, that logic belongs in a service or
  in `domain/`.
- Throw `HttpError(status, message, details?)` from services; the error middleware formats it.
- Application code reads `process.env` only in `config.ts`; test code reads it only in `src/test/env.ts`.

## SQL and transactions

- Parameterised queries only (`$1, $2`). Never build SQL from strings.
- Lock before you decide: read the booking with `SELECT ... FOR UPDATE` inside the transaction, then
  check its status, then write.
- Claim an ambulance with a conditional update
  (`UPDATE ambulances SET status = 'busy' WHERE id = $1 AND status = 'available' RETURNING *`); zero
  rows back means another request took it, so try the next candidate.
- Map Postgres unique violations (`23505`) on `bookings_one_active_per_ambulance` to a 409.
- Publish queue events only after `withTransaction` returns, never inside it.
- Columns are snake_case in SQL and camelCase in JSON; map them in the service.

## Migrations

- One new file per change in `api/migrations`, numbered (`0002_<name>.sql`). Never edit a migration
  that has been committed.
- Every file has `-- Up Migration` and `-- Down Migration`. Check up -> down -> up on the dev database.
- Changing a populated column: add it nullable, backfill, then add the constraint.
- Every column used in a filter or sort gets an index.

## Tests (vitest)

- Unit tests: `src/**/*.test.ts`, next to the code. `domain/` is covered completely.
- Integration tests: `src/**/*.int.test.ts`, through supertest against `createApp()`, using the
  `rapid_dispatch_test` database on port 5433. Tables are emptied between tests.
- For a rule from the brief or a reported bug: write the failing test first, see it fail, then fix.
- Cover the failure paths: 400 per bad field, 404, every rejected status move (409), no ambulance free,
  and simultaneous assigns.
- Integration tests pass `createApp({ publisher: new InMemoryQueue() })` and assert on `queue.published`.
- SQS round-trip tests are `*.localstack.test.ts` and run only with `npm run test:sqs`.

## Queue

- `QUEUE_DRIVER=sqs`: the API publishes to SQS (LocalStack in Docker) and `npm run consumer` is a
  separate process. `QUEUE_DRIVER=memory`: the API runs the SMS handler itself.
- Services publish through `BookingEvents.emit()` after the transaction commits. A publish failure is
  logged, never turned into an HTTP error.

## Imports

ESM with NodeNext: relative imports end in `.js` (`import { pool } from './db/pool.js'`).
Type-only imports use `import type`.
