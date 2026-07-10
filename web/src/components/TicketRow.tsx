import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Artifact, Project, Ticket } from '../lib/types';
import { relativeTime, STATUS_META } from '../lib/format';
import { EntryCard } from './EntryCard';
import { Composer } from './Composer';

export function TicketRow({
  ticket,
  projects,
  projectsById,
}: {
  ticket: Ticket;
  projects: Project[];
  projectsById: Record<string, Project>;
}) {
  const qc = useQueryClient();
  const [replying, setReplying] = useState(false);
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['tickets'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
  };

  const addEntry = useMutation({
    mutationFn: (input: { body: string; artifacts: Artifact[] }) =>
      api.addEntry(ticket.id, {
        author: 'user',
        kind: 'feedback',
        body: input.body,
        artifacts: input.artifacts,
      }),
    onSuccess: () => {
      setReplying(false);
      invalidate();
    },
  });

  const setStatus = useMutation({
    mutationFn: (status: Ticket['status']) => api.setStatus(ticket.id, status),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: () => api.deleteTicket(ticket.id),
    onSuccess: invalidate,
  });

  const move = useMutation({
    mutationFn: (projectId: string) => api.moveTicket(ticket.id, projectId),
    onSuccess: invalidate,
  });

  const meta = STATUS_META[ticket.status];
  const project = projectsById[ticket.projectId];
  const lockActive = ticket.lock && new Date(ticket.lock.expiresAt).getTime() > Date.now();

  return (
    <section className={`row status-${ticket.status}`}>
      <div className="row-meta">
        <div className="row-title" title={ticket.title}>
          {ticket.title}
        </div>
        <span className={`badge badge-${ticket.status}`} title={meta.hint}>
          {meta.label}
        </span>
        {lockActive && (
          <span className="row-lock" title={`Locked until ${new Date(ticket.lock!.expiresAt).toLocaleTimeString()}`}>
            🔒 {ticket.lock!.agentId}
          </span>
        )}
        <label className="row-project" title="Move to project">
          {project && <span className="project-dot" style={{ background: project.color }} />}
          <select
            value={ticket.projectId}
            onChange={(e) => move.mutate(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <div className="row-updated">updated {relativeTime(ticket.updatedAt)}</div>
        <div className="row-meta-actions">
          {ticket.status !== 'done' ? (
            <button className="btn tiny ghost" onClick={() => setStatus.mutate('done')}>
              Close
            </button>
          ) : (
            <button className="btn tiny ghost" onClick={() => setStatus.mutate('open')}>
              Reopen
            </button>
          )}
          <button
            className="btn tiny ghost danger"
            onClick={() => {
              if (confirm(`Delete ticket "${ticket.title}"? This cannot be undone.`)) {
                remove.mutate();
              }
            }}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="row-track">
        {ticket.entries.map((entry, i) => (
          <div className="track-item" key={entry.id}>
            {i > 0 && <div className="connector" aria-hidden />}
            <EntryCard entry={entry} />
          </div>
        ))}

        <div className="track-item track-add">
          {ticket.entries.length > 0 && <div className="connector" aria-hidden />}
          {replying ? (
            <div className="add-box">
              <Composer
                autoFocus
                submitLabel="Send to agent"
                placeholder="Your feedback / new direction… (paste screenshots too)"
                busy={addEntry.isPending}
                onCancel={() => setReplying(false)}
                onSubmit={async (body, artifacts) => {
                  await addEntry.mutateAsync({ body, artifacts });
                }}
              />
            </div>
          ) : (
            <button className="add-btn" onClick={() => setReplying(true)}>
              <span className="add-plus">+</span>
              <span>Add reply</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
