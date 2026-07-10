import { useRef, useState } from 'react';
import { api } from '../lib/api';
import type { Artifact } from '../lib/types';

interface ComposerProps {
  placeholder?: string;
  submitLabel: string;
  busy?: boolean;
  autoFocus?: boolean;
  onSubmit: (body: string, artifacts: Artifact[]) => Promise<void> | void;
  onCancel?: () => void;
}

/**
 * Shared text + attachment composer.
 *
 * Supports typing markdown, attaching files via the picker, and — importantly
 * for screenshots — pasting an image straight from the clipboard (Cmd/Ctrl+V).
 * Files are uploaded immediately so the parent only ever deals with finished
 * Artifact descriptors.
 */
export function Composer({
  placeholder,
  submitLabel,
  busy,
  autoFocus,
  onSubmit,
  onCancel,
}: ComposerProps) {
  const [body, setBody] = useState('');
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await api.uploadFiles(files);
      setArtifacts((prev) => [...prev, ...uploaded]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function handlePaste(e: React.ClipboardEvent) {
    const files = Array.from(e.clipboardData.files);
    if (files.length > 0) {
      e.preventDefault();
      await upload(files);
    }
  }

  async function submit() {
    if (!body.trim() && artifacts.length === 0) return;
    await onSubmit(body, artifacts);
    setBody('');
    setArtifacts([]);
  }

  return (
    <div className="composer">
      <textarea
        className="composer-text"
        placeholder={placeholder ?? 'Write in markdown… (paste a screenshot to attach)'}
        value={body}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
        onPaste={handlePaste}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit();
        }}
      />

      {artifacts.length > 0 && (
        <div className="composer-attachments">
          {artifacts.map((a) => (
            <span key={a.id} className="composer-chip">
              {a.type === 'image' ? '🖼' : '📎'} {a.name}
              <button
                type="button"
                className="chip-remove"
                onClick={() => setArtifacts((prev) => prev.filter((x) => x.id !== a.id))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {error && <div className="composer-error">{error}</div>}

      <div className="composer-actions">
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            upload(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <button type="button" className="btn ghost" onClick={() => fileInput.current?.click()}>
          {uploading ? 'Uploading…' : '📎 Attach'}
        </button>
        <div className="spacer" />
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className="btn primary"
          disabled={busy || uploading || (!body.trim() && artifacts.length === 0)}
          onClick={submit}
        >
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </div>
  );
}
