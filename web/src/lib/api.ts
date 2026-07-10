import type { Artifact, Author, EntryKind, Project, Ticket, TicketStatus } from './types';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = body.error ?? message;
    } catch {
      /* ignore parse errors */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  async listTickets(): Promise<Ticket[]> {
    const data = await json<{ tickets: Ticket[] }>(await fetch('/api/tickets'));
    return data.tickets;
  },

  async listProjects(): Promise<Project[]> {
    const data = await json<{ projects: Project[] }>(await fetch('/api/projects'));
    return data.projects;
  },

  async createProject(input: { name: string; color?: string }): Promise<Project> {
    const data = await json<{ project: Project }>(
      await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
    return data.project;
  },

  async deleteProject(projectId: string): Promise<void> {
    const res = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ?? 'failed to delete project');
    }
  },

  async moveTicket(ticketId: string, projectId: string): Promise<Ticket> {
    const data = await json<{ ticket: Ticket }>(
      await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId }),
      }),
    );
    return data.ticket;
  },

  async createTicket(input: {
    title: string;
    body: string;
    artifacts?: Artifact[];
    projectId?: string;
  }): Promise<Ticket> {
    const data = await json<{ ticket: Ticket }>(
      await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
    return data.ticket;
  },

  async addEntry(
    ticketId: string,
    input: {
      author: Author;
      kind: EntryKind;
      body: string;
      artifacts?: Artifact[];
      status?: TicketStatus;
    },
  ): Promise<Ticket> {
    const data = await json<{ ticket: Ticket }>(
      await fetch(`/api/tickets/${ticketId}/entries`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
    return data.ticket;
  },

  async setStatus(ticketId: string, status: TicketStatus): Promise<Ticket> {
    const data = await json<{ ticket: Ticket }>(
      await fetch(`/api/tickets/${ticketId}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      }),
    );
    return data.ticket;
  },

  async deleteTicket(ticketId: string): Promise<void> {
    const res = await fetch(`/api/tickets/${ticketId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('failed to delete ticket');
  },

  async uploadFiles(files: File[]): Promise<Artifact[]> {
    if (files.length === 0) return [];
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const data = await json<{ artifacts: Artifact[] }>(
      await fetch('/api/artifacts', { method: 'POST', body: form }),
    );
    return data.artifacts;
  },
};
