import { useId, useRef, useState } from 'react';
import type { Claim, SourceRecord } from '../model';
import { appendModelVersion, awaitsAcceptance, claimMateriallyChanged, safeHttpUrl, UNDOCUMENTED } from '../domain';
import SourceVerification from './SourceVerification';

interface ClaimEditorProps {
  label: string;
  claim: Claim;
  onChange: (claim: Claim) => void;
  sources: SourceRecord[];
  baselineClaim?: Claim;
}

export default function ClaimEditor({ label, claim, onChange, sources, baselineClaim }: ClaimEditorProps) {
  const id = useId();
  const previousText = useRef(claim.text ?? '');
  const [acceptanceClearedNote, setAcceptanceClearedNote] = useState(false);
  const [replacementModelInput, setReplacementModelInput] = useState('');

  const update = (patch: Partial<Claim>) => {
    const next = { ...claim, ...patch };
    if (
      claim.origin === 'ai-inferred' &&
      claim.acceptedBy.trim() &&
      patch.acceptedBy === undefined &&
      claimMateriallyChanged(claim, next)
    ) {
      next.acceptedBy = '';
      delete next.acceptanceId;
      setAcceptanceClearedNote(true);
    } else if (patch.acceptedBy && patch.acceptedBy.trim()) {
      setAcceptanceClearedNote(false);
    }
    onChange(next);
  };

  const baselineWasAccepted = Boolean(
    baselineClaim &&
    baselineClaim.origin === 'ai-inferred' &&
    baselineClaim.acceptedBy.trim() &&
    claimMateriallyChanged(baselineClaim, claim),
  );

  return (
    <fieldset className="claim-editor stack">
      <legend>{label}</legend>
      <label className="row">
        <input
          type="checkbox"
          checked={claim.text === null}
          onChange={event => {
            if (event.target.checked) {
              previousText.current = claim.text ?? '';
              update({ text: null, unknownReason: claim.unknownReason || UNDOCUMENTED });
            } else {
              update({ text: previousText.current, unknownReason: '' });
            }
          }}
        />
        {' '}Not yet known
      </label>
      {claim.text === null ? (
        <label className="field" htmlFor={`${id}-unknown`}>
          Reason this is unknown
          <input
            id={`${id}-unknown`}
            value={claim.unknownReason}
            onChange={event => update({ unknownReason: event.target.value })}
          />
        </label>
      ) : (
        <label className="field" htmlFor={`${id}-text`}>
          {label} text
          <textarea
            id={`${id}-text`}
            rows={3}
            required
            value={claim.text}
            onChange={event => {
              previousText.current = event.target.value;
              update({ text: event.target.value });
            }}
            onBlur={() => {
              if (!claim.text?.trim()) update({ text: null, unknownReason: claim.unknownReason || UNDOCUMENTED });
            }}
          />
        </label>
      )}
      {(acceptanceClearedNote || baselineWasAccepted) && (
        <p className="notice" role="status">
          Prior human acceptance was cleared because this AI-derived claim or its provenance changed. Renewed human review is required before acceptance.
        </p>
      )}
      <details>
        <summary>Provenance · {claim.sourceIds.length} source{claim.sourceIds.length === 1 ? '' : 's'} · {claim.origin}{awaitsAcceptance(claim) ? ' · pending review' : ''}</summary>
        <div className="stack provenance-fields">
          <label className="field" htmlFor={`${id}-sources`}>
            Supporting sources (Ctrl or Command selects multiple)
            <select
              id={`${id}-sources`}
              multiple
              size={Math.min(4, Math.max(2, sources.length))}
              value={claim.sourceIds}
              onChange={event => update({ sourceIds: Array.from(event.target.selectedOptions, option => option.value) })}
            >
              {sources.map(source => <option key={source.id} value={source.id}>{source.title}</option>)}
            </select>
          </label>
          {!sources.length && <p className="muted">Add bibliographic records in Sources, then attach them to individual claims.</p>}
          <div className="field-grid">
            <label className="field">
              Origin
              <select
                value={claim.origin}
                disabled={claim.origin === 'ai-inferred' || !!claim.modelVersion.trim()}
                onChange={event => update({ origin: event.target.value as Claim['origin'] })}
              >
                <option value="human">Human authored</option>
                <option value="ai-inferred">AI inferred</option>
                <option value="legacy">Imported legacy</option>
              </select>
            </label>
            <label className="field">
              Confidence
              <select value={claim.confidence} onChange={event => update({ confidence: event.target.value as Claim['confidence'] })}>
                <option value="unknown">Unknown</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <label className="field">
            Confidence rationale
            <input
              value={claim.confidenceRationale ?? ''}
              onChange={event => update({ confidenceRationale: event.target.value })}
              placeholder="Why this confidence level applies (e.g. primary peer-reviewed data vs field observation)"
            />
          </label>
          <label className="field">
            Claim contributor
            <input
              value={claim.contributor}
              onChange={event => update({ contributor: event.target.value })}
              placeholder="Name of the person who authored or supplied this claim"
            />
          </label>
          {claim.origin === 'ai-inferred' && (
            <>
              <p className="notice">AI origin remains attached after human editing or acceptance. Retain historical model provenance in later revisions. A claim counts only once a named human accepts it.</p>
              {baselineClaim?.modelVersion.trim() ? (
                <div className="stack">
                  <label className="field">
                    Recorded model lineage (historical attribution preserved)
                    <input readOnly value={claim.modelVersion} />
                  </label>
                  <div className="row">
                    <input
                      className="inline-input"
                      aria-label={`Replacement model version for ${label}`}
                      value={replacementModelInput}
                      onChange={e => setReplacementModelInput(e.target.value)}
                      placeholder="Append replacement model (optional)"
                    />
                    <button
                      type="button"
                      className="button secondary compact"
                      disabled={!replacementModelInput.trim()}
                      onClick={() => {
                        update({ modelVersion: appendModelVersion(claim.modelVersion, replacementModelInput) });
                        setReplacementModelInput('');
                      }}
                    >
                      Append model
                    </button>
                  </div>
                </div>
              ) : (
                <label className="field">
                  Model and version
                  <input value={claim.modelVersion} onChange={event => update({ modelVersion: event.target.value })} />
                </label>
              )}
              <p className="muted small">
                {claim.acceptedBy.trim()
                  ? `Accepted by ${claim.acceptedBy}. Editing this claim, its confidence included, clears the acceptance.`
                  : 'Not yet accepted. Accept AI claims from the Human review panel at the end of the record. Set the confidence there, with a note on what you checked.'}
              </p>
            </>
          )}
          {claim.origin !== 'ai-inferred' && claim.acceptedBy && <p className="muted">Acceptance recorded by: {claim.acceptedBy}</p>}
        </div>
      </details>
    </fieldset>
  );
}

