/**
 * Saturn domain model.
 *
 * A `Ticket` is a ROW in the UI. It represents a single thread of work —
 * one feature idea, bug, or improvement.
 *
 * An `Entry` is a BOX inside the row. Boxes are laid out left-to-right in the
 * order they were created. The user creates the first box (the `issue`), an
 * agent replies with boxes to the right (`progress` / `report`), the user
 * replies again (`feedback`), and so on.
 *
 * This file is the single source of truth for the data model. The web client
 * keeps a mirror copy in `web/src/lib/types.ts` — keep them in sync.
 */

/** Whose court the ball is in / what the ticket needs next. */
export type TicketStatus =
  | 'open' // needs an agent to pick it up (freshly created, or user just replied)
  | 'in_progress' // an agent has claimed it and is actively working
  | 'waiting_user' // agent responded; needs the human to review / reply
  | 'done'; // closed, nothing left to do

/** Who authored a box. */
export type Author = 'user' | 'agent';

/** The role a box plays in the conversation. */
export type EntryKind =
  | 'issue' // the initial request from the user (first box)
  | 'progress' // an interim status update from the agent
  | 'report' // the agent's results / artifacts, handing back to the user
  | 'feedback' // the user's reply / new direction
  | 'note'; // a free-form note from either side

export type ArtifactType = 'image' | 'file' | 'link';

export interface Artifact {
  id: string;
  type: ArtifactType;
  /** Human-friendly label, e.g. "login-screenshot.png" or "PR #42". */
  name: string;
  /**
   * Where to find it:
   *  - image/file: a relative path served by Saturn, e.g. "/files/ab12.png"
   *  - link: an external URL, e.g. "https://github.com/org/repo/pull/42"
   */
  url: string;
  mime?: string;
  size?: number;
  createdAt: string;
}

export interface Entry {
  id: string;
  ticketId: string;
  author: Author;
  /** Free-form id of the specific agent/user, e.g. "claude-code". Optional. */
  authorId?: string;
  kind: EntryKind;
  /** Markdown body. */
  body: string;
  artifacts: Artifact[];
  createdAt: string;
}

/** An advisory claim held by an agent while it works a ticket. */
export interface Lock {
  agentId: string;
  acquiredAt: string;
  /** ISO timestamp; after this the lock is considered stale and reclaimable. */
  expiresAt: string;
}

/**
 * A Project groups related tickets. Every ticket belongs to exactly one
 * project; tickets with no explicit project fall into the built-in "Inbox"
 * project (id === DEFAULT_PROJECT_ID) so the board is never un-grouped.
 */
export interface Project {
  id: string;
  name: string;
  /** Accent color (hex) used for the section header + chips. */
  color: string;
  createdAt: string;
}

export const DEFAULT_PROJECT_ID = 'inbox';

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

export interface Database {
  version: number;
  projects: Project[];
  tickets: Ticket[];
}
