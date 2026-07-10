import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config, paths } from './config';
import {
  DEFAULT_PROJECT_ID,
  type Artifact,
  type Author,
  type Database,
  type Entry,
  type EntryKind,
  type Project,
  type Ticket,
  type TicketStatus,
} from './types';

const DB_VERSION = 2;

const DEFAULT_PROJECT: Project = {
  id: DEFAULT_PROJECT_ID,
  name: 'Inbox',
  color: '#6ea8fe',
  createdAt: '1970-01-01T00:00:00.000Z',
};

// A small palette assigned round-robin to new projects.
const PROJECT_COLORS = ['#7c5cff', '#23a06b', '#d8a24a', '#e0607e', '#4d8bfd', '#37b3c4', '#b46bd6'];

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

/**
 * Store — an in-memory copy of the database backed by a single JSON file.
 *
 * The whole dataset is small (a list of tickets + their message threads), so a
 * plain JSON file is the right tradeoff: zero native dependencies, trivial to
 * back up, and directly inspectable at ~/.saturn/db.json. Writes are atomic
 * (write-to-temp + rename) so a crash mid-write can never corrupt the file.
 *
 * A single Node process owns the file, so in-memory mutation + synchronous
 * persist is race-free without extra locking.
 */
export class Store {
  private db: Database;

  constructor() {
    this.ensureDirs();
    this.db = this.load();
  }

  private ensureDirs() {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.mkdirSync(paths.artifacts(), { recursive: true });
  }

