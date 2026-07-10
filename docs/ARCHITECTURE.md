# Architecture & extension guide

Saturn is intentionally small and boring so it's easy to read, run anywhere, and
extend. This doc explains the pieces and the seams you'd extend along.

## Overview

```
                 ┌───────────────────────── Docker container ─────────────────────────┐
  Browser  ───►  │  Express server (server/)                                           │
  (React UI)     │    ├─ /api/*        REST API (tickets, entries, artifacts, claim)   │
                 │    ├─ /files/*      static artifact files                           │
  Agent /  ───►  │    └─ /*            serves the built React app (web/dist)            │
  CLI / curl     │                                                                      │
                 │  Store  ──►  /data/db.json          (single JSON file, atomic write) │
                 │              /data/artifacts/*.png   (uploaded files)                │
                 └──────────────────────────────────────────────────────────────────────┘
                                 /data  ⇄  ~/.saturn on the host
```

One process, one port. The React app and the API are served by the same Express
server in production, so there's nothing to coordinate — point a browser or an
agent at the port and go.

## Repository layout

```
saturn/
├─ server/                 # TypeScript + Express backend
│  └─ src/
│     ├─ index.ts          # app wiring, /api/next, static hosting
│     ├─ config.ts         # env-driven config (port, data dir, lock TTL…)
│     ├─ store.ts          # the JSON-file-backed data store + all mutations
│     ├─ types.ts          # domain model (source of truth)
│     └─ routes/
│        ├─ tickets.ts     # ticket + entry + lock endpoints
│        └─ artifacts.ts   # multipart upload handling
├─ web/                    # React + TypeScript frontend (Vite)
│  └─ src/
│     ├─ App.tsx           # board layout + filters
│     ├─ main.tsx          # React Query client (polling)
│     ├─ lib/              # api client, types (mirror), formatting helpers
│     └─ components/       # TicketRow, EntryCard, Composer, NewTicketDialog…
├─ scripts/saturn.mjs      # dependency-free agent CLI
├─ Dockerfile              # multi-stage build → single runtime image
├─ docker-compose.yml      # maps port + ~/.saturn volume
├─ AGENTS.md               # how an agent monitors & works the board
└─ docs/                   # this file + API reference
```

## Key design decisions

- **JSON file, not a database.** The dataset is small (tickets + threads). A
  single `db.json` means zero native deps, trivial backup, and you can read the
  state with your eyes. Writes are atomic (temp file + `rename`) so a crash can't
  corrupt it. If you outgrow this, `Store` is the only class to swap — see below.
- **Advisory locks with a TTL.** Claiming a ticket sets a lock with an expiry
  (`SATURN_LOCK_TTL_MS`). This lets multiple agents share a board without
  stepping on each other, and stale locks self-heal (an abandoned claim frees up
  automatically). Agents `heartbeat` to hold a lock during long work.
- **Status is derived from actions.** The server encodes the lifecycle rules
  (user feedback reopens; an agent report hands back) so no client can leave a
  ticket in a contradictory state.
- **Polling, not websockets.** The UI polls every 3s via TanStack Query. Simpler
  to reason about and plenty responsive for this use case; no socket lifecycle to
  manage. Swap to SSE/websockets later if you want instant updates.

## Configuration (env vars)

| Var                     | Default        | Meaning                              |
| ----------------------- | -------------- | ------------------------------------ |
| `PORT`                  | `8080`         | Server port                          |
| `SATURN_DATA_DIR`       | `~/.saturn`    | Root for `db.json` + artifacts       |
| `SATURN_WEB_DIR`        | `../web/dist`  | Built UI location (set in Docker)    |
| `SATURN_LOCK_TTL_MS`    | `900000` (15m) | Lock lifetime before reclaimable     |
| `SATURN_MAX_UPLOAD_BYTES` | `26214400` (25MB) | Per-file upload cap              |

## How to extend

**Add a field to a ticket/entry.** Update `server/src/types.ts` and the mirror
in `web/src/lib/types.ts`, thread it through `Store`, and render it in the
relevant component. The model is the single source of truth by design.

**Add an endpoint.** Add a handler in `server/src/routes/*` and, if the UI needs
it, a method on `web/src/lib/api.ts`.

**Swap storage (e.g. to SQLite/Postgres).** Reimplement the `Store` class in
`server/src/store.ts` keeping the same method signatures. Nothing else depends on
the storage mechanism.

**Add auth.** Put an Express middleware in front of `/api/*` in `index.ts`
(e.g. a shared token via a header). The CLI already centralizes its base URL and
identity in env vars, so adding a token there is a one-liner.

**Real-time updates.** Replace the polling interval in `web/src/main.tsx` with an
SSE/websocket subscription; the server would emit on each `Store` mutation.

**Notifications / integrations.** Hook into `Store` mutations (or wrap the route
handlers) to post to Slack, send an email, or trigger a webhook when a ticket
flips to `waiting_user`.

## Testing it by hand

```bash
curl localhost:8080/api/health
curl -X POST localhost:8080/api/tickets -H 'content-type: application/json' \
  -d '{"title":"Try Saturn","body":"First ticket"}'
curl 'localhost:8080/api/next?claim=demo-agent'
```
