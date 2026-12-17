import { latestGlossary } from '../../domain';
import { SENSES } from '../../model';
import { ClaimView } from '../ClaimEditor';
import { MediaView } from '../WorkbenchMedia';
import type { RecordProps } from './types';

interface Props extends RecordProps {
  staleSet: ReadonlySet<string>;
}

export function Resources({ vault, shown, staleSet }: Props) {
  const glossary = latestGlossary(vault);

  function resourceView(kind: 'inputs' | 'outputs', label: string) {
    const resources = shown[kind];
    return (
      <section className="stack">
        <h3>{label}</h3>
        {!resources.length && <p className="muted">No {label.toLowerCase()} recorded.</p>}
        {resources.map((resource, index) => (
          <div className="card" key={index}>
            <h4>{glossary.find(entry => entry.id === resource.glossaryId)?.name ?? resource.glossaryId}</h4>
            <p>{resource.quantity} {resource.unit}</p>
            <ClaimView label="Specification" claim={resource.specification} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:${kind}[${index}].specification`)} />
          </div>
        ))}
      </section>
    );
  }

  return (
    <details>
      <summary>Resources and output specification</summary>
      <div className="stack">
        {resourceView('inputs', 'Inputs')}
        {resourceView('outputs', 'Outputs')}
        <section>
          <h3>Tools</h3>
          {shown.tools.length ? <ul>{shown.tools.map(id => <li key={id}>{glossary.find(entry => entry.id === id)?.name ?? id}</li>)}</ul> : <p className="muted">No tools recorded.</p>}
        </section>
        <ClaimView label="Output specification" claim={shown.outputSpecification} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:outputSpecification`)} />
      </div>
    </details>
  );
}

export function Procedure({ vault, shown, staleSet }: Props) {
  return (
    <>
      <section className="stack">
        <h3>Procedure</h3>
        {!shown.steps.length && <p className="muted">No procedure steps recorded.</p>}
        {shown.steps.map((step, index) => (
          <details className="card" key={step.id} open>
            <summary>{index + 1}. {step.title}</summary>
            <div className="stack">
              <ClaimView label="Instructions" claim={step.instructions} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:steps[${index}].instructions`)} />
              {SENSES.map(sense => step.cues[sense] && (
                <ClaimView key={sense} label={`${sense[0].toUpperCase()}${sense.slice(1)} cue`} claim={step.cues[sense]} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:steps[${index}].cues.${sense}`)} />
              ))}
              {step.failures.map((failure, failureIndex) => (
                <details key={failure.id}>
                  <summary>Failure {failureIndex + 1} · {failure.severity} severity</summary>
                  <ClaimView label="Description" claim={failure.description} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:steps[${index}].failures[${failureIndex}].description`)} />
                  <ClaimView label="Cause" claim={failure.cause} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:steps[${index}].failures[${failureIndex}].cause`)} />
                  <ClaimView label="Resolution" claim={failure.resolution} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:steps[${index}].failures[${failureIndex}].resolution`)} />
                </details>
              ))}
              <MediaView media={step.media} label={`Step ${index + 1} media`} />
            </div>
          </details>
        ))}
      </section>
      <details open>
        <summary>Safety and success criteria</summary>
        <div className="stack">
          {!shown.safety.length && <p className="notice">Safety has not been documented.</p>}
          {shown.safety.map((claim, index) => <ClaimView key={index} label={`Safety ${index + 1}`} claim={claim} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:safety[${index}]`)} />)}
          {!shown.successCriteria.length && <p className="muted">Success criteria have not been documented.</p>}
          {shown.successCriteria.map((claim, index) => <ClaimView key={index} label={`Success criterion ${index + 1}`} claim={claim} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:successCriteria[${index}]`)} />)}
        </div>
      </details>
    </>
  );
}
