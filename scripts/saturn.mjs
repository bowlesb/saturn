#!/usr/bin/env node
/**
 * saturn — a tiny, dependency-free CLI for interacting with a running Saturn
 * server. Intended for coding agents (and humans) to work tickets from a shell.
 *
 * Requires Node 18+ (uses global fetch / FormData / Blob).
 *
 * Configure the target server with SATURN_URL (default http://localhost:8080)
 * and your agent identity with SATURN_AGENT (default "agent").
 *
 * Examples:
 *   node scripts/saturn.mjs list
 *   node scripts/saturn.mjs next --claim
 *   node scripts/saturn.mjs progress <id> --body "Investigating…"
 *   node scripts/saturn.mjs report <id> --body "Done. Opened PR." \
 *        --link https://github.com/org/repo/pull/42 --file ./screenshot.png
 *   node scripts/saturn.mjs report <id> --body "All tests pass" --done
 *   node scripts/saturn.mjs comment <id> --body "Quick note"
 */

import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const BASE = (process.env.SATURN_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const AGENT = process.env.SATURN_AGENT ?? 'agent';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true; // boolean flag
      } else {
        // Allow repeated flags (e.g. multiple --file) to accumulate.
        if (flags[key] === undefined) flags[key] = next;
        else if (Array.isArray(flags[key])) flags[key].push(next);
        else flags[key] = [flags[key], next];
        i++;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function asList(v) {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

async function req(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(data.error ?? `${res.status} ${res.statusText}`);
  return data;
}

async function uploadArtifacts(flags) {
  const artifacts = [];

  // Files → multipart upload to the server.
  const files = asList(flags.file);
  if (files.length > 0) {
    const form = new FormData();
    for (const f of files) {
      const buf = await readFile(f);
      form.append('files', new Blob([buf]), basename(f));
    }
    const res = await fetch(`${BASE}/api/artifacts`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'upload failed');
    artifacts.push(...data.artifacts);
  }

  // Links → attached as-is.
  for (const url of asList(flags.link)) {
    artifacts.push({
      type: 'link',
      name: url,
      url,
      createdAt: new Date().toISOString(),
    });
  }

  return artifacts;
}

function fmtTicket(t) {
  const lock = t.lock ? ` 🔒${t.lock.agentId}` : '';
  return `${t.id}  [${t.status}]${lock}  ${t.title}  (${t.entries.length} boxes)`;
}

async function main() {
  const [, , cmd, ...rest] = process.argv;
  const { positional, flags } = parseArgs(rest);
  const id = positional[0];

  switch (cmd) {
    case 'list': {
      const status = flags.status ? `?status=${flags.status}` : '';
      const { tickets } = await req('GET', `/api/tickets${status}`);
      tickets.forEach((t) => console.log(fmtTicket(t)));
      if (tickets.length === 0) console.log('(no tickets)');
      break;
    }

    case 'next': {
      const claim = flags.claim ? `?claim=${encodeURIComponent(AGENT)}` : '';
      const { ticket, claimed } = await req('GET', `/api/next${claim}`);
      if (!ticket) {
        console.log('No actionable tickets.');
        process.exitCode = 3; // agents can branch on this
        break;
      }
      console.log(claimed ? `Claimed: ${fmtTicket(ticket)}` : fmtTicket(ticket));
      console.log(JSON.stringify(ticket, null, 2));
      break;
    }

    case 'get': {
      const { ticket } = await req('GET', `/api/tickets/${id}`);
      console.log(JSON.stringify(ticket, null, 2));
      break;
    }

    case 'claim': {
      const { ticket } = await req('POST', `/api/tickets/${id}/claim`, { agentId: AGENT });
      console.log(`Claimed ${fmtTicket(ticket)}`);
      break;
    }

    case 'heartbeat': {
      await req('POST', `/api/tickets/${id}/heartbeat`, { agentId: AGENT });
      console.log('Lock extended.');
      break;
    }

    case 'release': {
      await req('POST', `/api/tickets/${id}/release`, { agentId: AGENT });
      console.log('Released.');
      break;
    }

    case 'progress':
    case 'report':
    case 'comment': {
      const kind = cmd === 'comment' ? 'note' : cmd === 'report' ? 'report' : 'progress';
      const artifacts = await uploadArtifacts(flags);
      let status;
      if (flags.done) status = 'done';
      else if (flags.status) status = flags.status;
      // A `report` defaults to handing back to the user (server does this too).
      const { ticket } = await req('POST', `/api/tickets/${id}/entries`, {
        author: 'agent',
        authorId: AGENT,
        kind,
        body: typeof flags.body === 'string' ? flags.body : '',
        artifacts,
        status,
      });
      console.log(`Posted ${kind}. ${fmtTicket(ticket)}`);
      break;
    }

    case 'status': {
      const status = positional[1] ?? flags.status;
      const { ticket } = await req('POST', `/api/tickets/${id}/status`, { status });
      console.log(`Status → ${ticket.status}`);
      break;
    }

    case 'create': {
      const artifacts = await uploadArtifacts(flags);
      const { ticket } = await req('POST', '/api/tickets', {
        title: flags.title,
        body: typeof flags.body === 'string' ? flags.body : '',
        artifacts,
      });
      console.log(`Created ${fmtTicket(ticket)}`);
      break;
    }

    default:
      console.log(
        `saturn CLI — talks to ${BASE} as "${AGENT}"\n\n` +
          `Commands:\n` +
          `  list [--status <s>]              List tickets\n` +
          `  next [--claim]                   Show next actionable ticket (optionally claim it)\n` +
          `  get <id>                         Print full ticket JSON\n` +
          `  claim <id>                       Claim a ticket (locks it, sets in_progress)\n` +
          `  heartbeat <id>                   Extend your lock while working\n` +
          `  release <id>                     Release your lock\n` +
          `  progress <id> --body "…"         Post an interim update (stays in_progress)\n` +
          `  report <id> --body "…" [--done]  Post results; hands back to user (or --done to close)\n` +
          `      [--file path] [--link url]   Attach artifacts (repeatable)\n` +
          `  comment <id> --body "…"          Post a free-form note\n` +
          `  status <id> <open|in_progress|waiting_user|done>\n` +
          `  create --title "…" --body "…"    Create a ticket\n\n` +
          `Env: SATURN_URL (default http://localhost:8080), SATURN_AGENT (default "agent")`,
      );
      if (cmd) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
