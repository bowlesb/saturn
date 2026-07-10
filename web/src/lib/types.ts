// Mirror of server/src/types.ts — keep in sync. See that file for docs.

export type TicketStatus = 'open' | 'in_progress' | 'waiting_user' | 'done';
export type Author = 'user' | 'agent';
export type EntryKind = 'issue' | 'progress' | 'report' | 'feedback' | 'note';
export type ArtifactType = 'image' | 'file' | 'link';

export interface Artifact {
  id: string;
  type: ArtifactType;
  name: string;
  url: string;
  mime?: string;
  size?: number;
  createdAt: string;
}

export interface Entry {
  id: string;
  ticketId: string;
  author: Author;
  authorId?: string;
  kind: EntryKind;
  body: string;
  artifacts: Artifact[];
  createdAt: string;
}

export interface Lock {
  agentId: string;
  acquiredAt: string;
  expiresAt: string;
}

export const DEFAULT_PROJECT_ID = 'inbox';

export interface Project {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  /** Populated by GET /api/projects. */
  ticketCount?: number;
  openCount?: number;
}

export interface Ticket {
  id: string;
  title: string;
  status: TicketStatus;
  projectId: string;
  labels: string[];
  lock: Lock | null;
  entries: Entry[];
  createdAt: string;
  updatedAt: string;
}
