# RapidDispatch

Ambulance booking and dispatch for one city (Hyderabad). A dispatcher takes a call, creates a booking,
assigns the nearest free ambulance and moves the trip along until the patient reaches hospital. The
patient gets an SMS when an ambulance is assigned and when the trip is complete.

Node.js + TypeScript API (Express, plain SQL on PostgreSQL), an SQS event queue with a separate
consumer, and a Next.js dispatcher page. All data is made up.

![Dispatcher board](docs/dispatcher-board.jpg)

## Run it

You need Docker. From the repo root:

```bash
docker compose up --build
```

Open http://localhost:3000. That one command starts Postgres, LocalStack (SQS), a one-off migrate and
seed step (12 ambulances around Hyderabad, 3 sample bookings), the API, the SMS consumer and the web
page. The patient SMS shows up in the consumer's logs:

```bash
docker compose logs -f consumer
```

Host ports are 3000 (web), 4000 (API), 5433 (Postgres) and 4566 (LocalStack). Postgres is on 5433
because 5432 is often taken by a local install. Each can be changed, e.g. `WEB_PORT=3100 docker compose up`.

## Local development

```bash
docker compose up -d db localstack          # database and queue only

cd api
cp .env.example .env
npm install
npm run migrate up && npm run seed
npm run dev                                 # API on :4000
npm run consumer                            # in a second terminal: prints the SMS

cd ../web
npm install
npm run dev                                 # http://localhost:3000, /api is proxied to :4000
```

Set `QUEUE_DRIVER=memory` in `api/.env` to skip LocalStack. The API then runs the SMS handler itself.

## Tests

```bash
cd api
npm test            # 201 unit + integration tests; needs the db container
npm run test:sqs    # SQS round trip against LocalStack
npm run typecheck

cd ../web
npm run typecheck && npm run lint && npm run build
```

