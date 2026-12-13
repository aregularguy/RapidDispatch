<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Dispatcher page rules

Shared rules are in the root `AGENTS.md`. This file covers `web/` only. The Next.js blocks above are
managed by `next dev`; write project rules below this line only.

## Who uses it

A dispatcher in a control room, on a desktop screen, all day. Speed and clarity beat decoration:
critical bookings must be impossible to miss, and every action must say clearly if it failed.

## Data

- `src/lib/api.ts` is the only place that calls `fetch`. Components never call it directly; they use
  TanStack Query hooks.
- The browser calls `/api/...`; `next.config.ts` rewrites that to the API (`API_URL`, default
  `http://localhost:4000`). No CORS setup in the API.
- `src/types/api.ts` mirrors the API's JSON exactly. Type every response; no `any`.
- Query keys live in `src/lib/queryKeys.ts`, never as inline arrays. Every input a request depends on
  (filters, page) is part of its key.
- The board polls with `refetchInterval: 3000`. Mutations invalidate the bookings and ambulances keys.
- TanStack Query v5 API: `isPending`, object form `useQuery({ queryKey, queryFn })`.

## UI

- Every data-backed component handles loading (skeleton, `aria-busy="true"`), error (readable message
  in a red box), empty ("no active bookings"), and success.
- Action buttons have text, are disabled while their request is pending, and show the API's error
  message next to the booking that failed.
- Board order: critical first, then urgent, then normal; oldest first within each.
- Colours (Tailwind only, no CSS files or inline styles for new UI):
  priority critical `red`, urgent `amber`, normal `gray`;
  status columns requested `slate`, assigned `blue`, en_route `indigo`, at_pickup `violet`,
  to_hospital `emerald`.
- Every input has a visible `<label>`. Form errors appear under the field they belong to.
- Mark components that use state, effects or event handlers with `'use client'`; keep the page shell a
  server component.
