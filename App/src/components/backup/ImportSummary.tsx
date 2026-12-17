import { FileJson, Upload } from 'lucide-react';
import type { ImportPreview } from '../../transfer';
import DiagnosticsPanel from './DiagnosticsPanel';

interface Props {
  preview: ImportPreview;
  resolving: boolean;
  busy: boolean;
  blocked: boolean;
  onCommit: () => void;
}

export default function ImportSummary({ preview, resolving, busy, blocked, onCommit }: Props) {
  const errors = preview.diagnostics.filter(item => item.severity === 'error');
  return (
    <section className={resolving ? 'stack' : 'card stack'}>
      {!resolving && (
        <div className="row between">
          <div className="row">
            <FileJson size={20} />
            <strong>Import preview</strong>
            {preview.migrated && <span className="badge draft">Legacy migration</span>}
          </div>
          {preview.noChanges && <span className="badge consistent">Already up to date</span>}
        </div>
      )}
      <p className={resolving ? 'notice' : undefined}>{preview.summary}</p>
      {resolving && errors.length > 0 && (
        <p role="alert" className="notice error">Resolve the validation errors before importing.</p>
      )}
      {preview.skippedReviews && preview.skippedReviews.length > 0 && (
        <div className="notice warning stack">
          <strong>{preview.skippedReviews.length} incoming review(s) skipped because their target revisions changed.</strong>
          <ul className="diagnostics">
            {preview.skippedReviews.map(sr => (
              <li key={sr.reviewId}><code>{sr.reviewId}</code> ({sr.reviewer}, {sr.kind} · {sr.outcome}) on {sr.targetNodeId ?? sr.targetRevisionId}: {sr.reason}</li>
            ))}
          </ul>
        </div>
      )}
      <DiagnosticsPanel title={resolving ? 'All resolution validation notes' : 'Validation notes'} diagnostics={preview.diagnostics} />
      <button type="button" className="button primary" disabled={busy || !!errors.length || blocked} onClick={onCommit}>
        <Upload size={16} />
        {resolving ? (busy ? 'Applying…' : 'Apply resolutions & import') : (busy ? 'Saving…' : 'Import these records')}
      </button>
    </section>
  );
}
