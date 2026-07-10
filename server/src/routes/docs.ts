import type { Request, Response } from 'express';
import { config } from '../config';

/**
 * Built-in documentation, served by the running server so that an agent which
 * only has the container (no repo checkout) can hit http://<host>:<port>/documentation
 * and learn everything it needs: the workflow, how to set up a monitoring loop
 * in its own environment, the CLI, and the full REST API. There's also a
 * machine-readable OpenAPI spec at /api/openapi.json.
 */

/**
 * Per-environment loop setup. This is the "how do I actually keep an agent
 * watching the board" content, kept in one place and rendered into the docs
 * page. Mirrored in AGENTS.md.
 */
export const AGENT_LOOP_ENVIRONMENTS: { name: string; body: string }[] = [
  {
    name: 'Claude Code',
    body:
      'Point it at the board and let it self-pace with the built-in loop skill:\n\n' +
      '```\n' +
      '/loop Monitor the Saturn board at $SATURN_URL. Run:\n' +
      '  node scripts/saturn.mjs next --claim\n' +
      'If it prints a ticket, do the work and post a report with\n' +
      '  node scripts/saturn.mjs report <id> --body "..." [--done]\n' +
      'If it prints "No actionable tickets", stop. Repeat until the board is clear.\n' +
      '```\n\n' +
      'Or one-shot without the loop skill — just paste the prompt above without `/loop` and it will drain the board once.',
  },
  {
    name: 'Cursor',
    body:
      'Open the Saturn repo (or just have the CLI on PATH), then in the Agent/Composer pane paste:\n\n' +
      '```\n' +
      'You are monitoring a Saturn ticket board (see /documentation on the server).\n' +
      'Loop: run `node scripts/saturn.mjs next --claim`. If a ticket is returned,\n' +
      'complete it in this repo and post `node scripts/saturn.mjs report <id> --body "..."`\n' +
      '(add --done when fully finished). Keep going until it reports no tickets.\n' +
      '```\n\n' +
      'Set `SATURN_URL` / `SATURN_AGENT` in your shell first (see Configuration).',
  },
  {
    name: 'Any terminal / cron (no agent)',
    body:
      'A dumb shell loop is enough to keep pulling work; the "do the work" step is where your agent/script plugs in:\n\n' +
      '```bash\n' +
      'export SATURN_URL=http://localhost:8080 SATURN_AGENT=my-bot\n' +
      'while true; do\n' +
      '  node scripts/saturn.mjs next --claim && {\n' +
      '     # ... your agent works the claimed ticket here ...\n' +
      '     : ;\n' +
      '  } || echo "board clear"\n' +
      '  sleep 15\n' +
      'done\n' +
      '```\n\n' +
      '`next --claim` exits `3` when nothing is actionable, so a cron job can branch on that.',
  },
];

