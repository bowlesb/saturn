# Working Saturn as an agent

This file tells a coding agent (Claude Code or any other) how to **monitor the
Saturn board and work tickets end to end**. If you are an agent, read this whole
file, then start the loop in [The monitoring loop](#the-monitoring-loop).

Saturn is a board of **tickets** (rows). Each ticket is a thread of **entries**
(boxes) alternating between the user and you. Your job: pick up tickets that
need an agent, do the work, and report back with concrete artifacts — until
nothing is left open.

## TL;DR contract

1. Find the next actionable ticket (`open`, not locked).
2. **Claim it** — this locks it and marks it `in_progress` so other agents skip it.
3. Read the whole thread (all boxes) to understand the current ask.
4. Do the work in your real environment (edit code, run tests, open PRs…).
5. Post updates as you go (`progress`) and a final `report` with artifacts.
6. A `report` hands the ball back to the user (`waiting_user`). If the ticket is
   fully complete, close it (`done`) instead.
7. Repeat. Stop when there are no `open` tickets.

## Launching Saturn yourself (any port)

If Saturn isn't running yet, you can bring it up in Docker with one command and
pick the port:

```bash
./scripts/up.sh            # port 8080 (default)
./scripts/up.sh 9000       # your preferred port
SATURN_PORT=9000 ./scripts/up.sh
./scripts/up.sh --pull     # run a published image instead of building (needs SATURN_IMAGE)
```

It checks Docker is running, builds/pulls, starts the container, waits for the
health check, and prints the board + docs URLs. Stop with `./scripts/down.sh`
(data in `~/.saturn` is preserved). If Docker isn't installed:
`brew install colima docker docker-compose && colima start`.

Set `SATURN_URL` to match the port you chose so the CLI targets the right server.

## Configuration

- Server URL: `SATURN_URL` (default `http://localhost:8080`)
- Your identity: `SATURN_AGENT` (default `agent`) — use something recognizable
  like `claude-code` so the user can see who's working.

## Two ways to talk to Saturn

### Option A — the CLI (recommended)

`scripts/saturn.mjs` is dependency-free (Node 18+). Set your identity once:

```bash
export SATURN_URL=http://localhost:8080
export SATURN_AGENT=claude-code
```

```bash
node scripts/saturn.mjs next --claim               # claim the next open ticket
node scripts/saturn.mjs get <id>                   # full ticket JSON
node scripts/saturn.mjs progress <id> --body "…"   # interim update
node scripts/saturn.mjs heartbeat <id>             # extend your lock on long work
node scripts/saturn.mjs report <id> --body "Done." --link <url> --file <path>
node scripts/saturn.mjs report <id> --body "Shipped & verified." --done
node scripts/saturn.mjs list                       # see everything
```

`next --claim` prints the ticket JSON and claims it in one call. If there's
nothing to do it prints `No actionable tickets.` and exits with code `3`.

### Option B — raw HTTP

See [docs/API.md](./docs/API.md). Everything the CLI does is a plain REST call.

## The monitoring loop

Run this loop until told to stop or until there is no work:

```
loop:
  ticket = GET /api/next?claim=<you>        # atomically claim the next open ticket
  if ticket is null:
      wait ~15s and loop   (or stop, if you were asked to run once)

  read ticket.entries      # the newest box is the latest instruction
  work the task            # code, tests, PRs, screenshots — in your real env
  optionally POST progress entries as milestones land
  POST a report entry with artifacts:
      - if the task is fully done  -> status = "done"
      - if you need the user       -> (default) status = "waiting_user"
  loop
```

Notes:

- **Always claim before working.** Claiming locks the ticket for
  `SATURN_LOCK_TTL_MS` (default 15 min). If your work runs longer, send a
  `heartbeat` to extend the lock.
- **The latest box is the current instruction.** When a ticket returns to `open`
  it's usually because the user added `feedback` — read the last box to see what
  they want now. Continue the thread; don't restart from scratch.
- **A `report` is you handing back the ball.** After you post a report, the
  ticket becomes `waiting_user` and you should move on. Only mark `done` when the
  ticket needs nothing further.
- **If you can't finish** (blocked, need a decision, need credentials), post a
  `report` that clearly states what you need. That's a valid outcome — it puts
  the ball in the user's court.

## What to put in a report

Make reports concrete and reviewable. Attach artifacts liberally:

- **Links** (`--link`) — PRs, deploy previews, CI runs, dashboards.
- **Files** (`--file`) — screenshots (before/after), logs, test output, a short
  screen recording (`.gif`/`.mp4`), diffs.
- **Body** (markdown) — what you did, how you verified it, and any decisions or
  open questions. Use a checklist when there are sub-tasks.

Example:

```bash
node scripts/saturn.mjs report <id> \
  --body $'Implemented dark-mode toggle.\n\n- [x] Added toggle in header\n- [x] Persists to localStorage\n- [x] Unit tests pass (12/12)\n\nVerified in Chrome + Safari. Screenshot attached, PR linked.' \
  --link https://github.com/org/repo/pull/128 \
  --file ./artifacts/darkmode-after.png
```

## Etiquette / rules of the road

- Only work `open` tickets. Never touch a ticket locked by another agent.
- Don't close (`done`) a ticket the user asked a question on — answer with a
  `report` and let them close it, unless they said "just do it".
- Keep the user in the loop with `progress` boxes on long tasks; silence looks
  like a stall.
- Prefer small, verifiable steps. If a ticket is huge, report a plan first and
  ask whether to proceed.
- If `next` returns nothing, you're done — report that the board is clear.

## Setting up the loop in your environment

However you run, the core is the same: repeatedly call `next --claim`, work the
ticket it returns, post a `report`, and stop when it says the board is clear.
(This section is also served live at `http://<host>:<port>/documentation`.)

### Claude Code

```
/loop Monitor the Saturn board at $SATURN_URL. Run:
  node scripts/saturn.mjs next --claim
If it prints a ticket, do the work and post a report with
  node scripts/saturn.mjs report <id> --body "..." [--done]
If it prints "No actionable tickets", stop. Repeat until the board is clear.
```

Drop the `/loop` prefix to drain the board once instead of continuously.

### Cursor

Open the repo (or put the CLI on your PATH), set `SATURN_URL` / `SATURN_AGENT`,
and paste into the Agent/Composer pane:

```
You are monitoring a Saturn ticket board (see /documentation on the server).
Loop: run `node scripts/saturn.mjs next --claim`. If a ticket is returned,
complete it in this repo and post `node scripts/saturn.mjs report <id> --body "..."`
(add --done when fully finished). Keep going until it reports no tickets.
```

### Any terminal / cron (no agent framework)

```bash
export SATURN_URL=http://localhost:8080 SATURN_AGENT=my-bot
while true; do
  node scripts/saturn.mjs next --claim && {
     # ... your agent works the claimed ticket here ...
     : ;
  } || echo "board clear"
  sleep 15
done
```

`next --claim` exits `3` when nothing is actionable, so a cron job can branch on it.

## One-shot vs. continuous

- **Continuous monitoring:** loop forever, sleeping ~15s when idle. Good for a
  long-running "babysit the board" session.
- **Drain once:** loop while `next` returns a ticket; stop when it's empty. Good
  for "work everything that's open right now, then stop."

Ask the user which they want if it isn't clear; default to **drain once**.
