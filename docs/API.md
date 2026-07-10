# Saturn REST API

Base URL: `http://localhost:8080` (or whatever port you launched on).
All request/response bodies are JSON unless noted. No auth (Saturn is designed
to run locally / on a trusted network).

## Data shapes

```ts
type TicketStatus = 'open' | 'in_progress' | 'waiting_user' | 'done';
type Author       = 'user' | 'agent';
type EntryKind    = 'issue' | 'progress' | 'report' | 'feedback' | 'note';
type ArtifactType = 'image' | 'file' | 'link';

interface Artifact { id; type: ArtifactType; name; url; mime?; size?; createdAt }
interface Entry    { id; ticketId; author: Author; authorId?; kind: EntryKind; body; artifacts: Artifact[]; createdAt }
interface Lock     { agentId; acquiredAt; expiresAt }
interface Ticket   { id; title; status: TicketStatus; labels: string[]; lock: Lock|null; entries: Entry[]; createdAt; updatedAt }
```

## Endpoints

### `GET /api/health`
Liveness + basic info. `{ ok, service, dataDir, time }`.

### `GET /api/next?claim=<agentId>`
The agent's "what's next?" helper. Returns the oldest actionable ticket (`open`
and not actively locked).
- Without `claim`: `{ ticket, claimed: false }` (or `{ ticket: null }`).
- With `claim=<agentId>`: atomically claims it — `{ ticket, claimed: true }`.

### `GET /api/tickets?status=<s>&available=true`
List tickets, newest-updated first.
- `status` — filter by one status.
- `available=true` — only `open`, unlocked tickets (agent's work queue).
Returns `{ tickets: Ticket[] }`.

### `GET /api/tickets/:id`
`{ ticket }` or `404`.

### `POST /api/tickets`
Create a ticket (and its first `issue` box).
```json
{ "title": "string (required)", "body": "markdown", "artifacts": [Artifact], "labels": ["..."] }
```
→ `201 { ticket }`.

### `PATCH /api/tickets/:id`
Update `{ title?, labels? }` → `{ ticket }`.

### `DELETE /api/tickets/:id`
→ `204`.

### `POST /api/tickets/:id/entries`
Append a box.
```json
{
  "author": "user | agent",
  "kind": "issue | progress | report | feedback | note",
  "body": "markdown",
  "authorId": "optional string",
  "artifacts": [Artifact],
  "status": "optional TicketStatus override"
}
```
→ `201 { ticket, entry }`.

**Automatic status transitions** (unless you pass an explicit `status`):
- `author=user`, ticket was `waiting_user` → becomes `open`.
- `author=agent`, `kind=report` → becomes `waiting_user`.
- Any transition to `open` / `waiting_user` / `done` releases the current lock.

### `POST /api/tickets/:id/status`
`{ "status": TicketStatus }` → `{ ticket }`. Setting anything other than
`in_progress` clears the lock.

### `POST /api/tickets/:id/claim`
`{ "agentId": "string" }` → `{ ticket }` (now `in_progress`, locked) or `409` if
another agent holds an active lock.

### `POST /api/tickets/:id/heartbeat`
`{ "agentId": "string" }` → extends your lock. `409` if you don't hold it.

### `POST /api/tickets/:id/release`
`{ "agentId": "string" }` → drops your lock; an `in_progress` ticket reverts to
`open`.

### `POST /api/artifacts`
`multipart/form-data` with one or more `files` fields. Uploads are stored under
`$DATA_DIR/artifacts` and served at `/files/<name>`.
→ `201 { artifacts: Artifact[] }`. Attach the returned descriptors to an entry.

### `GET /files/:name`
Serves an uploaded artifact.

## Status codes

`200` ok · `201` created · `204` deleted · `400` bad input · `404` not found ·
`409` lock conflict.
