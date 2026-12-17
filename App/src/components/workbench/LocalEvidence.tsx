import { useState } from 'react';
import type { Diagnostic } from '../../model';
import AttestationCard from './AttestationCard';
import type { RecordProps } from './types';

export function LocalEvidence({ vault, shown }: RecordProps) {
  const reviews = vault.reviews.filter(review => review.revisionId === shown.revisionId);
  return (
    <details>
      <summary>Local evidence · {reviews.length} attestation{reviews.length === 1 ? '' : 's'}</summary>
      <div className="stack">
        {reviews.map(review => <AttestationCard key={review.id} review={review} />)}
        {!reviews.length && <p className="muted">No review or replication evidence recorded for this exact revision. Add an attestation from the Evidence tab.</p>}
      </div>
    </details>
  );
}

export function ValidationFindings({ diagnostics }: { diagnostics: Diagnostic[] }) {
  const [showAllFindings, setShowAllFindings] = useState(false);
  if (!diagnostics.length) return null;
  const errors = diagnostics.filter(item => item.severity === 'error');
  const warnings = diagnostics.filter(item => item.severity === 'warning');
  const visibleFindings = showAllFindings ? diagnostics : diagnostics.slice(0, 40);
  return (
    <details className="diagnostics">
      <summary>Validation findings · {diagnostics.length} ({errors.length} error{errors.length === 1 ? '' : 's'} · {warnings.length} warning{warnings.length === 1 ? '' : 's'})</summary>
      <div className="stack">
        <ul>
          {visibleFindings.map((item, index) => <li key={index} className={item.severity}><strong>{item.severity}</strong> · {item.path}: {item.message}</li>)}
        </ul>
        {diagnostics.length > 40 && !showAllFindings && (
          <button type="button" className="button secondary compact" onClick={() => setShowAllFindings(true)}>
            Show all {diagnostics.length} findings
          </button>
        )}
      </div>
    </details>
  );
}