Integration tests run against a separate `rapid_dispatch_test` database and empty it between tests.
GitHub Actions runs all of the above on every push, plus a job that brings the whole stack up with
`docker compose up --build` and takes a booking from creation to completion through the web proxy.

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/bookings` | Validates every field and returns all errors at once (400). Pickup must be inside Hyderabad. |
| GET | `/bookings` | `?status=requested,assigned` (or repeated), `?priority=`, `?page=`, `?limit=` (max 100). Critical first, then oldest. |
| GET | `/bookings/:id` | The booking with its full status history |
| POST | `/bookings/:id/assign` | Nearest free ambulance; ALS for critical when one is free. 409 if none is free or the booking isn't `requested`. |
| PATCH | `/bookings/:id/status` | Body `{ "status": "en_route" }`. 409 for any move outside the allowed order, with the allowed moves in the response. |
| GET | `/ambulances` | `?status=`, `?type=` |
| GET | `/summary/daily` | `?date=YYYY-MM-DD` (India time, default today): bookings per status, average minutes to pickup |
| GET | `/health` | Checks the database; 503 if it can't reach it |

Errors are always `{ "error": "...", "details"?: ... }`.

## Design notes

**Layout.** `api/` has thin routes (validate with zod, call a service), services that hold the SQL and
transactions, and `domain/` with pure functions for the rules: status transitions, distance, ambulance
ranking. `web/` calls the API only through `src/lib/api.ts`. The consumer is a second entry point in
the API package, run as its own process.

**Data model.** `ambulances`, `bookings` and `booking_status_history`. Every status change adds a
history row, which gives the timestamps the brief asks for and feeds the daily summary. Enums keep bad
values out, and a CHECK ties `ambulance_id` to the status (a booking past `requested` must have one).

**Status rules.** One table in `api/src/domain/status.ts` lists every allowed move; everything else is a
409. The API sends `allowedNext` with every booking and the web draws its buttons from it, so the rules
live in one place. PATCH needs an explicit target status: if two dispatchers both press "next", the
second request names a status the booking is already in and gets a 409 instead of skipping a step.

**Never two bookings on one ambulance.** Three layers:
1. The booking row is locked (`SELECT ... FOR UPDATE`), so two assigns of the same booking run one
   after the other and the second sees it is already assigned.
2. An ambulance is claimed with `UPDATE ambulances SET status = 'busy' WHERE id = $1 AND status = 'available'`.
   If another request is claiming it, Postgres makes this wait and then re-checks the condition; zero
   rows back means "taken", so we try the next nearest ambulance.
3. A partial unique index (`bookings_one_active_per_ambulance`) allows each ambulance on at most one
   active booking. If the code above ever had a bug, the database still refuses.

A test fires 10 assigns at once for 3 ambulances: exactly 3 succeed, each with a different ambulance.
Removing the `AND status = 'available'` guard makes that test fail, but nothing is double-assigned:
the unique index catches it.

**Assignment.** Straight-line (Haversine) distance. A critical booking gets the nearest free ALS
ambulance, falling back to the nearest BLS. Other bookings get the nearest of any type. ETA is
distance x 1.4 (roads aren't straight) at 25 km/h, rounded up.

**Events.** Assign and complete publish `booking.assigned` / `booking.completed` after the transaction
commits, so a rolled-back change never sends an SMS. The queue is an interface with two versions:
SQS (on LocalStack in Docker) and an in-memory one. I used real SQS so the separate consumer is a
real separate process, and kept the in-memory version for tests and for a single-process deploy.
The consumer validates each message, deletes it only after the handler succeeds, skips duplicate
event ids (SQS delivers at least once), and after 5 failures a message moves to a dead-letter queue.
If the queue is down, the request still succeeds: the booking is the source of truth.

**Dispatcher page.** Next.js with TanStack Query. The board polls every 3 seconds (the brief allows
polling). After a dispatcher's own action, the bookings and ambulances queries are invalidated so the
board refreshes at once. Errors from the API (a 409, "No ambulance is available") show on the card
that caused them.

## Known gaps

- No authentication or roles. Anyone who can reach the API can dispatch.
- Events are published after commit, not through an outbox, so if the API crashes between the commit
  and the publish, that SMS is lost.
- Polling, not push. Fine for a few dispatchers; more would want server-sent events.
- Distance and ETA are straight-line estimates, not road routing or live traffic.
- Ambulance locations only change when a trip reaches pickup; there is no GPS feed, and after a trip
  the ambulance stays at the pickup point rather than the hospital.
- ALS ambulances are not held back for critical calls: an urgent booking can take the last free ALS.
- One city, one time zone.

## What I'd do next

1. Transactional outbox: write the event in the same transaction, publish from a background worker.
2. Push updates to the board (server-sent events) instead of polling.
3. Keep a reserve of ALS ambulances for critical calls, and use road distance for ranking.
4. Authentication with dispatcher and admin roles, and an audit of who changed what.
5. Run the consumer as an AWS Lambda triggered by SQS, and deploy the stack.

## How I used AI

I built this with Claude Code. I used it to plan the slices, write most of the code and tests, run
the checks, and review its own work; I reviewed every slice before committing and asked for line-by-line
explanations where I wasn't sure. Places where it had to be corrected:
- Its Docker setup clashed with my local Postgres on port 5432; we moved the container to 5433.
- A Next.js 16 build failed because a clock hook read the time during prerendering.
- Two `/code-review` passes found 18 real issues in its own code, including no Postgres pool error
  listener (a dropped connection would crash the API) and a CI typecheck that only worked locally.
- Some of its tests were too weak: a timezone test that also passed on the wrong timezone, and a test
  that passed against broken code. Deliberately breaking the code exposed both.
- It ran `npm ci --dry-run`, which deleted `node_modules` while the app was running, and a `git stash`
  that broke the index on my older Git; both were repaired and are now rules in `AGENTS.md`.

The full log is in [docs/ai-notes.md](docs/ai-notes.md), and the rules it worked by are in
[AGENTS.md](AGENTS.md), [api/AGENTS.md](api/AGENTS.md) and [web/AGENTS.md](web/AGENTS.md).
