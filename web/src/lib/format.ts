import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { TicketStatus } from './types';

marked.setOptions({ breaks: true, gfm: true });

/** Render trusted-ish markdown to sanitized HTML for dangerouslySetInnerHTML. */
export function renderMarkdown(src: string): string {
  const html = marked.parse(src ?? '', { async: false }) as string;
  return DOMPurify.sanitize(html);
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const s = Math.round(diff / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

export const STATUS_META: Record<TicketStatus, { label: string; hint: string }> = {
  open: { label: 'Open', hint: 'Ready for an agent to pick up' },
  in_progress: { label: 'In progress', hint: 'An agent is working on it' },
  waiting_user: { label: 'Your turn', hint: 'Agent responded — needs your review' },
  done: { label: 'Done', hint: 'Closed' },
};
