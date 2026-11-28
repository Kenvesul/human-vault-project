import { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, List, Minus, Plus, RotateCcw, Scan, Search, ArrowRight, Archive, BookOpen } from 'lucide-react';
import type { EvidenceTier, Vault, VaultNode } from '../model';
import { EPOCHS, MAJORS } from '../model';
import { getDependents, getPrerequisiteChain, latestNodes } from '../domain';

interface Props {
  vault: Vault;
  tiers: ReadonlyMap<string, EvidenceTier>;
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

function layout(nodes: VaultNode[]) {
  const lookup = new Map(nodes.map(n => [n.id, n]));
  const levels = new Map<string, number>();
  function level(id: string, seen = new Set<string>()): number {
    if (levels.has(id)) return levels.get(id)!;
    if (seen.has(id)) return 0;
    const chain = new Set(seen).add(id);
    const parents = lookup.get(id)?.dependencies.filter(d => d.type === 'prerequisite' && lookup.has(d.nodeId)) ?? [];
    const value = parents.length ? Math.max(...parents.map(d => level(d.nodeId, chain))) + 1 : 0;
    levels.set(id, value); return value;
  }
  const rows = new Map<number, number>();
  return Object.fromEntries(nodes.map(n => { const col = level(n.id), row = rows.get(col) ?? 0; rows.set(col, row + 1); return [n.id, { x: 28 + col * 264, y: 32 + row * 132 }]; }));
}

export default function Explorer({ vault, tiers, selectedId, onSelect, onMove, onResetLayout, onCreate, busy }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [epochFilter, setEpochFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [view, setView] = useState<'list' | 'graph'>('list');
  const [archived, setArchived] = useState(false);
  const [showPrereqs, setShowPrereqs] = useState(true);
  const [showImproves, setShowImproves] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const pointer = useRef<{ id: string; clientX: number; clientY: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      event.preventDefault();
      searchInput.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const all = useMemo(() => latestNodes(vault, archived), [vault, archived]);
  const nodes = all.filter(n => {
    const tier = tiers.get(n.revisionId) ?? 'Draft';
    if (category && !n.id.startsWith(category)) return false;
    if (epochFilter && n.epoch !== epochFilter) return false;
    if (tierFilter && tier !== tierFilter) return false;
    return `${n.id} ${n.title} ${n.tags.join(' ')} ${n.summary.text ?? ''}`.toLowerCase().includes(query.toLowerCase().trim());
  });

  const highlightedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedId) return ids;
    const selected = all.find(n => n.id === selectedId);
    if (!selected) return ids;
    ids.add(selected.id);
    for (const item of getPrerequisiteChain(selected, vault)) ids.add(item.node.id);
    for (const dep of getDependents(selected.id, vault)) ids.add(dep.node.id);
    return ids;
  }, [selectedId, all, vault]);

  const automatic = useMemo(() => layout(all), [all]);
  const points = Object.fromEntries(nodes.map(n => [n.id, drag?.id === n.id ? drag : vault.positions[n.id] ?? automatic[n.id]]));
  const width = Math.max(500, ...Object.values(points).map(p => p.x + 256));
  const height = Math.max(440, ...Object.values(points).map(p => p.y + 144));
  const focusNode = nodes.find(node => node.id === selectedId) ?? nodes[0];
  const focusX = focusNode ? points[focusNode.id].x * zoom : 0;
  const focusY = focusNode ? points[focusNode.id].y * zoom : 0;

  useEffect(() => {
    if (view !== 'graph' || pointer.current || !viewport.current) return;
    const element = viewport.current;
    element.scrollTo({ left: Math.max(0, focusX - element.clientWidth / 2 + 111 * zoom), top: Math.max(0, focusY - element.clientHeight / 2 + 50 * zoom) });
  }, [view, query, category, epochFilter, tierFilter, selectedId, focusX, focusY, zoom]);

  const hasCustomLayout = Object.keys(vault.positions).length > 0;

