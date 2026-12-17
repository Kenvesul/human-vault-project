import { useMemo, useState } from 'react';
import { detectNearDuplicates, getAuditSummary, getPendingReviewItems, validateVault } from '../../domain';
import type { CatalogPanelProps, CurationQueueViewState } from './types';

const QUEUE_PAGE_SIZE = 20;

type Props = Pick<CatalogPanelProps, 'vault' | 'onOpenNode' | 'onOpenGlossaryTerm' | 'curationState' | 'onCurationStateChange'>;

export default function CurationQueue({ vault, onOpenNode, onOpenGlossaryTerm, curationState, onCurationStateChange }: Props) {
  const [localCurationState, setLocalCurationState] = useState<CurationQueueViewState>({ scope: 'all', query: '', page: 1 });
  const qState = curationState ?? localCurationState;
  const setQState = (patchState: Partial<CurationQueueViewState>) => {
    const next = { ...qState, ...patchState };
    if (onCurationStateChange) onCurationStateChange(next);
    else setLocalCurationState(next);
  };
  const audit = useMemo(() => getAuditSummary(vault), [vault]);
  const queue = useMemo(() => getPendingReviewItems(vault), [vault]);
  const duplicates = useMemo(() => detectNearDuplicates(vault), [vault]);
  const globalDiagnostics = useMemo(
    () => validateVault(vault).filter(d => d.severity === 'error' || !d.path.startsWith('nodes[')),
    [vault],
  );
  const nodeAiClaims = useMemo(() => queue.aiClaims.filter(c => c.entityType === 'node'), [queue]);
  const glossaryAiClaims = useMemo(() => queue.aiClaims.filter(c => c.entityType === 'glossary'), [queue]);
  const totalQueueTasks = queue.aiClaims.length + queue.proposedGlossary.length + queue.proposedTaxonomy.length;

  // Build unified reachable queue items for the selected scope.
  const qLower = qState.query.toLowerCase().trim();
  const nodeAiGroups = useMemo(() => {
    const byNode = new Map<string, { entityId: string; entityTitle: string; count: number; staleCount: number }>();
    for (const item of nodeAiClaims) {
      const existing = byNode.get(item.entityId) ?? { entityId: item.entityId, entityTitle: item.entityTitle, count: 0, staleCount: 0 };
      existing.count += 1;
      if (item.staleAcceptance) existing.staleCount += 1;
      byNode.set(item.entityId, existing);
    }
    return [...byNode.values()].filter(g => !qLower || `${g.entityId} ${g.entityTitle}`.toLowerCase().includes(qLower));
  }, [nodeAiClaims, qLower]);

  const glossaryAiGroups = useMemo(() => {
    const byTerm = new Map<string, { entityId: string; entityTitle: string; count: number; paths: string[] }>();
    for (const item of glossaryAiClaims) {
      const existing = byTerm.get(item.entityId) ?? { entityId: item.entityId, entityTitle: item.entityTitle, count: 0, paths: [] };
      existing.count += 1;
      existing.paths.push(item.claimPath);
      byTerm.set(item.entityId, existing);
    }
    return [...byTerm.values()].filter(g => !qLower || `${g.entityId} ${g.entityTitle}`.toLowerCase().includes(qLower));
  }, [glossaryAiClaims, qLower]);

  const filteredProposedTerms = useMemo(
    () => queue.proposedGlossary.filter(t => !qLower || `${t.id} ${t.name}`.toLowerCase().includes(qLower)),
    [queue.proposedGlossary, qLower],
  );
  const filteredProposedTax = useMemo(
    () => queue.proposedTaxonomy.filter(p => !qLower || `${p.id} ${p.value} ${p.kind}`.toLowerCase().includes(qLower)),
    [queue.proposedTaxonomy, qLower],
  );

  const pageOffset = (qState.page - 1) * QUEUE_PAGE_SIZE;
  if (!audit.totalActiveNodes && !totalQueueTasks && !duplicates.length && !globalDiagnostics.length) return null;

  return (
    <details open>
      <summary>
        Workspace integrity &amp; curation queue · {totalQueueTasks} tasks ({nodeAiClaims.length} node AI · {glossaryAiClaims.length} glossary AI · {queue.proposedGlossary.length} proposed terms · {queue.proposedTaxonomy.length} taxonomy)
      </summary>
      <div className="stack">
        <div className="audit-grid">
          <div className="card"><strong>{audit.tierCounts.Draft}</strong><span className="muted">Draft nodes</span></div>
          <div className="card"><strong>{audit.tierCounts['Internally consistent']}</strong><span className="muted">Internally consistent</span></div>
          <div className="card"><strong>{audit.tierCounts['Expert reviewed']}</strong><span className="muted">Expert reviewed</span></div>
          <div className="card"><strong>{audit.tierCounts['Physically replicated']}</strong><span className="muted">Physically replicated</span></div>
          <div className="card"><strong>{audit.sourcedClaims} / {audit.totalClaims - audit.explicitUnknowns}</strong><span className="muted">Asserted node claims sourced</span></div>
          <div className="card"><strong>{audit.explicitUnknowns}</strong><span className="muted">Explicit unknowns</span></div>
          <div className="card"><strong>{nodeAiClaims.length}</strong><span className="muted">Node AI claims awaiting review</span></div>
          <div className="card"><strong>{glossaryAiClaims.length}</strong><span className="muted">Glossary AI claims awaiting review</span></div>
          <div className="card"><strong>{queue.proposedGlossary.length}</strong><span className="muted">Proposed glossary terms</span></div>
          <div className="card"><strong>{queue.proposedTaxonomy.length}</strong><span className="muted">Proposed taxonomy items</span></div>
          <div className="card"><strong>{audit.sourceRightsCounts['reuse-permitted']}</strong><span className="muted">Reuse-permitted sources</span></div>
        </div>

        <div className="stack">
          <div className="row between">
            <div className="tabs" role="tablist" aria-label="Curation queue scopes">
              <button type="button" className={`button compact ${qState.scope === 'all' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'all', page: 1 })}>All ({totalQueueTasks})</button>
              <button type="button" className={`button compact ${qState.scope === 'node-ai' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'node-ai', page: 1 })}>Node AI ({nodeAiClaims.length})</button>
              <button type="button" className={`button compact ${qState.scope === 'glossary-ai' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'glossary-ai', page: 1 })}>Glossary AI ({glossaryAiClaims.length})</button>
              <button type="button" className={`button compact ${qState.scope === 'terms' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'terms', page: 1 })}>Terms ({queue.proposedGlossary.length})</button>
              <button type="button" className={`button compact ${qState.scope === 'taxonomy' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'taxonomy', page: 1 })}>Taxonomy ({queue.proposedTaxonomy.length})</button>
              <button type="button" className={`button compact ${qState.scope === 'duplicates' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'duplicates', page: 1 })}>Duplicates ({duplicates.length})</button>
              <button type="button" className={`button compact ${qState.scope === 'warnings' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'warnings', page: 1 })}>Workspace audit ({globalDiagnostics.length})</button>
            </div>
          </div>
          <label className="field">
            Filter queue items
            <input type="search" value={qState.query} onChange={e => setQState({ query: e.target.value, page: 1 })} placeholder="Filter by ID, title, or term name" />
          </label>
        </div>

        {(qState.scope === 'all' || qState.scope === 'node-ai') && nodeAiGroups.length > 0 && (
          <section className="stack">
            <h4>Pending node AI-inferred claims ({nodeAiClaims.length} claims across {nodeAiGroups.length} nodes)</h4>
            <div className="row">
              {nodeAiGroups.slice(pageOffset, pageOffset + QUEUE_PAGE_SIZE).map(item => (
                <button key={item.entityId} type="button" className="button secondary compact" onClick={() => onOpenNode?.(item.entityId)}>
                  {item.entityId} · {item.entityTitle} ({item.count}{item.staleCount ? `, ${item.staleCount} edited` : ''})
                </button>
              ))}
            </div>
            {nodeAiGroups.length > QUEUE_PAGE_SIZE && (
              <div className="row">
                <button type="button" className="button secondary compact" disabled={qState.page <= 1} onClick={() => setQState({ page: qState.page - 1 })}>Previous</button>
                <span className="muted">Page {qState.page} of {Math.ceil(nodeAiGroups.length / QUEUE_PAGE_SIZE)}</span>
                <button type="button" className="button secondary compact" disabled={pageOffset + QUEUE_PAGE_SIZE >= nodeAiGroups.length} onClick={() => setQState({ page: qState.page + 1 })}>Next</button>
              </div>
            )}
          </section>
        )}

        {(qState.scope === 'all' || qState.scope === 'glossary-ai') && glossaryAiGroups.length > 0 && (
          <section className="stack">
            <h4>Pending glossary AI-inferred definitions &amp; substitutions ({glossaryAiClaims.length} claims across {glossaryAiGroups.length} terms)</h4>
            <div className="row">
              {glossaryAiGroups.slice(0, 40).map(item => (
                <button key={item.entityId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(item.entityId)}>
                  {item.entityId} · {item.entityTitle} ({item.count}: {item.paths.join(', ')})
                </button>
              ))}
            </div>
          </section>
        )}

        {(qState.scope === 'all' || qState.scope === 'terms') && filteredProposedTerms.length > 0 && (
          <section className="stack">
            <h4>Proposed glossary terms awaiting maintainer decision ({filteredProposedTerms.length})</h4>
            <div className="row">
              {filteredProposedTerms.slice(0, 40).map(term => (
                <button key={term.revisionId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(term.id)}>
                  {term.id} · {term.name} ({term.category})
                </button>
              ))}
            </div>
          </section>
        )}

        {(qState.scope === 'all' || qState.scope === 'taxonomy') && filteredProposedTax.length > 0 && (
          <section className="stack">
            <h4>Proposed taxonomy changes ({filteredProposedTax.length})</h4>
            <div className="row">
              {filteredProposedTax.map(prop => (
                <button key={prop.revisionId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(prop.id)}>
                  {prop.kind}{prop.branch ? ` (${prop.branch})` : ''}: {prop.value}
                </button>
              ))}
            </div>
          </section>
        )}

        {(qState.scope === 'all' || qState.scope === 'duplicates') && duplicates.length > 0 && (
          <section className="stack">
            <h4>Near-duplicate check ({duplicates.length})</h4>
            <ul className="source-links">
              {duplicates.slice(0, 20).map((dup, idx) => (
                <li key={idx}>
                  <strong>{dup.kind}</strong>:{' '}
                  <button type="button" className="link-btn" onClick={() => dup.kind === 'node' ? onOpenNode?.(dup.leftId) : onOpenGlossaryTerm?.(dup.leftId)}>
                    {dup.leftName} ({dup.leftId})
                  </button>
                  {' ↔ '}
                  <button type="button" className="link-btn" onClick={() => dup.kind === 'node' ? onOpenNode?.(dup.rightId) : onOpenGlossaryTerm?.(dup.rightId)}>
                    {dup.rightName} ({dup.rightId})
                  </button>
                  {' · '}{Math.round(dup.similarity * 100)}% overlap
                </li>
              ))}
            </ul>
          </section>
        )}

        {(qState.scope === 'warnings') && (
          <section className="stack">
            <h4>Workspace-level audit findings ({globalDiagnostics.length})</h4>
            {!globalDiagnostics.length ? <p className="muted">No workspace-level errors or non-node warnings.</p> : (
              <ul className="diagnostics" style={{ maxHeight: '260px', overflow: 'auto' }}>
                {globalDiagnostics.slice(0, 120).map((d, idx) => <li key={idx} className={d.severity}><strong>{d.severity}</strong> · {d.path}: {d.message}</li>)}
              </ul>
            )}
          </section>
        )}
      </div>
    </details>
  );
}
