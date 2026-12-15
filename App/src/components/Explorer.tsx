import { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, List, Minus, Plus, RotateCcw, Scan, ArrowRight, Archive, BookOpen, X } from 'lucide-react';
import type { EvidenceTier, Vault, VaultNode } from '../model';
import { EPOCHS, MAJORS } from '../model';
import { getDependents, getPrerequisiteChain, latestNodes, resolveNodeRevision } from '../domain';
import { indexNodes, searchNodes } from '../nodeSearch';
import NodeSearch from './NodeSearch';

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

function tierClass(tier: EvidenceTier): string {
  if (tier === 'Physically replicated') return 'replicated';
  if (tier === 'Expert reviewed') return 'reviewed';
  if (tier === 'Internally consistent') return 'consistent';
  return 'draft';
}

/** Iterative dependency-level layout so deep chains never hit call-stack recursion limits. */
function layout(nodes: VaultNode[]) {
  const lookup = new Map(nodes.map(n => [n.id, n]));
  const levels = new Map<string, number>();

  for (const startNode of nodes) {
    if (levels.has(startNode.id)) continue;
    const stack: { id: string; cursor: number; parents: string[] }[] = [];
    const visiting = new Set<string>();
    const pushFrame = (id: string) => {
      visiting.add(id);
      const parents = (lookup.get(id)?.dependencies ?? [])
        .filter(d => d.type === 'prerequisite' && lookup.has(d.nodeId))
        .map(d => d.nodeId);
      stack.push({ id, cursor: 0, parents });
    };
    pushFrame(startNode.id);

    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame.cursor < frame.parents.length) {
        const parentId = frame.parents[frame.cursor++];
        if (!levels.has(parentId) && !visiting.has(parentId)) {
          pushFrame(parentId);
        }
      } else {
        let maxParent = -1;
        for (const parentId of frame.parents) {
          maxParent = Math.max(maxParent, levels.get(parentId) ?? 0);
        }
        levels.set(frame.id, frame.parents.length ? maxParent + 1 : 0);
        visiting.delete(frame.id);
        stack.pop();
      }
    }
  }

  const rows = new Map<number, number>();
  return Object.fromEntries(nodes.map(n => {
    const col = levels.get(n.id) ?? 0;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return [n.id, { x: 28 + col * 264, y: 32 + row * 132 }];
  }));
}

