import { useContext } from 'react';
import type { SourceRecord } from '../model';
import { sourceStatus } from '../sourceStatus';
import { SourceChecksContext } from './sourceChecks';

export default function SourceVerification({ source, compact }: { source: SourceRecord; compact?: boolean }) {
  const history = useContext(SourceChecksContext).get(source.id);
  const status = sourceStatus(source, history);
  const latest = history?.[0];
  const checker = latest?.checkedBy ?? source.verifiedBy;
  const date = latest?.checkedOn ?? source.verifiedAt?.slice(0, 10);

  if (status === 'mismatch') {
    return compact
      ? <strong className="source-discrepancy"> · citation discrepancy reported</strong>
      : <span className="badge ai-pending">Citation discrepancy reported</span>;
  }
  if (status === 'matched') {
    return compact
      ? <span className="muted"> · citation checked by {checker} · {date}</span>
      : <span className="badge consistent" title="A named person confirmed the citation. Claim support is a separate review.">Checked by {checker} · {date}</span>;
  }
  return compact
    ? <span className="muted"> · citation not yet checked by a person</span>
    : <span className="badge draft">Citation not yet checked by a person</span>;
}
