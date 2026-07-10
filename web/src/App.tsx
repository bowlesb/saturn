import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './lib/api';
import type { Project, TicketStatus } from './lib/types';
import { STATUS_META } from './lib/format';
import { TicketRow } from './components/TicketRow';
import { NewTicketDialog } from './components/NewTicketDialog';

type Filter = 'all' | TicketStatus | 'active';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'all', label: 'All' },
  { key: 'open', label: STATUS_META.open.label },
  { key: 'in_progress', label: STATUS_META.in_progress.label },
  { key: 'waiting_user', label: STATUS_META.waiting_user.label },
  { key: 'done', label: STATUS_META.done.label },
];

export function App() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('active');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [creating, setCreating] = useState(false);

  const { data: tickets = [], isLoading, isError, error } = useQuery({
    queryKey: ['tickets'],
    queryFn: api.listTickets,
  });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.listProjects });

  const createProject = useMutation({
    mutationFn: (name: string) => api.createProject({ name }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      setProjectFilter(p.id);
    },
  });

  const statusCounts = useMemo(() => {
    const scoped =
      projectFilter === 'all' ? tickets : tickets.filter((t) => t.projectId === projectFilter);
    const c: Record<string, number> = { all: scoped.length, active: 0 };
    for (const t of scoped) {
      c[t.status] = (c[t.status] ?? 0) + 1;
      if (t.status !== 'done') c.active += 1;
    }
    return c;
  }, [tickets, projectFilter]);

  const visible = useMemo(() => {
    let v = tickets;
    if (projectFilter !== 'all') v = v.filter((t) => t.projectId === projectFilter);
    if (filter === 'active') v = v.filter((t) => t.status !== 'done');
    else if (filter !== 'all') v = v.filter((t) => t.status === filter);
    return v;
  }, [tickets, filter, projectFilter]);

  // Group visible tickets into sections by project (only when viewing "all").
  const sections = useMemo(() => {
    if (projectFilter !== 'all') {
      const p = projects.find((x) => x.id === projectFilter);
      return p ? [{ project: p, tickets: visible }] : [];
    }
    return projects
      .map((project) => ({ project, tickets: visible.filter((t) => t.projectId === project.id) }))
      .filter((s) => s.tickets.length > 0);
  }, [projects, visible, projectFilter]);

  const projectsById = useMemo(() => {
    const m: Record<string, Project> = {};
    for (const p of projects) m[p.id] = p;
    return m;
  }, [projects]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">🪐</span>
          <div>
            <h1>Saturn</h1>
            <p className="brand-sub">Ticket layer for you &amp; your agents</p>
          </div>
        </div>

        <nav className="filters">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              className={`filter ${filter === f.key ? 'active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {statusCounts[f.key] != null && (
                <span className="filter-count">{statusCounts[f.key]}</span>
              )}
            </button>
          ))}
        </nav>

        <a className="btn ghost docs-link" href="/documentation" target="_blank" rel="noreferrer">
          📖 Docs
        </a>
        <button className="btn primary new-ticket" onClick={() => setCreating(true)}>
          + New ticket
        </button>
      </header>

      <div className="project-bar">
        <button
          className={`project-pill ${projectFilter === 'all' ? 'active' : ''}`}
          onClick={() => setProjectFilter('all')}
        >
          All projects
          <span className="filter-count">{tickets.length}</span>
        </button>
        {projects.map((p) => (
          <button
            key={p.id}
            className={`project-pill ${projectFilter === p.id ? 'active' : ''}`}
            onClick={() => setProjectFilter(p.id)}
          >
            <span className="project-dot" style={{ background: p.color }} />
            {p.name}
            <span className="filter-count">{p.openCount ?? 0}</span>
          </button>
        ))}
        <button
          className="project-pill add"
          onClick={() => {
            const name = prompt('New project name:');
            if (name && name.trim()) createProject.mutate(name.trim());
          }}
        >
          + Project
        </button>
      </div>

      <main className="board">
        {isLoading && <div className="empty">Loading tickets…</div>}
        {isError && <div className="empty error">Failed to load: {(error as Error).message}</div>}
        {!isLoading && !isError && sections.length === 0 && (
          <div className="empty">
            <p>No tickets here yet.</p>
            <button className="btn primary" onClick={() => setCreating(true)}>
              Create your first ticket
            </button>
          </div>
        )}

        {sections.map(({ project, tickets: rows }) => (
          <section className="board-section" key={project.id}>
            {projectFilter === 'all' && (
              <div className="section-head">
                <span className="project-dot" style={{ background: project.color }} />
                <h2>{project.name}</h2>
                <span className="section-count">{rows.length}</span>
              </div>
            )}
            {rows.map((ticket) => (
              <TicketRow key={ticket.id} ticket={ticket} projects={projects} projectsById={projectsById} />
            ))}
          </section>
        ))}
      </main>

      {creating && (
        <NewTicketDialog
          projects={projects}
          defaultProjectId={projectFilter !== 'all' ? projectFilter : undefined}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
