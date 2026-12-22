import { emptyClaim } from '../../domain';
import ClaimEditor from '../ClaimEditor';
import type { DraftFields } from './types';

export default function CriteriaFields({ vault, draft, baselineNode, disabled, update }: DraftFields) {
  function claimListEditor(kind: 'safety' | 'successCriteria', label: string) {
    const claims = draft[kind];
    const baseClaims = baselineNode[kind];
    return (
      <div className="stack">
        {claims.map((claim, index) => (
          <div className="card stack" key={index}>
            <ClaimEditor
              label={`${label} ${index + 1}`}
              claim={claim}
              baselineClaim={baseClaims[index]}
              onChange={value => update({ [kind]: claims.map((item, position) => position === index ? value : item) })}
              sources={vault.sources}
            />
            <button type="button" className="button secondary" onClick={() => update({ [kind]: claims.filter((_, position) => position !== index) })}>
              Remove {label.toLowerCase()} {index + 1}
            </button>
          </div>
        ))}
        <button type="button" className="button secondary" onClick={() => update({ [kind]: [...claims, emptyClaim()] })}>
          Add {label.toLowerCase()}
        </button>
      </div>
    );
  }

  return (
    <details data-section="criteria">
      <summary>Safety and success criteria</summary>
      <fieldset className="stack" disabled={disabled}>
        <legend>Criteria</legend>
        <h3>Safety</h3>
        {claimListEditor('safety', 'Safety statement')}
        <h3>Success criteria</h3>
        {claimListEditor('successCriteria', 'Success criterion')}
      </fieldset>
    </details>
  );
}
