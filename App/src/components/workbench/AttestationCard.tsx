import type { ReviewRecord } from '../../model';
import { safeHttpUrl } from '../workbenchUrls';

const outcomes = {
  approved: 'Approved',
  'changes-requested': 'Changes requested',
  successful: 'Successful',
  unsuccessful: 'Unsuccessful',
};

export default function AttestationCard({ review }: { review: ReviewRecord }) {
  const href = safeHttpUrl(review.evidenceUrl);
  return (
    <article className="card stack">
      <h4>{review.kind === 'expert' ? 'Expert review' : 'Replication'} · {outcomes[review.outcome]}</h4>
      <p>{review.reviewer} · Recorded {review.createdAt.slice(0, 10)}{review.observedAt ? ` · Observed ${review.observedAt.slice(0, 10)}` : ''}</p>
      <p className="muted">{review.qualification || 'No qualifications recorded'}{review.orcid ? ` · Unverified ORCID ${review.orcid}` : ''}</p>
      <p className="preserve-lines">{review.notes}</p>
      <p className="muted">{review.independent ? 'Declared independent' : 'Independence not declared'}</p>
      {review.kind === 'replication' && (
        <>
          <p><strong>Conditions</strong> · {review.conditions}</p>
          <p><strong>Measurements</strong> · {review.measurements}</p>
          {review.uncertainty && <p><strong>Uncertainty</strong> · {review.uncertainty}</p>}
          <p><strong>Deviations</strong> · {review.deviations}</p>
        </>
      )}
      {href && <a href={href} target="_blank" rel="noopener noreferrer">Open evidence</a>}
    </article>
  );
}
