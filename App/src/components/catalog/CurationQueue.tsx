import { useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { IS_DEMO } from '../../demo';
import { reviewDashboard, reviewPage, queueLabels, type ReviewRow } from './reviewQueue';
import type { CatalogPanelProps, CurationQueueViewState } from './types';
import './review.css';

type Props = Pick<CatalogPanelProps, 'vault' | 'onOpenNode' | 'onOpenGlossaryTerm' | 'onOpenSource' | 'curationState' | 'onCurationStateChange'>;
type Scope = CurationQueueViewState['scope'];
const scopes = Object.keys(queueLabels) as Scope[];

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div className="review-progress">
      <span>{label}</span>
      <strong>{done} <small>of {total}</small></strong>
      <progress aria-label={label} max={total || 1} value={done} />
    </div>
  );
}

export default function CurationQueue({ vault, onOpenNode, onOpenGlossaryTerm, onOpenSource, curationState, onCurationStateChange }: Props) {
  const [local, setLocal] = useState<CurationQueueViewState>({ scope: 'all', query: '', page: 1 });
  const state = curationState ?? local;
  const { audit, counts, rows, checked, flagged } = useMemo(() => reviewDashboard(vault), [vault]);
  const result = useMemo(() => reviewPage(rows, state), [rows, state]);
  const { items, page, pages, start, total } = result;
  const accepted = audit.acceptedAiClaims + audit.acceptedGlossaryAiClaims;
  const taskScope = !['warnings', 'duplicates', 'sources'].includes(state.scope);

  function update(patch: Partial<CurationQueueViewState>) {
    const next = { ...state, page: 1, ...patch };
    if (onCurationStateChange) onCurationStateChange(next);
    else setLocal(next);
  }

  function open(target: NonNullable<ReviewRow['target']>) {
    if (target.kind === 'node') onOpenNode?.(target.id);
    else if (target.kind === 'source') onOpenSource?.(target.id);
    else onOpenGlossaryTerm?.(target.id);
  }

  return (
    <section className="review-dashboard stack" aria-label="Review dashboard">
      <div className="row between">
        <p className="muted">{counts['node-ai']} node AI · {counts['glossary-ai']} glossary AI · {counts.terms} proposed terms · {counts.taxonomy} taxonomy</p>
        <span className="badge">{counts.all} pending tasks</span>
      </div>
      <div className="review-metrics">
        <Progress label="AI claims accepted" done={accepted} total={accepted + counts['node-ai'] + counts['glossary-ai']} />
        <Progress label="Node claims with sources" done={audit.sourcedClaims} total={audit.totalClaims - audit.explicitUnknowns} />
        <Progress label="Citations confirmed" done={checked} total={vault.sources.length} />
      </div>
      <details className="review-breakdown">
        <summary>Evidence tiers and coverage</summary>
        <div className="audit-grid">
          {Object.entries(audit.tierCounts).map(([tier, count]) => (
            <div className="card" key={tier}><strong>{count}</strong><span className="muted">{tier}</span></div>
          ))}
          <div className="card"><strong>{audit.explicitUnknowns}</strong><span className="muted">Explicit unknowns</span></div>
          <div className="card"><strong>{audit.sourceRightsCounts['reuse-permitted']}</strong><span className="muted">Reuse-permitted sources</span></div>
        </div>
      </details>
      {flagged > 0 && (
        <button type="button" className="link-btn" onClick={() => update({ scope: 'sources', query: '', sort: 'priority' })}>
          {flagged} citation {flagged === 1 ? 'discrepancy' : 'discrepancies'} to investigate
        </button>
      )}
      <div className="review-scopes" role="group" aria-label="Curation queue scopes">
        {scopes.map(scope => (
          <button type="button" key={scope} aria-pressed={state.scope === scope} onClick={() => update({ scope })}>
            {queueLabels[scope]} <span>{counts[scope]}</span>
          </button>
        ))}
      </div>
      <div className="review-tools">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Filter queue items" placeholder="Search ID, title or source"
            value={state.query} onChange={event => update({ query: event.target.value })}
            onKeyDown={event => { if (event.key === 'Escape') update({ query: '' }); }} />
        </label>
        <label className="filter-field">
          <span className="sr-only">Sort queue</span>
          <select value={state.sort ?? 'priority'} onChange={event => update({ sort: event.target.value as CurationQueueViewState['sort'] })}>
            <option value="priority">Priority first</option>
            <option value="most">Most tasks first</option>
            <option value="fewest">Fewest tasks first</option>
            <option value="title">Title A–Z</option>
          </select>
        </label>
      </div>
      {state.scope === 'sources' && <p className="muted">Open a citation to inspect its history and the records using it. {IS_DEMO && 'Record checks in the local edition.'}</p>}
      <div className="row between">
        <span className="muted" role="status">
          {total ? `Showing ${start + 1}–${start + items.length} of ${total} items` : 'No matching items'}
          {taskScope && ` · ${result.tasks} task${result.tasks === 1 ? '' : 's'}`}
        </span>
        {pages > 1 && (
          <div className="row review-pager">
            <button type="button" className="icon-button" aria-label="Previous page" disabled={page === 1} onClick={() => update({ page: page - 1 })}><ChevronLeft size={16} /></button>
            <span>Page {page} of {pages}</span>
            <button type="button" className="icon-button" aria-label="Next page" disabled={page === pages} onClick={() => update({ page: page + 1 })}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>
      {!total ? (
        <div className="review-empty">
          <p>{state.query.trim() ? 'Try a different search or another queue.' : 'No outstanding items in this queue.'}</p>
          {state.query && <button type="button" className="button secondary compact" onClick={() => update({ query: '' })}><X size={14} /> Clear search</button>}
        </div>
      ) : (
        <ul className="review-items" aria-label="Review queue">
          {items.map(({ scope, id, title, target, related, detail, priority }, index) => (
            <li key={`${scope}-${id}-${index}`}>
              {target && related ? (
                <div className="review-pair">
                  <button type="button" className="link-btn" onClick={() => open(target)}>{title} · {id}</button>
                  <span>↔</span>
                  <button type="button" className="link-btn" onClick={() => open(related)}>{related.title} · {related.id}</button>
                  <span className="muted">{detail}</span>
                </div>
              ) : target ? (
                <button type="button" className="review-entry" onClick={() => open(target)}>
                  <span className="record-id">{id}</span>
                  <span className="review-title">{title}</span>
                  <span className="review-meta">
                    {state.scope === 'all' && <span>{queueLabels[scope]}</span>}
                    <span className={priority ? 'badge ai-pending' : 'badge'}>{detail}{priority > 0 && scope !== 'sources' ? ` · ${priority} edited` : ''}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <div className="review-diagnostic"><span className="record-id">{id}</span><p><strong>{detail}</strong> · {title}</p></div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