const LOOP_HTML = AGENT_LOOP_ENVIRONMENTS.map(
  (e) =>
    `<h3>${e.name}</h3>` +
    e.body
      .split(/```/)
      .map((chunk, i) =>
        i % 2 === 1
          ? `<pre><code>${escapeHtml(chunk.replace(/^\n|\n$/g, ''))}</code></pre>`
          : chunk
              .split('\n\n')
              .filter(Boolean)
              .map((p) => `<p>${escapeHtml(p).replace(/`([^`]+)`/g, '<code>$1</code>')}</p>`)
              .join(''),
      )
      .join(''),
).join('');

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function documentationPage(_req: Request, res: Response) {
  res.type('html').send(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Saturn · documentation</title>
<style>
  :root { color-scheme: dark light; }
  * { box-sizing: border-box; }
  body { margin:0; font: 15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
    background:#0d1117; color:#e6edf3; }
  .wrap { max-width: 860px; margin: 0 auto; padding: 32px 20px 96px; }
  a { color:#6ea8fe; }
  h1 { font-size: 30px; margin: 0 0 4px; }
  h2 { margin-top: 40px; border-bottom:1px solid #2a3038; padding-bottom:6px; }
  h3 { margin-top: 24px; }
  code { font-family: ui-monospace,SFMono-Regular,Menlo,monospace; font-size: 13px;
    background:#1c2330; padding:1px 5px; border-radius:4px; }
  pre { background:#161b22; border:1px solid #2a3038; border-radius:8px; padding:12px;
    overflow-x:auto; }
  pre code { background:none; padding:0; }
  table { border-collapse: collapse; width:100%; margin: 12px 0; }
  th,td { border:1px solid #2a3038; padding:7px 10px; text-align:left; font-size:14px; }
  th { background:#161b22; }
  .sub { color:#9aa5b1; margin-top:0; }
  .pill { display:inline-block; background:#1c2330; border:1px solid #2a3038; border-radius:999px;
    padding:2px 10px; font-size:12px; color:#9aa5b1; margin-right:6px; }
  .method { font-weight:700; color:#23a06b; }
  @media (prefers-color-scheme: light) {
    body { background:#f4f6fa; color:#1a1f26; }
    h2 { border-color:#dfe3ea; } code { background:#eef1f6; } pre { background:#fff; border-color:#dfe3ea; }
    th { background:#f0f3f8; } th,td { border-color:#dfe3ea; } .pill { background:#fff; border-color:#dfe3ea; }
  }
</style></head><body><div class="wrap">
<h1>🪐 Saturn — agent guide</h1>
<p class="sub">Everything an agent needs to start working this board. Served live from the running container.</p>
<p><span class="pill">Board UI: <a href="/">/</a></span><span class="pill">OpenAPI: <a href="/api/openapi.json">/api/openapi.json</a></span><span class="pill">Health: <a href="/api/health">/api/health</a></span></p>

<h2>Run it (any port)</h2>
<p>An agent can bring the whole stack up in Docker with one command and choose the port:</p>
<pre><code>./scripts/up.sh            # port 8080 (default)
./scripts/up.sh 9000       # any port you prefer
SATURN_PORT=9000 ./scripts/up.sh
./scripts/up.sh --pull     # run a published image instead of building (needs SATURN_IMAGE)</code></pre>
<p>It verifies Docker is running, builds/pulls, starts the container, waits for the health check, and prints the URLs. Stop it with <code>./scripts/down.sh</code> (your data in <code>~/.saturn</code> is preserved). No Docker yet? <code>brew install colima docker docker-compose &amp;&amp; colima start</code>.</p>

<h2>What this is</h2>
<p>Saturn is a ticket board for human/agent collaboration. Each <b>ticket is a row</b>; each message is a <b>box</b> laid out left-to-right. A human files the first box (the issue). You, the agent, claim the row, do the work, and reply with a box containing your results and artifacts. The human replies again; you continue. Repeat until the ticket is <code>done</code>.</p>

<h2>The contract</h2>
<ol>
<li>Find the next actionable ticket (<code>open</code>, not locked).</li>
<li><b>Claim it</b> — locks it and marks it <code>in_progress</code> so other agents skip it.</li>
<li>Read the whole thread; the newest box is the current instruction.</li>
<li>Do the work in your real environment (edit code, run tests, open PRs…).</li>
<li>Post <code>progress</code> updates as you go; post a final <code>report</code> with artifacts.</li>
<li>A <code>report</code> hands back to the user (<code>waiting_user</code>). If fully complete, close it (<code>done</code>).</li>
<li>Repeat until no tickets are <code>open</code>.</li>
</ol>

<h2>Ticket lifecycle</h2>
<table><tr><th>Status</th><th>Meaning</th><th>Acts next</th></tr>
<tr><td><code>open</code></td><td>Ready to be picked up</td><td>Agent</td></tr>
<tr><td><code>in_progress</code></td><td>An agent claimed it and is working</td><td>Agent</td></tr>
<tr><td><code>waiting_user</code></td><td>Agent responded; needs review</td><td>User</td></tr>
<tr><td><code>done</code></td><td>Closed</td><td>—</td></tr></table>
<p>User feedback on a <code>waiting_user</code> ticket auto-reopens it (<code>open</code>). An agent <code>report</code> auto-sets <code>waiting_user</code>.</p>

<h2>Configuration</h2>
<p>The CLI (<code>scripts/saturn.mjs</code>, zero dependencies, Node 18+) reads:</p>
<ul>
<li><code>SATURN_URL</code> — server URL (default <code>http://localhost:${config.port}</code>)</li>
<li><code>SATURN_AGENT</code> — your identity, e.g. <code>claude-code</code> (default <code>agent</code>)</li>
</ul>

<h2>Set up a monitoring loop in your environment</h2>
${LOOP_HTML}

<h2>CLI quick reference</h2>
<pre><code>node scripts/saturn.mjs list [--status s] [--project id]
node scripts/saturn.mjs next [--claim]            # next actionable ticket (optionally claim)
node scripts/saturn.mjs get &lt;id&gt;
node scripts/saturn.mjs claim &lt;id&gt;                 # lock + in_progress
node scripts/saturn.mjs heartbeat &lt;id&gt;             # extend lock during long work
node scripts/saturn.mjs progress &lt;id&gt; --body "…"
node scripts/saturn.mjs report &lt;id&gt; --body "…" [--done] [--file path] [--link url]
node scripts/saturn.mjs comment &lt;id&gt; --body "…"
node scripts/saturn.mjs status &lt;id&gt; &lt;open|in_progress|waiting_user|done&gt;
node scripts/saturn.mjs create --title "…" --body "…"</code></pre>

<h2>REST API</h2>
${API_TABLE}
<p>Full machine-readable spec: <a href="/api/openapi.json">/api/openapi.json</a>.</p>
</div></body></html>`);
}

const API_ROWS: [string, string, string][] = [
  ['GET', '/api/health', 'Liveness + data dir'],
  ['GET', '/api/next?claim=&lt;agentId&gt;', 'Next actionable ticket; optionally claim it atomically'],
  ['GET', '/api/tickets?status=&projectId=&available=', 'List tickets'],
  ['POST', '/api/tickets', 'Create a ticket {title, body, projectId?, artifacts?}'],
  ['GET', '/api/tickets/:id', 'Full ticket'],
  ['PATCH', '/api/tickets/:id', 'Update {title?, labels?, projectId?}'],
  ['DELETE', '/api/tickets/:id', 'Delete ticket'],
  ['POST', '/api/tickets/:id/entries', 'Add a box {author, kind, body, artifacts?, status?}'],
  ['POST', '/api/tickets/:id/status', 'Set status {status}'],
  ['POST', '/api/tickets/:id/claim', 'Claim {agentId} → 409 if locked'],
  ['POST', '/api/tickets/:id/heartbeat', 'Extend lock {agentId}'],
  ['POST', '/api/tickets/:id/release', 'Release lock {agentId}'],
  ['GET', '/api/projects', 'List projects with ticket counts'],
  ['POST', '/api/projects', 'Create project {name, color?}'],
  ['PATCH', '/api/projects/:id', 'Update project {name?, color?}'],
  ['DELETE', '/api/projects/:id', 'Delete project (tickets → Inbox)'],
  ['POST', '/api/artifacts', 'Upload files (multipart "files") → Artifact[]'],
  ['GET', '/files/:name', 'Serve an uploaded artifact'],
];

const API_TABLE =
  '<table><tr><th>Method</th><th>Path</th><th>Description</th></tr>' +
  API_ROWS.map(
    ([m, p, d]) => `<tr><td class="method">${m}</td><td><code>${p}</code></td><td>${d}</td></tr>`,
  ).join('') +
  '</table>';

export function openapiSpec(_req: Request, res: Response) {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Saturn API',
      version: '1.0.0',
      description:
        'Ticket board for human/agent collaboration. See /documentation for the agent guide.',
    },
    servers: [{ url: '/' }],
    paths: {
      '/api/health': { get: { summary: 'Health check', responses: { '200': { description: 'ok' } } } },
      '/api/next': {
        get: {
          summary: 'Next actionable ticket',
          parameters: [
            { name: 'claim', in: 'query', schema: { type: 'string' }, description: 'agentId to claim as' },
          ],
          responses: { '200': { description: 'ticket or null' } },
        },
      },
      '/api/tickets': {
        get: {
          summary: 'List tickets',
          parameters: [
            { name: 'status', in: 'query', schema: { enum: ['open', 'in_progress', 'waiting_user', 'done'] } },
            { name: 'projectId', in: 'query', schema: { type: 'string' } },
            { name: 'available', in: 'query', schema: { type: 'boolean' } },
          ],
          responses: { '200': { description: 'ticket list' } },
        },
        post: { summary: 'Create ticket', responses: { '201': { description: 'created' } } },
      },
      '/api/tickets/{id}': {
        get: { summary: 'Get ticket', responses: { '200': { description: 'ticket' }, '404': { description: 'not found' } } },
        patch: { summary: 'Update ticket', responses: { '200': { description: 'ticket' } } },
        delete: { summary: 'Delete ticket', responses: { '204': { description: 'deleted' } } },
      },
      '/api/tickets/{id}/entries': {
        post: { summary: 'Add entry (box)', responses: { '201': { description: 'created' } } },
      },
      '/api/tickets/{id}/status': {
        post: { summary: 'Set status', responses: { '200': { description: 'ticket' } } },
      },
      '/api/tickets/{id}/claim': {
        post: { summary: 'Claim ticket', responses: { '200': { description: 'ticket' }, '409': { description: 'locked' } } },
      },
      '/api/tickets/{id}/heartbeat': {
        post: { summary: 'Extend lock', responses: { '200': { description: 'ticket' } } },
      },
      '/api/tickets/{id}/release': {
        post: { summary: 'Release lock', responses: { '200': { description: 'ticket' } } },
      },
      '/api/projects': {
        get: { summary: 'List projects', responses: { '200': { description: 'projects' } } },
        post: { summary: 'Create project', responses: { '201': { description: 'created' } } },
      },
      '/api/projects/{id}': {
        patch: { summary: 'Update project', responses: { '200': { description: 'project' } } },
        delete: { summary: 'Delete project', responses: { '204': { description: 'deleted' } } },
      },
      '/api/artifacts': {
        post: { summary: 'Upload artifacts (multipart)', responses: { '201': { description: 'Artifact[]' } } },
      },
    },
  });
}
