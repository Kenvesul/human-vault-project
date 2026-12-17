import type { SourceRecord } from '../../model';
import { accessedLabel } from '../../sourceStatus';
import SourceVerification from '../SourceVerification';
import { safeHttpUrl } from '../workbenchUrls';
import type { NodeWorkbenchProps } from './types';

interface Props extends Pick<NodeWorkbenchProps, 'vault' | 'onOpenSource'> {
  citedIds: ReadonlySet<string>;
}

export default function CitedSources({ vault, citedIds, onOpenSource }: Props) {
  const citedSources = vault.sources.filter(source => citedIds.has(source.id));
  // International standards for the same ground as a cited national source, listed first (FOUNDATION §3.9).
  const counterparts = vault.sources.filter(source => !citedIds.has(source.id) && source.counterpartOf?.some(id => citedIds.has(id)));

  function checkStatus(source: SourceRecord) {
    return (
      <div className="row">
        <SourceVerification source={source} />
        <button type="button" className="link-btn" onClick={() => onOpenSource(source.id)}>View in Sources</button>
      </div>
    );
  }

  return (
    <details>
      <summary>Cited sources · {citedSources.length}{counterparts.length ? ` · ${counterparts.length} international standard${counterparts.length === 1 ? '' : 's'}` : ''}</summary>
      <div className="stack">
        {!!counterparts.length && (
          <>
            <h4>International standards</h4>
            <p className="small muted">
              These standards cover similar ground to the national sources listed below. No claim cites them yet in this revision. Compare the texts before relying on either, since they can set different limits.
            </p>
            {counterparts.map(source => {
              const href = safeHttpUrl(source.url);
              const parallels = citedSources.filter(cited => source.counterpartOf?.includes(cited.id));
              return (
                <article className="card" key={source.id}>
                  <h5>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</h5>
                  <p>{source.authors} · {source.locator}</p>
                  {checkStatus(source)}
                  <p className="muted">Counterpart of: {parallels.map(cited => cited.title).join('; ')}</p>
                  <p className="muted">Rights: {source.rights} · {source.license || 'License not recorded'}</p>
                  <p className="preserve-lines">{source.notes}</p>
                </article>
              );
            })}
            {!!citedSources.length && <h4>Sources the claims cite</h4>}
          </>
        )}
        {citedSources.map(source => {
          const href = safeHttpUrl(source.url);
          const international = counterparts.filter(standard => standard.counterpartOf?.includes(source.id)).length;
          const Heading = counterparts.length ? 'h5' : 'h4';
          return (
            <article className="card" key={source.id}>
              <Heading>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</Heading>
              <p>{source.authors} · {source.kind}</p>
              <p className="muted">{source.locator} · {accessedLabel(source)}</p>
              {checkStatus(source)}
              {!!international && (
                <p className="muted">{international === 1 ? 'An international standard' : `${international} international standards`} listed above cover{international === 1 ? 's' : ''} the same ground.</p>
              )}
              <p className="muted">Rights: {source.rights} · {source.license || 'License not recorded'}</p>
              <p className="preserve-lines">{source.notes}</p>
            </article>
          );
        })}
        {!citedSources.length && <p className="muted">No claim-level sources attached.</p>}
      </div>
    </details>
  );
}
