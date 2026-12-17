import { useMemo } from 'react';
import { getRevisionReviews } from '../../../domain/revisionReviews';
import type { Vault, VaultNode } from '../../../model';
import AttestationCard from '../AttestationCard';

interface Props {
  vault: Vault;
  shown: VaultNode;
  stale: ReadonlySet<string>;
  onRead: (target: VaultNode) => void;
}

export default function ReviewTimeline({ vault, shown, stale, onRead }: Props) {
  const timeline = useMemo(() => getRevisionReviews(vault, shown.id, stale), [vault, shown.id, stale]);
  return (
    <section className="revision-timeline">
      <h3>Review history</h3>
      <p className="muted">Claim decisions appear where they were recorded. Local attestations apply only to the version reviewed. Reviewer identities are self-reported.</p>
      <ol>
        {timeline.map(({ node, accepted, carried, pending, renewals, attestations }) => (
          <li key={node.revisionId}>
            <div className="row between">
              <div className="row">
                <h4>Version {node.version}</h4>
                <span className="muted">{node.createdAt.slice(0, 10)}</span>
                {node.archived && <span className="badge draft">Archived</span>}
              </div>
              {shown.revisionId === node.revisionId
                ? <span className="badge">Reading</span>
                : <button type="button" className="link-btn" onClick={() => onRead(node)}>Read v{node.version}</button>}
            </div>
            <p className="preserve-lines">{node.changeNote || 'No change note'}</p>
            <div className="row">
              {accepted.length > 0 && <span className="badge">{accepted.length} new claim {accepted.length === 1 ? 'acceptance' : 'acceptances'}</span>}
              {carried > 0 && <span className="badge draft">{carried} earlier {carried === 1 ? 'acceptance' : 'acceptances'} retained</span>}
              {pending > 0 && <span className="badge ai-pending">{pending} pending AI {pending === 1 ? 'claim' : 'claims'}</span>}
              <span className="badge draft">{attestations.length} {attestations.length === 1 ? 'attestation' : 'attestations'}</span>
            </div>
            {accepted.length > 0 && (
              <details>
                <summary>Accepted claims and reviewers</summary>
                <ul>
                  {accepted.map(({ label, reviewer }) => <li key={label}><strong>{label}</strong> · {reviewer}</li>)}
                </ul>
              </details>
            )}
            {renewals.length > 0 && <p className="notice warning">Renewed acceptance needed for {renewals.join(', ')}.</p>}
            {attestations.map(review => <AttestationCard key={review.id} review={review} />)}
          </li>
        ))}
      </ol>
    </section>
  );
}
