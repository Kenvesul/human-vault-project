import { getRevisionDiff } from '../../domain';
import type { VaultNode } from '../../model';

interface Props {
  shown: VaultNode;
  history: VaultNode[];
  isReadingLatest: boolean;
  copied: boolean;
  readVersion: (next: VaultNode) => void;
  onCopy: () => void;
}

export default function RevisionHistory({ shown, history, isReadingLatest, copied, readVersion, onCopy }: Props) {
  const previous = history.find(item => item.version === shown.version - 1);
  const diffs = previous ? getRevisionDiff(previous, shown) : [];

  return (
    <details open>
      <summary>Revision history · {history.length}</summary>
      <div className="stack">
        <label className="field">
          Read revision
          <select value={shown.revisionId} onChange={event => readVersion(history[event.target.selectedIndex])}>
            {history.map(item => <option key={item.revisionId} value={item.revisionId}>Version {item.version} · {item.createdAt.slice(0, 10)}{item.archived ? ' · Archived' : ''}</option>)}
          </select>
        </label>
        <p className="muted">{shown.createdAt} · {shown.changeNote || 'No revision note recorded.'}</p>
        <div className="row between version-link">
          <div>
            <strong>Share this revision</strong>
            <p className="muted">Opens v{shown.version} even after a new revision is saved. Readers need this version in their workspace.</p>
          </div>
          <button className="button secondary compact" type="button" onClick={onCopy}>
            {copied ? 'Version link copied' : 'Copy version link'}
          </button>
        </div>
        <p className="muted">Revision identifier: {shown.revisionId}</p>
        {previous && (
          <div className="card stack">
            <h4>Changes since version {previous.version}</h4>
            {diffs.length ? <ul className="source-links">{diffs.map((diff, i) => <li key={i}><strong>{diff.section}:</strong> {diff.summary}</li>)}</ul> : <p className="muted">Content is unchanged.</p>}
            {previous.title !== shown.title && <p>Title: <del>{previous.title}</del> → {shown.title}</p>}
            {previous.summary.text !== shown.summary.text && (
              <>
                <p><strong>Previous summary:</strong> {previous.summary.text ?? `Unknown — ${previous.summary.unknownReason}`}</p>
                <p><strong>This summary:</strong> {shown.summary.text ?? `Unknown — ${shown.summary.unknownReason}`}</p>
              </>
            )}
            <button className="button secondary" type="button" onClick={() => readVersion(previous)}>Read version {previous.version}</button>
          </div>
        )}
        {!isReadingLatest && <p className="notice">You are reading an earlier immutable revision. Editing starts from the latest version.</p>}
      </div>
    </details>
  );
}
