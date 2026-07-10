import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Artifact, Project } from '../lib/types';
import { DEFAULT_PROJECT_ID } from '../lib/types';
import { Composer } from './Composer';

export function NewTicketDialog({
  projects,
  defaultProjectId,
  onClose,
}: {
  projects: Project[];
  defaultProjectId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId ?? DEFAULT_PROJECT_ID);

  const create = useMutation({
    mutationFn: (input: { body: string; artifacts: Artifact[] }) =>
      api.createTicket({ title, body: input.body, artifacts: input.artifacts, projectId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      onClose();
    },
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>New ticket</h2>
          <button className="btn ghost tiny" onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="field-row">
          <label className="field" style={{ flex: 2 }}>
            <span className="field-label">Title</span>
            <input
              className="field-input"
              autoFocus
              placeholder="Short summary of the feature or bug"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="field" style={{ flex: 1 }}>
            <span className="field-label">Project</span>
            <select
              className="field-input"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <span className="field-label">Describe the issue</span>
        <Composer
          submitLabel="Create ticket"
          placeholder="What do you want done? Add detail, acceptance criteria, and paste any screenshots."
          busy={create.isPending}
          onSubmit={async (body, artifacts) => {
            if (!title.trim()) {
              alert('Please add a title.');
              return;
            }
            await create.mutateAsync({ body, artifacts });
          }}
          onCancel={onClose}
        />
        {create.isError && <div className="composer-error">{(create.error as Error).message}</div>}
      </div>
    </div>
  );
}