export default function Explorer({ vault, tiers, pendingNodeIds, selectedId, onSelect, onMove, onResetLayout, onCreate, busy }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [epochFilter, setEpochFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [sortBy, setSortBy] = useState<'added' | 'id' | 'title' | 'recent'>('added');
  const [view, setView] = useState<'list' | 'graph'>('list');
  const [archived, setArchived] = useState(false);
  const [showPrereqs, setShowPrereqs] = useState(true);
  const [showImproves, setShowImproves] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const pointer = useRef<{ id: string; clientX: number; clientY: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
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

  const highlightedIds = useMemo(() => {
    const ids = new Set<string>();
    if (view !== 'graph' || !selectedId) return ids;
    const selected = all.find(n => n.id === selectedId);
    if (!selected) return ids;
    ids.add(selected.id);
    for (const item of getPrerequisiteChain(selected, vault)) ids.add(item.node.id);
    for (const dep of getDependents(selected.id, vault)) ids.add(dep.node.id);
    return ids;
  }, [view, selectedId, all, vault]);

  const automatic = useMemo(() => view === 'graph' ? layout(all) : {}, [all, view]);
  const points = Object.fromEntries(view === 'graph' ? nodes.map(n => [n.id, drag?.id === n.id ? drag : vault.positions[n.id] ?? automatic[n.id]]) : []);
  const width = Math.max(1, ...Object.values(points).map(p => p.x + 246));
  const height = Math.max(1, ...Object.values(points).map(p => p.y + 123));
  const focusNode = view === 'graph' ? nodes.find(node => node.id === selectedId) ?? nodes[0] : null;
  const focusX = focusNode ? points[focusNode.id].x * zoom : 0;
  const focusY = focusNode ? points[focusNode.id].y * zoom : 0;

  useEffect(() => {
    if (view !== 'graph' || pointer.current || !viewport.current) return;
    const element = viewport.current;
    element.scrollTo({ left: Math.max(0, focusX - element.clientWidth / 2 + 111 * zoom), top: Math.max(0, focusY - element.clientHeight / 2 + 50 * zoom) });
  }, [view, query, category, epochFilter, tierFilter, selectedId, focusX, focusY, zoom]);

  const hasCustomLayout = Object.keys(vault.positions).length > 0;
  const hasFilters = Boolean(query || category || epochFilter || tierFilter || archived);
  const fitGraph = () => {
    const frame = viewport.current;
    if (!frame) return;
    setZoom(Math.min(1, frame.clientWidth / width, frame.clientHeight / height));
    frame.scrollTo(0, 0);
    frame.scrollIntoView({ block: 'nearest' });
  };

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
              onClick={() => { setQuery(''); setCategory(''); setEpochFilter(''); setTierFilter(''); setArchived(false); }}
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
        <>
          <div className="graph-toolbar">
            <div className="row">
              <span className="badge">Latest-record overview</span>
              <label className="check-label"><input type="checkbox" checked={showPrereqs} onChange={e => setShowPrereqs(e.target.checked)} /> Prereqs</label>
              <label className="check-label"><input type="checkbox" checked={showImproves} onChange={e => setShowImproves(e.target.checked)} /> Improves</label>
            </div>
            <div className="row">
              <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= .05} onClick={() => setZoom(z => Math.max(.05, z / 1.2))}><Minus size={16} /></button>
              <span className="zoom-value">{Math.round(zoom * 100)}%</span>
              <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => setZoom(z => Math.min(2, z * 1.2))}><Plus size={16} /></button>
              <button type="button" className="icon-button" aria-label="Fit graph" title="Fit graph" onClick={fitGraph}><Scan size={16} /></button>
              {onResetLayout && hasCustomLayout && (
                <button type="button" className="button secondary compact" aria-label="Reset graph layout" title="Reset to automatic dependency layout" disabled={busy} onClick={() => void onResetLayout()}>
                  <RotateCcw size={14} aria-hidden="true" /> Reset layout
                </button>
              )}
            </div>
          </div>
          <div className="graph-viewport" ref={viewport}>
            <div style={{ width: width * zoom, height: height * zoom, overflow: 'clip', marginInline: 'auto' }}>
              <div className="graph-world" style={{ width, height, transform: `scale(${zoom})` }}>
                <svg width={width} height={height} className="graph-edges" aria-hidden="true">
                  <defs>
                    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
                    </marker>
                  </defs>
                  {nodes.flatMap(n => n.dependencies
                    .filter(d => {
                      if (!points[d.nodeId]) return false;
                      if (d.type === 'prerequisite' && !showPrereqs) return false;
                      if (d.type === 'improves' && !showImproves) return false;
                      return Boolean(resolveNodeRevision(vault, d.nodeId, d.version));
                    })
                    .map(d => {
                      const from = points[d.nodeId], to = points[n.id];
                      const inChain = selectedId && highlightedIds.has(d.nodeId) && highlightedIds.has(n.id);
                      const edgeClass = [d.type === 'improves' ? 'feedback-edge' : '', inChain ? 'active-edge' : selectedId ? 'dim-edge' : ''].filter(Boolean).join(' ');
                      return <path key={`${n.id}-${d.nodeId}-${d.type}`} className={edgeClass} d={`M ${from.x + 222} ${from.y + 48} C ${from.x + 250} ${from.y + 48}, ${to.x - 30} ${to.y + 48}, ${to.x} ${to.y + 48}`} markerEnd="url(#arrow)" />;
                    }))}
                </svg>
                {nodes.map(node => {
                  const tier = tiers.get(node.revisionId) ?? 'Draft';
                  const dimmed = selectedId && !highlightedIds.has(node.id);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className={`graph-node ${selectedId === node.id ? 'selected' : ''} ${dimmed ? 'dimmed' : ''}`}
                      style={{ left: points[node.id].x, top: points[node.id].y }}
                      aria-label={`${node.id} ${node.title || 'Untitled draft'} version ${node.version}. Alt+Arrow keys move node position.`}
                      onClick={() => { if (!suppressClick.current) onSelect(node.id); suppressClick.current = false; }}
                      onKeyDown={e => {
                        if (!e.altKey || busy) return;
                        const delta = e.shiftKey ? 40 : 16;
                        let dx = 0, dy = 0;
                        if (e.key === 'ArrowLeft') dx = -delta;
                        else if (e.key === 'ArrowRight') dx = delta;
                        else if (e.key === 'ArrowUp') dy = -delta;
                        else if (e.key === 'ArrowDown') dy = delta;
                        else return;
                        e.preventDefault();
                        const current = points[node.id];
                        void onMove(node.id, Math.max(8, current.x + dx), Math.max(8, current.y + dy)).catch(() => {});
                      }}
                      onPointerDown={e => { if (busy || e.button !== 0) return; suppressClick.current = false; e.currentTarget.setPointerCapture(e.pointerId); pointer.current = { id: node.id, clientX: e.clientX, clientY: e.clientY, ...points[node.id], moved: false }; }}
                      onPointerMove={e => { const start = pointer.current; if (!start || start.id !== node.id) return; const dx = (e.clientX - start.clientX) / zoom, dy = (e.clientY - start.clientY) / zoom; if (Math.abs(dx) + Math.abs(dy) > 5) start.moved = true; if (start.moved) setDrag({ id: node.id, x: Math.max(8, start.x + dx), y: Math.max(8, start.y + dy) }); }}
                      onPointerUp={e => { const start = pointer.current; if (!start) return; pointer.current = null; suppressClick.current = start.moved; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); if (start.moved) void onMove(node.id, Math.max(8, start.x + (e.clientX - start.clientX) / zoom), Math.max(8, start.y + (e.clientY - start.clientY) / zoom)).catch(() => {}); setDrag(null); }}
                      onPointerCancel={() => { pointer.current = null; setDrag(null); }}
                    >
                      <span className="record-id">{node.id} <span>v{node.version}</span></span>
                      <strong>{node.title || 'Untitled draft'}</strong>
                      <span className={`badge ${tierClass(tier)}`}>{tier}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="graph-legend">
            <span><i /> Prerequisite</span>
            <span><i className="dashed" /> Improves</span>
            <span className="muted">Latest-record overview (pinned historical edges follow the reader) · Alt+Arrows reposition · List view supports full keyboard browsing.</span>
          </div>
        </>
      )}
    </section>
  );
}
