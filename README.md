# 🪐 Saturn

**A ticket layer for collaborating with coding agents.**

You have a stream of feature ideas, bugs, and improvements. You type them into
agent interfaces one at a time — and they get lost. Threads drop, agents forget,
and there's no single place to see *what's in flight, what needs you, and what's
done.*

Saturn fixes that. It's a board where:

- **Each ticket is a row.**
- **Each message is a box** in that row, laid out left-to-right over time.
- You create the **first box** (the issue + screenshots). The row is now **Open**.
- An agent **claims** the row (locks it → **In progress**), does the work, and
  **reports back** with artifacts — a new box to the right (PR links, screenshots,
  test output, questions). The row flips to **Your turn**.
- You read it and **add another box** with feedback. The agent picks it up again.
- Repeat until you **Close** the ticket.

```
Ticket row:  [ Issue ]──▶[ Progress ]──▶[ Report + PR ]──▶[ Your feedback ]──▶[ + ]
   ▲ you            ▲ agent      ▲ agent            ▲ you
```

The whole thing runs in one Docker container on a port you choose, stores its
state in `~/.saturn`, and is designed so you can point **any coding agent**
(Claude Code included) at it and say *"monitor Saturn and work every ticket
until nothing is left."* See **[AGENTS.md](./AGENTS.md)** — that's the file you
hand to the agent.

---

## Quick start (Docker)

One command brings it up on any port — build, start, health-check, done:

```bash
./scripts/up.sh            # port 8080 (default)
./scripts/up.sh 9000       # any port you prefer
./scripts/down.sh          # stop it (data in ~/.saturn is preserved)
```

`up.sh` verifies Docker is running, builds the image, starts the container,
waits until it's healthy, and prints the board + docs URLs. An agent can run it
unattended. Prefer raw compose? That still works:

```bash
SATURN_PORT=8080 docker compose up -d --build
open http://localhost:8080
```

- Change the port with `SATURN_PORT=9000 docker compose up -d`.
- All state persists in **`~/.saturn`** on your machine (mounted into the
  container at `/data`). Delete that folder to reset everything.
- Logs: `docker compose logs -f` · Stop: `docker compose down`.

That's it. Both you (in the browser) and your agent (via the API/CLI) now talk
to the same board.

## Run on any machine from a published image

Once the image is published (see below), a fresh machine needs **no source code**
— just Docker and one reference:

```bash
docker run -d -p 8080:8080 -v "$HOME/.saturn:/data" ghcr.io/<your-username>/saturn:latest
# or, with the included compose file:
SATURN_IMAGE=ghcr.io/<your-username>/saturn:latest docker compose -f docker-compose.pull.yml up -d
```

**Publishing the image** (one-time):
- **Automatic (recommended):** push this repo to GitHub. The workflow in
  `.github/workflows/docker-publish.yml` builds and pushes a multi-arch image to
  `ghcr.io/<your-username>/saturn:latest` using the built-in `GITHUB_TOKEN` — no
  secrets to set up. Make the package public once in GitHub → Packages → Settings.
- **Manual:** `docker login ghcr.io`, then
  `SATURN_IMAGE=ghcr.io/<your-username>/saturn ./scripts/publish.sh`. Works with
  Docker Hub too (`SATURN_IMAGE=<dockerhub-user>/saturn`).

## Built-in documentation for agents

The running server hosts everything an agent needs at
**`http://localhost:8080/documentation`** — the workflow, how to set up a
monitoring loop in Claude Code / Cursor / a plain terminal, the CLI, and the full
REST reference. A machine-readable OpenAPI spec is at `/api/openapi.json`. So an
agent can be handed just the running container and get started.

## Projects

Tickets are grouped into **projects** (sections on the board). There's always a
built-in **Inbox**; create more with **+ Project**, filter the board by project,
and move a ticket between projects from the dropdown in its row. Deleting a
project moves its tickets back to the Inbox — nothing is orphaned.

## Quick start (local dev, no Docker)

Requires Node 18+.

```bash
npm run install:all   # installs root, server, and web deps
npm run dev           # server on :8080, web dev server on :5173
```

Open http://localhost:5173 (the Vite dev server proxies the API to `:8080`).

To run the production build locally:

```bash
npm run build && npm start   # serves UI + API together on :8080
```

---

## Pointing an agent at it

The short version — give your agent this instruction:

> Read `AGENTS.md` in the Saturn repo. Then monitor the Saturn board at
> `http://localhost:8080`: repeatedly pick up the next open ticket, do the work,
> and report back with artifacts. Keep going until no tickets are open.

There's a dependency-free CLI at `scripts/saturn.mjs` that wraps the API:

```bash
node scripts/saturn.mjs next --claim          # grab the next open ticket
node scripts/saturn.mjs progress <id> --body "Looking into it…"
node scripts/saturn.mjs report <id> --body "Fixed. PR attached." \
     --link https://github.com/org/repo/pull/42 --file ./after.png
```

Full agent workflow and API details: **[AGENTS.md](./AGENTS.md)** ·
REST reference: **[docs/API.md](./docs/API.md)** ·
Design & how to extend: **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**.

---

## How it's built

| Layer      | Tech                                             |
| ---------- | ------------------------------------------------ |
| Frontend   | React 18 + TypeScript, Vite, TanStack Query      |
| Backend    | Node + TypeScript, Express                       |
| Storage    | A single inspectable JSON file (`~/.saturn/db.json`) + artifact files |
| Packaging  | One multi-stage Docker image, one port           |

The board auto-refreshes every few seconds, so agent activity appears live —
you literally watch the ball move across each row.

## Ticket lifecycle

| Status         | Meaning                                    | Who acts next |
| -------------- | ------------------------------------------ | ------------- |
| `open`         | Ready to be picked up                      | Agent         |
| `in_progress`  | An agent has claimed it and is working     | Agent         |
| `waiting_user` | Agent responded; needs your review         | You           |
| `done`         | Closed                                     | —             |

Posting user feedback on a `waiting_user` ticket automatically flips it back to
`open`. An agent's `report` automatically flips it to `waiting_user`. Closing is
explicit (`done`).

## License

MIT — see [LICENSE](./LICENSE).
