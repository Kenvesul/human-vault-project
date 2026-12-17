import { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, List, Plus, ArrowRight, Archive, BookOpen, X } from 'lucide-react';
import type { EvidenceTier, Vault } from '../model';
import { EPOCHS, MAJORS } from '../model';
import { latestNodes } from '../domain';
import { indexNodes, searchNodes } from '../nodeSearch';
import NodeSearch from './NodeSearch';
import GraphView from './graph/GraphView';
import { tierClass } from './graph/tierClass';

interface Props {
  vault: Vault;
  tiers: ReadonlyMap<string, EvidenceTier>;
  pendingNodeIds: ReadonlySet<string>;
  selectedId: string | null;
  onSelect: (id: string, version?: number | null) => void;
  onMove: (id: string, x: number, y: number) => Promise<void>;
  onResetLayout?: () => Promise<void>;
  onCreate: () => void;
  busy: boolean;
}

export default function Explorer({ vault, tiers, pendingNodeIds, selectedId, onSelect, onMove, onResetLayout, onCreate, busy }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [epochFilter, setEpochFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [sortBy, setSortBy] = useState<'added' | 'id' | 'title' | 'recent'>('added');
  const [view, setView] = useState<'list' | 'graph'>('list');
  const [archived, setArchived] = useState(false);
  const selectedCard = useRef<HTMLButtonElement>(null);
  const lastCard = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (selectedId && selectedCard.current) {
      const card = selectedCard.current;
      lastCard.current = card;
      const list = card.parentElement;
      if (list) list.scrollTop = card.offsetTop - (list.clientHeight - card.offsetHeight) / 2;
    } else if (!selectedId && lastCard.current) {
      lastCard.current.focus();
      lastCard.current = null;
    }
  }, [selectedId, view]);

  const all = useMemo(() => latestNodes(vault, archived), [vault, archived]);
  const searchIndex = useMemo(() => indexNodes(all), [all]);
  const nodes = useMemo(() => {
    const filtered = searchNodes(searchIndex, query).filter(n => {
      const tier = tiers.get(n.revisionId) ?? 'Draft';
      if (category && !n.id.startsWith(category)) return false;
      if (epochFilter && n.epoch !== epochFilter) return false;
      if (tierFilter && tier !== tierFilter) return false;
      return true;
    });
    if (sortBy === 'id') return filtered.sort((a, b) => a.id.localeCompare(b.id));
    if (sortBy === 'title') {
      return filtered.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id));
    }
    if (sortBy === 'recent') {
      return filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
    return filtered;
  }, [searchIndex, tiers, category, epochFilter, tierFilter, query, sortBy]);

  const hasFilters = Boolean(query || category || epochFilter || tierFilter || archived);
  const hiddenSelection = selectedId && !nodes.some(node => node.id === selectedId)
    ? latestNodes(vault, true).find(node => node.id === selectedId)
    : null;

  function resetFilters(includeArchived = false) {
    setQuery('');
    setCategory('');
    setEpochFilter('');
    setTierFilter('');
    setArchived(includeArchived);
  }

  return (
    <section className="explorer panel" aria-label="Knowledge explorer">
      <div className="panel-header">
        <div>
          <h2>Collection <span className="count" role="status">{nodes.length}{hasFilters && ` of ${all.length}`}</span></h2>
        </div>
        <div className="segmented" aria-label="Explorer view">
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            <List size={17} aria-hidden="true" />
            <span className="segmented-label">List</span>
          </button>
          <button type="button" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>
            <GitBranch size={17} aria-hidden="true" />
            <span className="segmented-label">Graph</span>
          </button>
        </div>
      </div>
      <div className="explorer-filters">
        <div className="row">
          <NodeSearch value={query} onChange={setQuery} placeholder="Search titles, IDs, tags or summaries…" />
          {Boolean(category || epochFilter || tierFilter || archived) && (
            <button
              type="button"
              className="button secondary compact"
              onClick={() => resetFilters()}
            >
              <X size={13} aria-hidden="true" /> Reset filters
            </button>
          )}
        </div>
        <div className="row">
          <label className="filter-field">
            <span className="sr-only">Category</span>
            <select value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">All branches</option>
              {Object.entries(MAJORS).map(([key, value]) => <option key={key} value={key}>{key} · {value}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span className="sr-only">Epoch</span>
            <select value={epochFilter} onChange={e => setEpochFilter(e.target.value)}>
              <option value="">All epochs</option>
              {EPOCHS.map(epoch => <option key={epoch} value={epoch}>{epoch}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span className="sr-only">Evidence tier</span>
            <select value={tierFilter} onChange={e => setTierFilter(e.target.value)}>
              <option value="">All tiers</option>
              <option value="Draft">Draft</option>
              <option value="Internally consistent">Internally consistent</option>
              <option value="Expert reviewed">Expert reviewed</option>
              <option value="Physically replicated">Physically replicated</option>
            </select>
          </label>
          <label className="filter-field">
            <span className="sr-only">Sort order</span>
            <select value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}>
              <option value="added">Sort: Added</option>
              <option value="id">Sort: ID</option>
              <option value="title">Sort: Title</option>
              <option value="recent">Sort: Recent</option>
            </select>
          </label>
          <label className="check-label">
            <input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />
            <Archive size={14} aria-hidden="true" /> Archived
          </label>
        </div>
      </div>
      {hiddenSelection && (
        <div className="row between hidden-selection">
          <span className="muted">The filters hide {hiddenSelection.id}.</span>
          <button className="link-btn" type="button" onClick={() => resetFilters(hiddenSelection.archived)}>Show selected node</button>
        </div>
      )}
      {nodes.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><BookOpen size={28} /></div>
          <h3>{all.length ? 'No matching nodes' : 'A place for knowledge that lasts'}</h3>
          <p>{all.length ? 'Try another search, branch, epoch, or evidence tier.' : 'Start with a draft. Record what you know, where it came from, and what still needs to be learned.'}</p>
          {!all.length && <button className="button primary" onClick={onCreate}><Plus size={16} /> Create your first node</button>}
        </div>
      ) : view === 'list' ? (
        <div className="node-list">
          {nodes.map(node => {
            const tier = tiers.get(node.revisionId) ?? 'Draft';
            const branchLabel = MAJORS[node.id[0] as keyof typeof MAJORS];
            const prerequisites = node.dependencies.filter(d => d.type === 'prerequisite').length;
            return (
              <button
                className={`node-card ${selectedId === node.id ? 'selected' : ''}`}
                ref={selectedId === node.id ? selectedCard : undefined}
                aria-current={selectedId === node.id || undefined}
                key={node.id}
                onClick={() => onSelect(node.id)}
              >
                <div className="row between">
                  <div className="row" style={{ gap: '6px' }}>
                    <span className="record-id">{node.id}</span>
                    {branchLabel && <span className="branch-pill">{branchLabel}</span>}
                  </div>
                  <span className="revision">v{node.version} · {node.epoch}{node.archived ? ' · Archived' : ''}</span>
                </div>
                <h3>{node.title || 'Untitled draft'}</h3>
                <p>{node.summary.text || node.summary.unknownReason || 'No summary recorded yet.'}</p>
                <div className="row between">
                  <div className="row" style={{ gap: '6px' }}>
                    <span className={`badge ${tierClass(tier)}`}>{tier}</span>
                    {pendingNodeIds.has(node.id) && <span className="badge ai-pending">Unreviewed AI claims</span>}
                  </div>
                  <span className="node-link">
                    <span>{prerequisites} prerequisite{prerequisites !== 1 && 's'}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <GraphView
          vault={vault} nodes={nodes} all={all} tiers={tiers} selectedId={selectedId}
          busy={busy} onSelect={onSelect} onMove={onMove} onResetLayout={onResetLayout}
        />
      )}
    </section>
  );
}
