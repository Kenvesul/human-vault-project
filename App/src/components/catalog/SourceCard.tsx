import type { SourceCheck, SourceRecord } from '../../model';
import { IS_DEMO } from '../../demo';
import { accessedLabel, isSourceVerified, sourceStatus } from '../../sourceStatus';
import SourceVerification from '../SourceVerification';
import { safeHttpUrl } from '../workbenchUrls';
import SourceCheckForm from './SourceCheckForm';
import type { SourceUse } from './sourceUsage';
import type { CatalogPanelProps } from './types';

interface Props extends Pick<CatalogPanelProps, 'onOpenNode' | 'onOpenGlossaryTerm' | 'onSaveSourceCheck' | 'busy'> {
  source: SourceRecord;
  uses: SourceUse[];
  history: readonly SourceCheck[];
  sourceTitles: ReadonlyMap<string, string>;
  counterparts: string[];
  checking: string | null;
  onCheck: (id: string | null) => void;
}

export default function SourceCard({
  source, uses, history, sourceTitles, counterparts, checking, onCheck, onSaveSourceCheck, busy, onOpenNode, onOpenGlossaryTerm,
}: Props) {
  const href = safeHttpUrl(source.url);
  const refs = uses.reduce((total, use) => total + use.count, 0);
  const status = sourceStatus(source, history);
  const originalCheck = isSourceVerified(source);
  const hasHistory = history.length > 0 || originalCheck;

  return (
    <article className="card stack source-card" data-status={status}>
      <div className="row between">
        <small className="record-id">{source.id}</small>
        <SourceVerification source={source} />
      </div>
      <div>
        <h3>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</h3>
        <p>{source.authors}</p>
      </div>
      <div className="row">
        <span className="badge">{source.kind}</span>
        <span className={`badge ${source.rights === 'reuse-permitted' ? 'consistent' : 'draft'}`}>{source.rights}</span>
        <span className="badge">{refs} claim link{refs === 1 ? '' : 's'}</span>
      </div>
      <p><strong>Locator:</strong> {source.locator || 'Not recorded'}</p>
      <p className="muted">License: {source.license || 'Not recorded'} · {accessedLabel(source)}</p>
      {!!source.counterpartOf?.length && <p><strong>International counterpart of</strong> · {source.counterpartOf.map(id => sourceTitles.get(id) ?? id).join('; ')}</p>}
      {!!counterparts.length && <p><strong>Related international standards</strong> · {counterparts.join('; ')}</p>}
      {source.notes && <p className="preserve-lines">{source.notes}</p>}
      {!!uses.length && (
        <details>
          <summary>Used in {uses.length} record{uses.length === 1 ? '' : 's'}</summary>
          <ul className="source-links">
            {uses.map(use => (
              <li key={use.id}>
                <button type="button" className="link-btn" onClick={() => use.kind === 'node' ? onOpenNode?.(use.id) : onOpenGlossaryTerm?.(use.id)}>
                  {use.title} · {use.id}
                </button>
                <span className="muted"> · {use.count} claim{use.count === 1 ? '' : 's'}{use.archived ? ' · Archived' : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {hasHistory && (
        <details>
          <summary>Check history · {history.length + Number(originalCheck)}</summary>
          <ul className="source-links">
            {history.map(check => (
              <li key={check.id}>
                <strong>{check.outcome === 'matched' ? 'Citation matches' : 'Discrepancy'}</strong> · {check.checkedBy} · {check.checkedOn}
                <p className="preserve-lines">{check.notes}</p>
              </li>
            ))}
            {originalCheck && <li><strong>Confirmed on original record</strong> · {source.verifiedBy} · {source.verifiedAt?.slice(0, 10)}</li>}
          </ul>
          {status === 'mismatch' && <p className="muted">A discrepancy stays visible on this record. Use a new source for a correction.</p>}
        </details>
      )}
      {!IS_DEMO && (checking === source.id ? (
        <SourceCheckForm sourceId={source.id} busy={busy} onSave={onSaveSourceCheck} onCancel={() => onCheck(null)} />
      ) : (
        <button type="button" className="button secondary compact" disabled={busy || !!checking} onClick={() => onCheck(source.id)}>
          Record source check
        </button>
      ))}
    </article>
  );
}
