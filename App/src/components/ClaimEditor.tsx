import { useId, useRef } from 'react';
import type { Claim, SourceRecord } from '../model';
import { safeHttpUrl } from './workbenchUrls';

interface ClaimEditorProps {
  label: string;
  claim: Claim;
  onChange: (claim: Claim) => void;
  sources: SourceRecord[];
}

export default function ClaimEditor({ label, claim, onChange, sources }: ClaimEditorProps) {
  const id = useId();
  const previousText = useRef(claim.text ?? '');
  const update = (patch: Partial<Claim>) => onChange({ ...claim, ...patch });
  return <fieldset className="claim-editor stack">
    <legend>{label}</legend>
    <label className="row"><input type="checkbox" checked={claim.text === null} onChange={event => {
      if (event.target.checked) { previousText.current = claim.text ?? ''; update({ text: null, unknownReason: claim.unknownReason || 'Not yet documented' }); }
      else update({ text: previousText.current, unknownReason: '' });
    }} /> Not yet known</label>
    {claim.text === null ? <label className="field" htmlFor={`${id}-unknown`}>Reason this is unknown
      <input id={`${id}-unknown`} value={claim.unknownReason} onChange={event => update({ unknownReason: event.target.value })} />
    </label> : <label className="field" htmlFor={`${id}-text`}>{label} text
      <textarea id={`${id}-text`} rows={3} required value={claim.text} onChange={event => { previousText.current = event.target.value; update({ text: event.target.value }); }} onBlur={() => { if (!claim.text?.trim()) update({ text: null, unknownReason: claim.unknownReason || 'Not yet documented' }); }} />
    </label>}
    <details>
      <summary>Provenance · {claim.sourceIds.length} source{claim.sourceIds.length === 1 ? '' : 's'} · {claim.origin}</summary>
      <div className="stack provenance-fields">
        <label className="field" htmlFor={`${id}-sources`}>Supporting sources (Ctrl or Command selects multiple)
          <select id={`${id}-sources`} multiple size={Math.min(4, Math.max(2, sources.length))} value={claim.sourceIds} onChange={event => update({ sourceIds: Array.from(event.target.selectedOptions, option => option.value) })}>
            {sources.map(source => <option key={source.id} value={source.id}>{source.title}</option>)}
          </select>
        </label>
        {!sources.length && <p className="muted">Add bibliographic records in Sources, then attach them to individual claims.</p>}
        <div className="field-grid">
          <label className="field">Origin<select value={claim.origin} disabled={claim.origin === 'ai-inferred' || !!claim.modelVersion.trim()} onChange={event => update({ origin: event.target.value as Claim['origin'] })}>
            <option value="human">Human authored</option><option value="ai-inferred">AI inferred</option><option value="legacy">Imported legacy</option>
          </select></label>
          <label className="field">Confidence<select value={claim.confidence} onChange={event => update({ confidence: event.target.value as Claim['confidence'] })}>
            <option value="unknown">Unknown</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </select></label>
        </div>
        <label className="field">Confidence rationale<input value={claim.confidenceRationale ?? ''} onChange={event => update({ confidenceRationale: event.target.value })} placeholder="Why this confidence level applies (e.g. primary peer-reviewed data vs field observation)" /></label>
        <label className="field">Claim contributor<input value={claim.contributor} onChange={event => update({ contributor: event.target.value })} placeholder="Name of the person who authored or supplied this claim" /></label>
        {claim.origin === 'ai-inferred' && <>
          <p className="notice">AI origin remains attached after human editing or acceptance. Retain model provenance in later revisions. The Genesis corpus requires human-authored claims.</p>
          <label className="field">Model and version<input value={claim.modelVersion} onChange={event => update({ modelVersion: event.target.value })} /></label>
          <label className="field">Accepted by<input value={claim.acceptedBy} onChange={event => update({ acceptedBy: event.target.value })} placeholder="Named human reviewer; leave empty until reviewed" /></label>
        </>}
        {claim.origin !== 'ai-inferred' && claim.acceptedBy && <p className="muted">Acceptance recorded by: {claim.acceptedBy}</p>}
      </div>
    </details>
  </fieldset>;
}

export function ClaimView({ label, claim, sources }: Omit<ClaimEditorProps, 'onChange'>) {
  const aiPending = claim.origin === 'ai-inferred' && Boolean(claim.text?.trim()) && !claim.acceptedBy.trim();
  return <div className="claim-view stack">
    <h4>{label}</h4>
    <p className={claim.text === null ? 'muted' : 'preserve-lines'}>{claim.text === null ? `Unknown — ${claim.unknownReason}` : claim.text}</p>
    <div className="row muted">
      <span className={`badge ${aiPending ? 'ai-pending' : ''}`}>{claim.origin}{aiPending ? ' · awaiting human review' : ''}</span>
      <span>Confidence: {claim.confidence}</span>
      {claim.contributor && <span>By {claim.contributor}</span>}
      {claim.modelVersion && <span>Model: {claim.modelVersion}</span>}
      {claim.acceptedBy && <span>Accepted by {claim.acceptedBy}</span>}
    </div>
    {claim.confidenceRationale && <p className="small muted">Confidence rationale: {claim.confidenceRationale}</p>}
    {!!claim.sourceIds.length && <ul className="source-links">{claim.sourceIds.map(sourceId => {
      const source = sources.find(item => item.id === sourceId);
      const url = source && safeHttpUrl(source.url);
      return <li key={sourceId}>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{source?.title}</a> : source?.title ?? `Missing source: ${sourceId}`}{source?.locator && <span className="muted"> · {source.locator}</span>}</li>;
    })}</ul>}
  </div>;
}
