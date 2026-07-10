import { Router } from 'express';
import { store } from '../store';
import { DEFAULT_PROJECT_ID } from '../types';

export const projectsRouter = Router();

// GET /api/projects  → list projects, each with a live ticket count.
projectsRouter.get('/', (_req, res) => {
  const tickets = store.listTickets();
  const projects = store.listProjects().map((p) => ({
    ...p,
    ticketCount: tickets.filter((t) => t.projectId === p.id).length,
    openCount: tickets.filter((t) => t.projectId === p.id && t.status !== 'done').length,
  }));
  res.json({ projects });
});

// POST /api/projects  { name, color? }
projectsRouter.post('/', (req, res) => {
  const { name, color } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'name is required' });
  }
  const project = store.createProject({ name, color: typeof color === 'string' ? color : undefined });
  res.status(201).json({ project });
});

// PATCH /api/projects/:id  { name?, color? }
projectsRouter.patch('/:id', (req, res) => {
  const { name, color } = req.body ?? {};
  const project = store.updateProject(req.params.id, {
    name: typeof name === 'string' ? name : undefined,
    color: typeof color === 'string' ? color : undefined,
  });
  if (!project) return res.status(404).json({ error: 'project not found' });
  res.json({ project });
});

// DELETE /api/projects/:id  → tickets move to the Inbox. Inbox itself is permanent.
projectsRouter.delete('/:id', (req, res) => {
  if (req.params.id === DEFAULT_PROJECT_ID) {
    return res.status(400).json({ error: 'the Inbox project cannot be deleted' });
  }
  const ok = store.deleteProject(req.params.id);
  if (!ok) return res.status(404).json({ error: 'project not found' });
  res.status(204).end();
});