  private load(): Database {
    const file = paths.db();
    if (!fs.existsSync(file)) {
      const fresh: Database = { version: DB_VERSION, projects: [DEFAULT_PROJECT], tickets: [] };
      this.persist(fresh);
      return fresh;
    }
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const parsed = JSON.parse(raw) as Database;
      return this.migrate(parsed);
    } catch (err) {
      // Never silently drop data: keep a timestamped backup and start clean.
      const backup = `${file}.corrupt-${Date.now()}`;
      fs.copyFileSync(file, backup);
      // eslint-disable-next-line no-console
      console.error(`db.json was unreadable; backed up to ${backup}`, err);
      return { version: DB_VERSION, projects: [DEFAULT_PROJECT], tickets: [] };
    }
  }

  /** Bring an on-disk database forward to the current shape in place. */
  private migrate(db: Partial<Database>): Database {
    if (!Array.isArray(db.tickets)) db.tickets = [];
    if (!Array.isArray(db.projects)) db.projects = [];
    // Guarantee the built-in Inbox project always exists.
    if (!db.projects.some((p) => p.id === DEFAULT_PROJECT_ID)) {
      db.projects.unshift(DEFAULT_PROJECT);
    }
    // Any ticket missing a (still-valid) project falls back to the Inbox.
    const known = new Set(db.projects.map((p) => p.id));
    for (const t of db.tickets) {
      if (!t.projectId || !known.has(t.projectId)) t.projectId = DEFAULT_PROJECT_ID;
    }
    db.version = DB_VERSION;
    return db as Database;
  }

  private persist(db: Database = this.db) {
    const file = paths.db();
    const tmp = path.join(path.dirname(file), `.db.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  }

  // ---- Locks -------------------------------------------------------------

  /** A lock is only meaningful if it exists AND has not expired. */
  private lockActive(ticket: Ticket): boolean {
    return !!ticket.lock && new Date(ticket.lock.expiresAt).getTime() > Date.now();
  }

  // ---- Queries -----------------------------------------------------------

  listProjects(): Project[] {
    // Inbox first, then the rest in creation order.
    return [...this.db.projects].sort((a, b) => {
      if (a.id === DEFAULT_PROJECT_ID) return -1;
      if (b.id === DEFAULT_PROJECT_ID) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }

  getProject(projectId: string): Project | undefined {
    return this.db.projects.find((p) => p.id === projectId);
  }

  createProject(input: { name: string; color?: string }): Project {
    const project: Project = {
      id: id(),
      name: input.name.trim() || 'Untitled project',
      color: input.color ?? PROJECT_COLORS[this.db.projects.length % PROJECT_COLORS.length],
      createdAt: now(),
    };
    this.db.projects.push(project);
    this.persist();
    return project;
  }

  updateProject(projectId: string, patch: { name?: string; color?: string }): Project | null {
    const project = this.getProject(projectId);
    if (!project) return null;
    if (patch.name !== undefined) project.name = patch.name.trim() || project.name;
    if (patch.color !== undefined) project.color = patch.color;
    this.persist();
    return project;
  }

  /** Delete a project; its tickets are reassigned to the Inbox (never orphaned). */
  deleteProject(projectId: string): boolean {
    if (projectId === DEFAULT_PROJECT_ID) return false; // Inbox is permanent.
    const exists = this.db.projects.some((p) => p.id === projectId);
    if (!exists) return false;
    this.db.projects = this.db.projects.filter((p) => p.id !== projectId);
    for (const t of this.db.tickets) {
      if (t.projectId === projectId) t.projectId = DEFAULT_PROJECT_ID;
    }
    this.persist();
    return true;
  }

  listTickets(filter?: { status?: TicketStatus; available?: boolean; projectId?: string }): Ticket[] {
    let tickets = [...this.db.tickets];
    if (filter?.projectId) tickets = tickets.filter((t) => t.projectId === filter.projectId);
    if (filter?.status) tickets = tickets.filter((t) => t.status === filter.status);
    if (filter?.available) {
      // "Available" = actionable by an agent right now: open and not actively locked.
      tickets = tickets.filter((t) => t.status === 'open' && !this.lockActive(t));
    }
    // Most recently updated first — matches how the UI stacks rows.
    return tickets.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getTicket(ticketId: string): Ticket | undefined {
    return this.db.tickets.find((t) => t.id === ticketId);
  }

  // ---- Mutations ---------------------------------------------------------

  createTicket(input: {
    title: string;
    body: string;
    author?: Author;
    authorId?: string;
    artifacts?: Artifact[];
    labels?: string[];
    projectId?: string;
  }): Ticket {
    const ts = now();
    // Fall back to the Inbox if the requested project doesn't exist.
    const projectId =
      input.projectId && this.getProject(input.projectId) ? input.projectId : DEFAULT_PROJECT_ID;
    const ticket: Ticket = {
      id: id(),
      title: input.title.trim() || 'Untitled ticket',
      status: 'open',
      projectId,
      labels: input.labels ?? [],
      lock: null,
      entries: [],
      createdAt: ts,
      updatedAt: ts,
    };
    const issue: Entry = {
      id: id(),
      ticketId: ticket.id,
      author: input.author ?? 'user',
      authorId: input.authorId,
      kind: 'issue',
      body: input.body ?? '',
      artifacts: input.artifacts ?? [],
      createdAt: ts,
    };
    ticket.entries.push(issue);
    this.db.tickets.push(ticket);
    this.persist();
    return ticket;
  }

  /**
   * Append a box to a ticket and, optionally, transition its status.
   *
   * Status semantics baked in here so agents/clients can't leave a ticket in a
   * contradictory state:
   *  - A user posting `feedback` on a waiting ticket flips it back to `open`.
   *  - Any transition to open/waiting_user/done releases the agent's lock.
   */
  addEntry(
    ticketId: string,
    input: {
      author: Author;
      authorId?: string;
      kind: EntryKind;
      body: string;
      artifacts?: Artifact[];
      status?: TicketStatus;
    },
  ): { ticket: Ticket; entry: Entry } | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;

    const ts = now();
    const entry: Entry = {
      id: id(),
      ticketId,
      author: input.author,
      authorId: input.authorId,
      kind: input.kind,
      body: input.body ?? '',
      artifacts: input.artifacts ?? [],
      createdAt: ts,
    };
    ticket.entries.push(entry);

    let nextStatus: TicketStatus | undefined = input.status;
    if (!nextStatus) {
      if (input.author === 'user' && ticket.status === 'waiting_user') nextStatus = 'open';
      if (input.author === 'agent' && input.kind === 'report') nextStatus = 'waiting_user';
    }
    if (nextStatus) this.applyStatus(ticket, nextStatus);

    ticket.updatedAt = ts;
    this.persist();
    return { ticket, entry };
  }

  private applyStatus(ticket: Ticket, status: TicketStatus) {
    ticket.status = status;
    // Any state that isn't "an agent is working" means the claim is over.
    if (status !== 'in_progress') ticket.lock = null;
  }

  setStatus(ticketId: string, status: TicketStatus): Ticket | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;
    this.applyStatus(ticket, status);
    ticket.updatedAt = now();
    this.persist();
    return ticket;
  }

  /**
   * Atomically claim a ticket for an agent. Returns:
   *  - { ticket } on success
   *  - { conflict: true } if another agent holds an active lock
   *  - null if the ticket does not exist
   */
  claim(ticketId: string, agentId: string): { ticket?: Ticket; conflict?: boolean } | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;
    if (this.lockActive(ticket) && ticket.lock!.agentId !== agentId) {
      return { conflict: true };
    }
    const ts = Date.now();
    ticket.lock = {
      agentId,
      acquiredAt: new Date(ts).toISOString(),
      expiresAt: new Date(ts + config.lockTtlMs).toISOString(),
    };
    ticket.status = 'in_progress';
    ticket.updatedAt = new Date(ts).toISOString();
    this.persist();
    return { ticket };
  }

  /** Extend an existing lock (agents call this periodically while working). */
  heartbeat(ticketId: string, agentId: string): { ticket?: Ticket; conflict?: boolean } | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;
    if (!ticket.lock || ticket.lock.agentId !== agentId) return { conflict: true };
    ticket.lock.expiresAt = new Date(Date.now() + config.lockTtlMs).toISOString();
    this.persist();
    return { ticket };
  }

  /** Release a claim without changing the ticket's status meaning. */
  release(ticketId: string, agentId: string): Ticket | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;
    if (ticket.lock && ticket.lock.agentId === agentId) {
      ticket.lock = null;
      // If it was in_progress and nobody handed it anywhere, reopen it.
      if (ticket.status === 'in_progress') ticket.status = 'open';
      ticket.updatedAt = now();
      this.persist();
    }
    return ticket;
  }

  updateTicket(
    ticketId: string,
    patch: { title?: string; labels?: string[]; projectId?: string },
  ): Ticket | null {
    const ticket = this.getTicket(ticketId);
    if (!ticket) return null;
    if (patch.title !== undefined) ticket.title = patch.title.trim() || ticket.title;
    if (patch.labels !== undefined) ticket.labels = patch.labels;
    if (patch.projectId !== undefined && this.getProject(patch.projectId)) {
      ticket.projectId = patch.projectId;
    }
    ticket.updatedAt = now();
    this.persist();
    return ticket;
  }

  deleteTicket(ticketId: string): boolean {
    const before = this.db.tickets.length;
    this.db.tickets = this.db.tickets.filter((t) => t.id !== ticketId);
    const changed = this.db.tickets.length !== before;
    if (changed) this.persist();
    return changed;
  }
}

export const store = new Store();