  return <section className="explorer panel" aria-label="Knowledge explorer">
    <div className="panel-header"><div><span className="eyebrow">YOUR COLLECTION</span><h2>Knowledge explorer <span className="count">{nodes.length}</span></h2></div><div className="segmented" aria-label="Explorer view"><button aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={17} /><span>List</span></button><button aria-pressed={view === 'graph'} onClick={() => setView('graph')}><GitBranch size={17} /><span>Graph</span></button></div></div>
    <div className="explorer-filters">
      <label className="search-field"><Search size={17} /><span className="sr-only">Search nodes</span><input ref={searchInput} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search titles, IDs, tags… (press /)" /></label>
      <div className="row">
        <label className="filter-field"><span className="sr-only">Category</span><select value={category} onChange={e => setCategory(e.target.value)}><option value="">All branches</option>{Object.entries(MAJORS).map(([key, value]) => <option key={key} value={key}>{key} · {value}</option>)}</select></label>
        <label className="filter-field"><span className="sr-only">Epoch</span><select value={epochFilter} onChange={e => setEpochFilter(e.target.value)}><option value="">All epochs</option>{EPOCHS.map(epoch => <option key={epoch} value={epoch}>{epoch}</option>)}</select></label>
        <label className="filter-field"><span className="sr-only">Evidence tier</span><select value={tierFilter} onChange={e => setTierFilter(e.target.value)}><option value="">All tiers</option><option value="Draft">Draft</option><option value="Internally consistent">Internally consistent</option><option value="Expert reviewed">Expert reviewed</option><option value="Physically replicated">Physically replicated</option></select></label>
        <label className="check-label"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} /><Archive size={14} /> Archived</label>
      </div>
    </div>
    {nodes.length === 0 ? <div className="empty-state"><div className="empty-icon"><BookOpen size={28} /></div><h3>{all.length ? 'No matching nodes' : 'A place for knowledge that lasts'}</h3><p>{all.length ? 'Try another search, branch, epoch, or evidence tier.' : 'Start with a draft. Record what you know, where it came from, and what still needs to be learned.'}</p>{!all.length && <button className="button primary" onClick={onCreate}><Plus size={16} /> Create your first node</button>}</div>
    : view === 'list' ? <div className="node-list">{nodes.map(node => {
      const tier = tiers.get(node.revisionId) ?? 'Draft';
      return <button className={`node-card ${selectedId === node.id ? 'selected' : ''}`} key={node.id} onClick={() => onSelect(node.id)}><div className="row between"><span className="record-id">{node.id}</span><span className="revision">v{node.version} · {node.epoch}{node.archived ? ' · Archived' : ''}</span></div><h3>{node.title || 'Untitled draft'}</h3><p>{node.summary.text || node.summary.unknownReason || 'No summary recorded yet.'}</p><div className="row between"><span className={`badge ${tierClass(tier)}`}>{tier}</span><span className="node-link"><span>{node.dependencies.filter(d => d.type === 'prerequisite').length} prerequisites</span><ArrowRight size={16} /></span></div></button>;
    })}</div>
    : <><div className="graph-toolbar">
        <div className="row">
          <label className="check-label"><input type="checkbox" checked={showPrereqs} onChange={e => setShowPrereqs(e.target.checked)} /> Prereqs</label>
          <label className="check-label"><input type="checkbox" checked={showImproves} onChange={e => setShowImproves(e.target.checked)} /> Improves</label>
        </div>
        <div className="row">
          <button className="icon-button" aria-label="Zoom out" onClick={() => setZoom(z => Math.max(.15, z / 1.2))}><Minus size={16} /></button>
          <span className="zoom-value">{Math.round(zoom * 100)}%</span>
          <button className="icon-button" aria-label="Zoom in" onClick={() => setZoom(z => Math.min(2, z * 1.2))}><Plus size={16} /></button>
          <button className="icon-button" aria-label="Fit graph" onClick={() => setZoom(Math.min(1, Math.max(.15, ((viewport.current?.clientWidth ?? 600) - 24) / width)))}><Scan size={16} /></button>
          {onResetLayout && hasCustomLayout && <button className="icon-button" aria-label="Reset graph layout" title="Reset to automatic dependency layout" disabled={busy} onClick={() => void onResetLayout()}><RotateCcw size={15} /></button>}
        </div>
      </div>
      <div className="graph-viewport" ref={viewport}><div style={{ width: width * zoom, height: height * zoom }}><div className="graph-world" style={{ width, height, transform: `scale(${zoom})` }}><svg width={width} height={height} className="graph-edges" aria-hidden="true"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" /></marker></defs>{nodes.flatMap(n => n.dependencies.filter(d => points[d.nodeId] && ((d.type === 'prerequisite' && showPrereqs) || (d.type === 'improves' && showImproves))).map(d => {
        const from = points[d.nodeId], to = points[n.id];
        const inChain = selectedId && highlightedIds.has(d.nodeId) && highlightedIds.has(n.id);
        const edgeClass = [d.type === 'improves' ? 'feedback-edge' : '', inChain ? 'active-edge' : selectedId ? 'dim-edge' : ''].filter(Boolean).join(' ');
        return <path key={`${n.id}-${d.nodeId}-${d.type}`} className={edgeClass} d={`M ${from.x + 222} ${from.y + 48} C ${from.x + 250} ${from.y + 48}, ${to.x - 30} ${to.y + 48}, ${to.x} ${to.y + 48}`} markerEnd="url(#arrow)" />;
      }))}</svg>
        {nodes.map(node => {
          const tier = tiers.get(node.revisionId) ?? 'Draft';
          const dimmed = selectedId && !highlightedIds.has(node.id);
          return <button key={node.id} className={`graph-node ${selectedId === node.id ? 'selected' : ''} ${dimmed ? 'dimmed' : ''}`} style={{ left: points[node.id].x, top: points[node.id].y }} onClick={() => { if (!suppressClick.current) onSelect(node.id); suppressClick.current = false; }}
            onPointerDown={e => { if (busy || e.button !== 0) return; suppressClick.current = false; e.currentTarget.setPointerCapture(e.pointerId); pointer.current = { id: node.id, clientX: e.clientX, clientY: e.clientY, ...points[node.id], moved: false }; }}
            onPointerMove={e => { const start = pointer.current; if (!start || start.id !== node.id) return; const dx = (e.clientX - start.clientX) / zoom, dy = (e.clientY - start.clientY) / zoom; if (Math.abs(dx) + Math.abs(dy) > 5) start.moved = true; if (start.moved) setDrag({ id: node.id, x: Math.max(8, start.x + dx), y: Math.max(8, start.y + dy) }); }}
            onPointerUp={e => { const start = pointer.current; if (!start) return; pointer.current = null; suppressClick.current = start.moved; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); if (start.moved) void onMove(node.id, Math.max(8, start.x + (e.clientX - start.clientX) / zoom), Math.max(8, start.y + (e.clientY - start.clientY) / zoom)).catch(() => {}); setDrag(null); }} onPointerCancel={() => { pointer.current = null; setDrag(null); }}><span className="record-id">{node.id} <span>v{node.version}</span></span><strong>{node.title || 'Untitled draft'}</strong><span className={`badge ${tierClass(tier)}`}>{tier}</span></button>;
        })}
      </div></div></div><div className="graph-legend"><span><i /> Prerequisite</span><span><i className="dashed" /> Improves</span><span className="muted">Select a node to highlight its chain · List view supports keyboard browsing.</span></div></>}
  </section>;
}
