import { latestNodes } from '../../domain';
import type { Dependency } from '../../model';
import type { DraftFields } from './types';

export default function DependencyFields({ vault, draft, disabled, update }: DraftFields) {
  const otherNodes = latestNodes(vault).filter(item => item.id !== draft.id);

  return (
    <details data-section="dependencies">
      <summary>Dependencies · {draft.dependencies.length}</summary>
      <fieldset className="stack" disabled={disabled}>
        <legend>Dependencies</legend>
        <p className="muted">Prerequisites must form an acyclic chain. “Improves” links may form feedback loops. Pin a revision when the procedure depends on that exact version.</p>
        {draft.dependencies.map((dependency, index) => {
          const patchDependency = (patch: Partial<Dependency>) => update({
            dependencies: draft.dependencies.map((item, position) => position === index ? { ...item, ...patch } : item),
          });
          const versions = vault.nodes.filter(item => item.id === dependency.nodeId).sort((a, b) => b.version - a.version);
          return (
            <fieldset className="card stack" key={index}>
              <legend>Dependency {index + 1}</legend>
              <label className="field">
                Target node
                <select value={dependency.nodeId} onChange={event => patchDependency({ nodeId: event.target.value, version: null })}>
                  <option value="">Choose a node</option>
                  {otherNodes.map(item => <option key={item.id} value={item.id}>{item.title} · {item.id}</option>)}
                </select>
              </label>
              <div className="field-grid">
                <label className="field">
                  Relationship
                  <select value={dependency.type} onChange={event => patchDependency({ type: event.target.value as Dependency['type'] })}>
                    <option value="prerequisite">Prerequisite</option>
                    <option value="improves">Improves</option>
                  </select>
                </label>
                <label className="field">
                  Revision
                  <select value={dependency.version ?? ''} onChange={event => patchDependency({ version: event.target.value ? Number(event.target.value) : null })}>
                    <option value="">Follow latest revision</option>
                    {versions.map(item => <option key={item.revisionId} value={item.version}>Version {item.version}{item.archived ? ' (archived)' : ''}</option>)}
                  </select>
                </label>
              </div>
              <button className="button secondary" type="button" onClick={() => update({ dependencies: draft.dependencies.filter((_, position) => position !== index) })}>
                Remove dependency {index + 1}
              </button>
            </fieldset>
          );
        })}
        <button className="button secondary" type="button" disabled={!otherNodes.length} onClick={() => update({ dependencies: [...draft.dependencies, { nodeId: '', type: 'prerequisite', version: null }] })}>
          Add dependency
        </button>
      </fieldset>
    </details>
  );
}
