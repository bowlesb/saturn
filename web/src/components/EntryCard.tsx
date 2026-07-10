import type { Entry } from '../lib/types';
import { relativeTime, renderMarkdown } from '../lib/format';
import { Artifacts } from './Artifacts';

const KIND_LABEL: Record<Entry['kind'], string> = {
  issue: 'Issue',
  progress: 'Progress',
  report: 'Report',
  feedback: 'Feedback',
  note: 'Note',
};

/** A single box in a ticket row. */
export function EntryCard({ entry }: { entry: Entry }) {
  const who = entry.author === 'user' ? 'You' : entry.authorId || 'Agent';
  return (
    <article className={`entry entry-${entry.author} entry-kind-${entry.kind}`}>
      <header className="entry-head">
        <span className={`entry-author entry-author-${entry.author}`}>{who}</span>
        <span className="entry-kind">{KIND_LABEL[entry.kind]}</span>
        <span className="entry-time" title={new Date(entry.createdAt).toLocaleString()}>
          {relativeTime(entry.createdAt)}
        </span>
      </header>
      {entry.body.trim() && (
        <div
          className="entry-body markdown"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(entry.body) }}
        />
      )}
      <Artifacts artifacts={entry.artifacts} />
    </article>
  );
}