export function ClaimView({ label, claim, sources, staleAcceptance, headingLevel = 4 }: Omit<ClaimEditorProps, 'onChange' | 'baselineClaim'> & { staleAcceptance?: boolean; headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  const aiPending = awaitsAcceptance(claim, staleAcceptance);
  // Drafts released before the cap carry a rating the AI gave itself. A rating changed since then is a person's.
  const uncounted = aiPending && Boolean(claim.text?.trim()) && (claim.confidence === 'medium' || claim.confidence === 'high');
  return (
    <div className="claim-view stack">
      <div className="row between">
        <Heading>{label}</Heading>
        <span className={`badge ${aiPending ? 'ai-pending' : ''}`}>
          {claim.origin}
          {staleAcceptance ? ' · edited since acceptance (re-review required)' : aiPending ? ' · awaiting human review' : ''}
        </span>
      </div>
      <p className={claim.text === null ? 'muted' : 'preserve-lines'}>
        {claim.text === null ? `Unknown — ${claim.unknownReason}` : claim.text}
      </p>
      <div className="row muted">
        <span>{aiPending && claim.text !== null ? 'Awaiting human confidence assessment' : `Confidence: ${claim.confidence}`}</span>
        {claim.contributor && <span>By {claim.contributor}</span>}
        {claim.modelVersion && <span>Model: {claim.modelVersion}</span>}
        {claim.acceptedBy && !staleAcceptance && <span>Accepted by {claim.acceptedBy}</span>}
        {claim.acceptedBy && staleAcceptance && <span className="muted">Prior acceptance ({claim.acceptedBy}) superseded by edit</span>}
      </div>
      {uncounted && (
        <details>
          <summary>Stored confidence does not count yet</summary>
          <p className="small muted">
            This revision stores {claim.confidence} confidence, set either by the AI that drafted it in an older release or by someone who edited it since. An AI claim counts as low until a named person accepts it, so accept it with the confidence you judge right.
          </p>
          {claim.confidenceRationale && <p className="small muted">{claim.confidenceRationale}</p>}
        </details>
      )}
      {!aiPending && claim.confidenceRationale && <p className="small muted">Confidence rationale: {claim.confidenceRationale}</p>}
      <ClaimSources claim={claim} sources={sources} />
    </div>
  );
}

export function ClaimSources({ claim, sources }: Pick<ClaimEditorProps, 'claim' | 'sources'>) {
  if (!claim.sourceIds.length) return null;
  return (
    <ul className="source-links">
      {claim.sourceIds.map(sourceId => {
        const source = sources.find(item => item.id === sourceId);
        const url = source && safeHttpUrl(source.url);
        return (
          <li key={sourceId}>
            {url ? <a href={url} target="_blank" rel="noopener noreferrer">{source?.title}</a> : source?.title ?? `Missing source: ${sourceId}`}
            {source?.locator && <span className="muted"> · {source.locator}</span>}
            {source && <SourceVerification source={source} compact />}
          </li>
        );
      })}
    </ul>
  );
}
