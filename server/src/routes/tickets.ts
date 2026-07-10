import crypto from 'crypto';
import { Router } from 'express';
import { store } from '../store';
import type { Artifact, Author, EntryKind, TicketStatus } from '../types';

export const ticketsRouter = Router();

const STATUSES: TicketStatus[] = ['open', 'in_progress', 'waiting_user', 'done'];
const KINDS: EntryKind[] = ['issue', 'progress', 'report', 'feedback', 'note'];
const AUTHORS: Author[] = ['user', 'agent'];

function asArtifacts(input: unknown): Artifact[] {
  if (!Array.isArray(input)) return [];
  // Trust the descriptors returned by the upload endpoint; just coerce shape.
  return input
    .filter((a) => a && typeof a === 'object' && typeof (a as any).url === 'string')
    .map((a: any) => ({
      id: String(a.id ?? crypto.randomUUID()),
      type: a.type === 'image' || a.type === 'link' ? a.type : 'file',
      name: String(a.name ?? a.url),
      url: String(a.url),
      mime: a.mime ? String(a.mime) : undefined,
      size: typeof a.size === 'number' ? a.size : undefined,
      createdAt: String(a.createdAt ?? new Date().toISOString()),
    }));
}

// GET /api/tickets?status=open&available=true&projectId=<id>
ticketsRouter.get('/', (req, res) => {
  const status = req.query.status as TicketStatus | undefined;
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: `invalid status: ${status}` });
  }
  const available = req.query.available === 'true';
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
  res.json({ tickets: store.listTickets({ status, available, projectId }) });
});

// GET /api/tickets/:id
ticketsRouter.get('/:id', (req, res) => {
  const ticket = store.getTicket(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'ticket not found' });
  res.json({ ticket });
});

// POST /api/tickets  { title, body, artifacts?, labels?, author?, authorId? }
ticketsRouter.post('/', (req, res) => {
  const { title, body, labels, author, authorId, projectId } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  const ticket = store.createTicket({
    title,
    body: typeof body === 'string' ? body : '',
    author: AUTHORS.includes(author) ? author : 'user',
    authorId: typeof authorId === 'string' ? authorId : undefined,
    artifacts: asArtifacts(req.body?.artifacts),
    labels: Array.isArray(labels) ? labels.map(String) : [],
    projectId: typeof projectId === 'string' ? projectId : undefined,
  });
  res.status(201).json({ ticket });
});

// PATCH /api/tickets/:id  { title?, labels?, projectId? }
ticketsRouter.patch('/:id', (req, res) => {
  const { title, labels, projectId } = req.body ?? {};
  const ticket = store.updateTicket(req.params.id, {
    title: typeof title === 'string' ? title : undefined,
    labels: Array.isArray(labels) ? labels.map(String) : undefined,
    projectId: typeof projectId === 'string' ? projectId : undefined,
  });
  if (!ticket) return res.status(404).json({ error: 'ticket not found' });
  res.json({ ticket });
});

// DELETE /api/tickets/:id
ticketsRouter.delete('/:id', (req, res) => {
  const ok = store.deleteTicket(req.params.id);
  if (!ok) return res.status(404).json({ error: 'ticket not found' });
  res.status(204).end();
});

// POST /api/tickets/:id/entries
// { author, kind, body, artifacts?, authorId?, status? }
ticketsRouter.post('/:id/entries', (req, res) => {
  const { author, kind, body, authorId, status } = req.body ?? {};
  if (!AUTHORS.includes(author)) {
    return res.status(400).json({ error: `author must be one of ${AUTHORS.join(', ')}` });
  }
  if (!KINDS.includes(kind)) {
    return res.status(400).json({ error: `kind must be one of ${KINDS.join(', ')}` });
  }
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: `invalid status: ${status}` });
  }
  const result = store.addEntry(req.params.id, {
    author,
    authorId: typeof authorId === 'string' ? authorId : undefined,
    kind,
    body: typeof body === 'string' ? body : '',
    artifacts: asArtifacts(req.body?.artifacts),
    status,
  });
  if (!result) return res.status(404).json({ error: 'ticket not found' });
  res.status(201).json(result);
});

// POST /api/tickets/:id/status  { status }
ticketsRouter.post('/:id/status', (req, res) => {
  const { status } = req.body ?? {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
  }
  const ticket = store.setStatus(req.params.id, status);
  if (!ticket) return res.status(404).json({ error: 'ticket not found' });
  res.json({ ticket });
});

// POST /api/tickets/:id/claim  { agentId }
ticketsRouter.post('/:id/claim', (req, res) => {
  const agentId = String(req.body?.agentId ?? '').trim();
  if (!agentId) return res.status(400).json({ error: 'agentId is required' });
  const result = store.claim(req.params.id, agentId);
  if (!result) return res.status(404).json({ error: 'ticket not found' });
  if (result.conflict) {
    return res.status(409).json({ error: 'ticket is already claimed by another agent' });
  }
  res.json({ ticket: result.ticket });
});

// POST /api/tickets/:id/heartbeat  { agentId }
ticketsRouter.post('/:id/heartbeat', (req, res) => {
  const agentId = String(req.body?.agentId ?? '').trim();
  if (!agentId) return res.status(400).json({ error: 'agentId is required' });
  const result = store.heartbeat(req.params.id, agentId);
  if (!result) return res.status(404).json({ error: 'ticket not found' });
  if (result.conflict) return res.status(409).json({ error: 'you do not hold this lock' });
  res.json({ ticket: result.ticket });
});

// POST /api/tickets/:id/release  { agentId }
ticketsRouter.post('/:id/release', (req, res) => {
  const agentId = String(req.body?.agentId ?? '').trim();
  if (!agentId) return res.status(400).json({ error: 'agentId is required' });
  const ticket = store.release(req.params.id, agentId);
  if (!ticket) return res.status(404).json({ error: 'ticket not found' });
  res.json({ ticket });
});
