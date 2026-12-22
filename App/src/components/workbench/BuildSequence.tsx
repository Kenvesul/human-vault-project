import { useMemo } from 'react';
import { getChainBillOfMaterials, getDependents, getPrerequisiteChain, latestNodes, resolveNodeRevision } from '../../domain';
import type { NodeWorkbenchProps, RecordProps } from './types';

type Props = RecordProps & Pick<NodeWorkbenchProps, 'onSelect'>;

export function BuildSequence({ shown, vault, onSelect }: Props) {
  const prerequisiteChain = useMemo(() => getPrerequisiteChain(shown, vault), [shown, vault]);
  const dependents = useMemo(() => getDependents(shown.id, vault), [shown, vault]);
  const bom = useMemo(() => getChainBillOfMaterials(shown, vault), [shown, vault]);
  const hasPinnedHistoryEdges = shown.dependencies.some(d => d.version !== null);
  const hasFeedbackEdges = shown.dependencies.some(d => d.type === 'improves');
  if (!prerequisiteChain.length && !bom.length && !dependents.length) return null;

  return (
    <details>
      <summary>Build sequence, dependents &amp; full bill of materials ({prerequisiteChain.length} prereqs · {bom.length} items)</summary>
      <div className="stack">
        {(hasPinnedHistoryEdges || hasFeedbackEdges) && (
          <p className="muted">
            Exact-revision prerequisite closure ({hasPinnedHistoryEdges ? 'includes pinned historical targets' : 'latest targets'}{hasFeedbackEdges ? '; improvement feedback links excluded from prerequisite depth' : ''}).
          </p>
        )}
        {prerequisiteChain.length > 0 && (
          <section className="stack">
            <h4>Ordered prerequisite build chain</h4>
            <ol className="chain-list">
              {prerequisiteChain.map((item, idx) => (
                <li key={item.node.revisionId} className="row">
                  <span className="record-id">{idx + 1}. {item.node.id}</span>
                  <button type="button" className="button secondary compact" onClick={() => onSelect(item.node.id, item.pinnedVersion)}>
                    {item.node.title}
                  </button>
                  <span className="muted">
                    v{item.node.version} · depth {item.depth}
                    {item.node.archived ? ' · Archived' : ''}
                    {item.directFor.length ? ` · for ${item.directFor.join(', ')}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {dependents.length > 0 && (
          <section className="stack">
            <h4>Unlocks / referenced by ({dependents.length})</h4>
            <div className="stack">
              {dependents.map((rel, idx) => (
                <div key={idx} className="row">
                  <span className="badge">{rel.type}</span>
                  <button type="button" className="button secondary compact" onClick={() => onSelect(rel.node.id)}>
                    {rel.node.title} ({rel.node.id})
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
        {bom.length > 0 && (
          <section className="stack">
            <h4>Full-chain bill of materials &amp; tools</h4>
            <div className="table-scroll">
              <table className="bom-table">
                <thead><tr><th>Item</th><th>Role</th><th>Used in</th></tr></thead>
                <tbody>
                  {bom.map(item => (
                    <tr key={`${item.role}:${item.glossaryId}`}>
                      <td><strong>{item.name}</strong> <span className="record-id">{item.glossaryId}</span></td>
                      <td><span className="badge">{item.role}</span></td>
                      <td>
                        <div className="row" style={{ gap: '6px' }}>
                          {item.usages.map(u => (
                            <button
                              key={u.revisionId}
                              type="button"
                              className="button secondary compact"
                              onClick={() => onSelect(u.nodeId, u.version)}
                            >
                              {u.nodeId} v{u.version}: {u.quantity} {u.unit}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </details>
  );
}

export function Dependencies({ shown, vault, onSelect }: Props) {
  const latestById = useMemo(() => new Map(latestNodes(vault, true).map(item => [item.id, item])), [vault]);

  return (
    <section className="stack">
      <h3>Dependencies</h3>
      {!shown.dependencies.length && <p className="muted">No dependencies recorded.</p>}
      {shown.dependencies.map((dependency, index) => {
        const resolvedTarget = resolveNodeRevision(vault, dependency.nodeId, dependency.version);
        const latestTarget = latestById.get(dependency.nodeId);
        const targetTitle = resolvedTarget?.title || dependency.nodeId;
        const versionArchiveLabel = resolvedTarget?.archived
          ? ` · Archived revision`
          : dependency.version !== null && latestTarget?.archived
            ? ` · Latest v${latestTarget.version} is archived`
            : '';
        return (
          <div className="row" key={index}>
            <span className="badge">{dependency.type}</span>
            <button className="button secondary" type="button" onClick={() => onSelect(dependency.nodeId, dependency.version)}>
              {targetTitle}
            </button>
            <span className="muted">
              {dependency.version === null ? 'Latest revision' : `Pinned to version ${dependency.version}`}
              {versionArchiveLabel}
            </span>
          </div>
        );
      })}
    </section>
  );
}
