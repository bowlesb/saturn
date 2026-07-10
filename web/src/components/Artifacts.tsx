import type { Artifact } from '../lib/types';

/** Renders the artifact strip inside an entry box. */
export function Artifacts({ artifacts }: { artifacts: Artifact[] }) {
  if (!artifacts || artifacts.length === 0) return null;
  const images = artifacts.filter((a) => a.type === 'image');
  const others = artifacts.filter((a) => a.type !== 'image');

  return (
    <div className="artifacts">
      {images.length > 0 && (
        <div className="artifact-thumbs">
          {images.map((a) => (
            <a key={a.id} href={a.url} target="_blank" rel="noreferrer" title={a.name}>
              <img src={a.url} alt={a.name} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {others.map((a) => (
        <a key={a.id} className="artifact-link" href={a.url} target="_blank" rel="noreferrer">
          <span className="artifact-icon">{a.type === 'link' ? '🔗' : '📎'}</span>
          <span className="artifact-name">{a.name}</span>
        </a>
      ))}
    </div>
  );
}
