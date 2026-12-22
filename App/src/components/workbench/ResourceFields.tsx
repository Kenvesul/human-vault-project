import { emptyClaim, latestGlossary } from '../../domain';
import type { ResourceAmount } from '../../model';
import ClaimEditor from '../ClaimEditor';
import type { DraftFields } from './types';

export default function ResourceFields({ vault, draft, baselineNode, disabled, update }: DraftFields) {
  const glossary = latestGlossary(vault);

  function resourcesEditor(kind: 'inputs' | 'outputs') {
    const resources = draft[kind];
    const baseResources = baselineNode[kind];
    const patchResource = (index: number, patch: Partial<ResourceAmount>) => update({
      [kind]: resources.map((resource, position) => position === index ? { ...resource, ...patch } : resource),
    });
    return (
      <div className="stack">
        {resources.map((resource, index) => (
          <fieldset className="card stack" key={index}>
            <legend>{kind === 'inputs' ? 'Input' : 'Output'} {index + 1}</legend>
            <label className="field">
              Glossary item
              <select value={resource.glossaryId} onChange={event => patchResource(index, { glossaryId: event.target.value })}>
                <option value="">Choose a glossary item</option>
                {glossary.map(entry => <option key={entry.id} value={entry.id}>{entry.name} · {entry.category}{entry.state === 'proposed' ? ' (proposed)' : ''}</option>)}
              </select>
            </label>
            <div className="field-grid">
              <label className="field">
                Quantity
                <input value={resource.quantity} onChange={event => patchResource(index, { quantity: event.target.value })} placeholder="Amount, range, or unknown" />
              </label>
              <label className="field">
                Unit
                <input value={resource.unit} onChange={event => patchResource(index, { unit: event.target.value })} placeholder="Unit or unknown" />
              </label>
            </div>
            <ClaimEditor
              label="Resource specification"
              claim={resource.specification}
              baselineClaim={baseResources.find(b => b.glossaryId === resource.glossaryId)?.specification}
              onChange={claim => patchResource(index, { specification: claim })}
              sources={vault.sources}
            />
            <button className="button secondary" type="button" onClick={() => update({ [kind]: resources.filter((_, position) => position !== index) })}>
              Remove {kind === 'inputs' ? 'input' : 'output'} {index + 1}
            </button>
          </fieldset>
        ))}
        <button
          className="button secondary"
          type="button"
          disabled={!glossary.length}
          onClick={() => update({ [kind]: [...resources, { glossaryId: '', quantity: 'unknown', unit: 'unknown', specification: emptyClaim() }] })}
        >
          Add {kind === 'inputs' ? 'input' : 'output'}
        </button>
        {!glossary.length && <p className="muted">Create glossary entries before adding resources.</p>}
      </div>
    );
  }

  return (
    <details data-section="resources">
      <summary>Inputs, outputs, and tools</summary>
      <fieldset className="stack" disabled={disabled}>
        <legend>Resources</legend>
        <h3>Inputs</h3>
        {resourcesEditor('inputs')}
        <h3>Outputs</h3>
        {resourcesEditor('outputs')}
        <label className="field">
          Tools (Ctrl or Command selects multiple)
          <select multiple size={4} value={draft.tools} onChange={event => update({ tools: Array.from(event.target.selectedOptions, option => option.value) })}>
            {glossary.filter(entry => entry.category === 'Tool').map(entry => <option key={entry.id} value={entry.id}>{entry.name}{entry.state === 'proposed' ? ' (proposed)' : ''}</option>)}
          </select>
        </label>
        <ClaimEditor
          label="Output specification"
          claim={draft.outputSpecification}
          baselineClaim={baselineNode.outputSpecification}
          onChange={outputSpecification => update({ outputSpecification })}
          sources={vault.sources}
        />
      </fieldset>
    </details>
  );
}
