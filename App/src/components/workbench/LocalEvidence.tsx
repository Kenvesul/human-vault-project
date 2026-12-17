import { useState } from 'react';
import type { Diagnostic } from '../../model';
import { safeHttpUrl } from '../workbenchUrls';
import type { RecordProps } from './types';

export function LocalEvidence({ vault, shown }: RecordProps) {
  const reviews = vault.reviews.filter(review => review.revisionId === shown.revisionId);
  return (
    <details>
      <summary>Local evidence · {reviews.length} attestation{reviews.length === 1 ? '' : 's'}</summary>
      <div className="stack">
        {reviews.map(review => {
          const href = safeHttpUrl(review.evidenceUrl);
          return (
            <article className="card stack" key={review.id}>
              <h4>{review.kind === 'expert' ? 'Expert review' : 'Replication'} · {review.outcome}</h4>
              <p>{review.reviewer} · Recorded {review.createdAt.slice(0, 10)}{review.observedAt ? ` · Observed ${review.observedAt.slice(0, 10)}` : ''}</p>
              <p className="muted">Qualifications: {review.qualification}{review.orcid ? ` · ORCID (unverified link): ${review.orcid}` : ''}</p>
              <p className="preserve-lines">{review.notes}</p>
              <p>Independent: {review.independent ? 'Declared yes' : 'No'}</p>
              {review.kind === 'replication' && (
                <>
                  <p><strong>Conditions:</strong> {review.conditions}</p>
                  <p><strong>Measurements:</strong> {review.measurements}</p>
                  {review.uncertainty && <p><strong>Uncertainty:</strong> {review.uncertainty}</p>}
                  <p><strong>Deviations:</strong> {review.deviations}</p>
                </>
              )}
              {href && <a href={href} target="_blank" rel="noopener noreferrer">Open evidence</a>}
            </article>
          );
        })}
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
