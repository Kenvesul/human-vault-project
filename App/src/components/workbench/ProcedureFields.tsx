import { emptyClaim } from '../../domain';
import { SENSES } from '../../model';
import type { ProcedureStep } from '../../model';
import ClaimEditor from '../ClaimEditor';
import { MediaEditor } from '../WorkbenchMedia';
import type { DraftFields } from './types';

export default function ProcedureFields({ vault, draft, baselineNode, disabled, update }: DraftFields) {
  const updateStep = (index: number, patch: Partial<ProcedureStep>) => update({
    steps: draft.steps.map((step, position) => position === index ? { ...step, ...patch } : step),
  });

  return (
    <details open data-section="procedure">
      <summary>Procedure · {draft.steps.length} step{draft.steps.length === 1 ? '' : 's'}</summary>
      <fieldset className="stack" disabled={disabled}>
        <legend>Procedure</legend>
        {draft.steps.map((step, index) => {
          const baseStep = baselineNode.steps.find(s => s.id === step.id);
          return (
            <details className="card" key={step.id} open>
              <summary>{index + 1}. {step.title || 'Untitled step'}</summary>
              <div className="stack">
                <label className="field">
                  Step {index + 1} title
                  <input value={step.title} onChange={event => updateStep(index, { title: event.target.value })} />
                </label>
                <ClaimEditor
                  label="Instructions"
                  claim={step.instructions}
                  baselineClaim={baseStep?.instructions}
                  onChange={instructions => updateStep(index, { instructions })}
                  sources={vault.sources}
                />
                <details>
                  <summary>Sensory cues</summary>
                  <div className="stack">
                    {SENSES.map(sense => (
                      <div className="stack" key={sense}>
                        <label className="row">
                          <input
                            type="checkbox"
                            checked={!!step.cues[sense]}
                            onChange={event => {
                              const cues = { ...step.cues };
                              if (event.target.checked) cues[sense] = emptyClaim();
                              else delete cues[sense];
                              updateStep(index, { cues });
                            }}
                          /> Record {sense} cue
                        </label>
                        {step.cues[sense] && (
                          <ClaimEditor
                            label={`${sense[0].toUpperCase()}${sense.slice(1)} cue`}
                            claim={step.cues[sense]}
                            baselineClaim={baseStep?.cues[sense]}
                            onChange={claim => updateStep(index, { cues: { ...step.cues, [sense]: claim } })}
                            sources={vault.sources}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </details>
                <details>
                  <summary>Failure modes · {step.failures.length}</summary>
                  <div className="stack">
                    {step.failures.map((failure, failureIndex) => {
                      const baseFailure = baselineNode.steps.flatMap(s => s.failures).find(f => f.id === failure.id);
                      const patchFailure = (patch: Partial<typeof failure>) => updateStep(index, {
                        failures: step.failures.map((item, position) => position === failureIndex ? { ...item, ...patch } : item),
                      });
                      return (
                        <fieldset className="card stack" key={failure.id}>
                          <legend>Failure {failureIndex + 1}</legend>
                          <label className="field">
                            Severity
                            <select value={failure.severity} onChange={event => patchFailure({ severity: event.target.value as typeof failure.severity })}>
                              <option>Low</option><option>Medium</option><option>High</option>
                            </select>
                          </label>
                          <ClaimEditor label="Failure description" claim={failure.description} baselineClaim={baseFailure?.description} onChange={description => patchFailure({ description })} sources={vault.sources} />
                          <ClaimEditor label="Cause" claim={failure.cause} baselineClaim={baseFailure?.cause} onChange={cause => patchFailure({ cause })} sources={vault.sources} />
                          <ClaimEditor label="Resolution" claim={failure.resolution} baselineClaim={baseFailure?.resolution} onChange={resolution => patchFailure({ resolution })} sources={vault.sources} />
                          <button className="button secondary" type="button" onClick={() => updateStep(index, { failures: step.failures.filter((_, position) => position !== failureIndex) })}>
                            Remove failure {failureIndex + 1}
                          </button>
                        </fieldset>
                      );
                    })}
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => updateStep(index, { failures: [...step.failures, { id: `failure-${crypto.randomUUID()}`, severity: 'Medium', description: emptyClaim(), cause: emptyClaim(), resolution: emptyClaim() }] })}
                    >
                      Add failure mode
                    </button>
                  </div>
                </details>
                <details>
                  <summary>Step media · {step.media.length}</summary>
                  <MediaEditor media={step.media} onChange={media => updateStep(index, { media })} />
                </details>
                <div className="row">
                  <button type="button" className="button secondary" disabled={index === 0} onClick={() => { const steps = [...draft.steps]; [steps[index - 1], steps[index]] = [steps[index], steps[index - 1]]; update({ steps }); }}>Move step {index + 1} up</button>
                  <button type="button" className="button secondary" disabled={index === draft.steps.length - 1} onClick={() => { const steps = [...draft.steps]; [steps[index + 1], steps[index]] = [steps[index], steps[index + 1]]; update({ steps }); }}>Move step {index + 1} down</button>
                  <button type="button" className="button secondary" onClick={() => update({ steps: draft.steps.filter((_, position) => position !== index) })}>Remove step {index + 1}</button>
                </div>
              </div>
            </details>
          );
        })}
        <button
          className="button secondary"
          type="button"
          onClick={() => update({ steps: [...draft.steps, { id: `step-${crypto.randomUUID()}`, title: '', instructions: emptyClaim(), cues: {}, failures: [], media: [] }] })}
        >
          Add procedure step
        </button>
      </fieldset>
    </details>
  );
}
