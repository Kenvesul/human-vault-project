import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Crosshair, Minus, Plus, RotateCcw, Scan } from 'lucide-react';
import type { EvidenceTier, Vault, VaultNode } from '../../model';
import { getPrerequisiteChain } from '../../domain';
import { connectionLayout, directConnections, directions, graphEdges, layout, nearestNode, type Point, type Points } from './layout';
import GraphConnections from './GraphConnections';
import { tierClass } from './tierClass';
import { useGraphViewport } from './useGraphViewport';
import './graph.css';

interface Props {
  vault: Vault;
  nodes: VaultNode[];
  all: VaultNode[];
  tiers: ReadonlyMap<string, EvidenceTier>;
  selectedId: string | null;
  onSelect: (id: string, version?: number | null) => void;
  onMove: (id: string, x: number, y: number) => Promise<void>;
  onResetLayout?: () => Promise<void>;
  busy: boolean;
}

type Drag = Point & { id: string };

export default function GraphView({ vault, nodes, all, tiers, selectedId, onSelect, onMove, onResetLayout, busy }: Props) {
  const [showPrereqs, setShowPrereqs] = useState(true);
  const [showImproves, setShowImproves] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const pointer = useRef<(Drag & { clientX: number; clientY: number; pointerId: number; moved: boolean }) | null>(null);
  const suppressClick = useRef(false);
  const selected = nodes.find(node => node.id === selectedId);
  const focused = focusMode && !!selected;
  const edges = useMemo(() => graphEdges(vault, nodes, showPrereqs, showImproves),
    [vault, nodes, showPrereqs, showImproves]);
  const links = useMemo(() => selected ? directConnections(edges, selected.id) : [], [edges, selected]);
  const highlightedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selected) return ids;
    ids.add(selected.id);
    for (const link of links) ids.add(link.id);
    if (showPrereqs) {
      for (const item of getPrerequisiteChain(selected, vault)) ids.add(item.node.id);
    }
    return ids;
  }, [selected, links, showPrereqs, vault]);

  const automatic = useMemo(() => layout(all), [all]);
  const { points, offset } = useMemo(() => {
    if (focused && selected) return { points: connectionLayout(selected.id, links), offset: { x: 0, y: 0 } };
    const points: Points = {};
    const offset = { x: 0, y: 0 };
    for (const node of nodes) {
      const point = vault.positions[node.id] ?? automatic[node.id];
      offset.x = Math.max(offset.x, 8 - point.x);
      offset.y = Math.max(offset.y, 8 - point.y);
      points[node.id] = point;
    }
    // Imported layouts may have negative coordinates. Shift the viewport, never the saved data.
    if (offset.x || offset.y) {
      for (const [id, { x, y }] of Object.entries(points)) points[id] = { x: x + offset.x, y: y + offset.y };
    }
    return { points, offset };
  }, [automatic, nodes, vault.positions, focused, selected, links]);

  const visible = focused ? nodes.filter(node => points[node.id]) : nodes;
  const tabStop = cursor && points[cursor] ? cursor : selected?.id ?? visible[0].id;
  const { frame, cards, zoom, setScale, width, height, fitGraph, jumpTo } =
    useGraphViewport(points, selected?.id ?? null, visible[0].id);
  const rendered = drag ? { ...points, [drag.id]: drag } : points;
  const hasCustomLayout = Object.keys(vault.positions).length > 0;
  const movable = !busy && !focused;

  function move(id: string, x: number, y: number) {
    if (!movable) return;
    void onMove(id, Math.max(8, x) - offset.x, Math.max(8, y) - offset.y).catch(() => {
      // The workspace reports save errors and keeps the last committed layout.
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    const direction = directions[event.key];
    if (event.ctrlKey || event.metaKey || (!direction && event.key !== 'Home' && event.key !== 'End')) return;
    if (event.altKey) {
      if (!direction || !movable) return;
      event.preventDefault();
      const delta = event.shiftKey ? 40 : 16;
      move(id, points[id].x + direction.x * delta, points[id].y + direction.y * delta);
      return;
    }
    event.preventDefault();
    const next = event.key === 'Home' ? visible[0].id : event.key === 'End' ? visible[visible.length - 1].id
      : nearestNode(points, id, direction);
    if (next) jumpTo(next);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, id: string) {
    suppressClick.current = false;
    if (!movable || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id, clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId, ...points[id], moved: false };
  }

  function updateDrag(event: PointerEvent<HTMLButtonElement>, finish = false) {
    const start = pointer.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.clientX, dy = event.clientY - start.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 5) start.moved = true;
    const x = Math.max(8, start.x + dx / zoom), y = Math.max(8, start.y + dy / zoom);
    if (!finish) {
      if (start.moved) setDrag({ id: start.id, x, y });
      return;
    }
    pointer.current = null;
    suppressClick.current = start.moved;
    if (start.moved) move(start.id, x, y);
    setDrag(null);
  }

  return (
    <div className={focused ? 'graph-view focused' : 'graph-view'}>
      <div className="graph-toolbar">
        <div className="row graph-jump">
          <label className="filter-field">
            <span className="sr-only">Jump to node</span>
            <select value="" onChange={event => jumpTo(event.target.value)}>
              <option value="" disabled>Jump to node ({visible.length})</option>
              {visible.map(node => <option key={node.id} value={node.id}>{node.id} · {node.title}</option>)}
            </select>
          </label>
          {selected && <button type="button" className="icon-button" title="Center selected node" aria-label="Center selected node" onClick={() => jumpTo(selected.id)}><Crosshair size={16} /></button>}
        </div>
        <div className="row graph-zoom">
          <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= .05} onClick={() => setScale(Math.max(.05, zoom / 1.2))}><Minus size={16} /></button>
          <button type="button" className="zoom-value" aria-label="Reset zoom to 100%" title="Reset zoom to 100%" onClick={() => setScale(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setScale(Math.min(2, zoom * 1.2))}><Plus size={16} /></button>
          <button type="button" className="icon-button" aria-label="Fit graph" title="Fit graph" onClick={fitGraph}><Scan size={16} /></button>
          {!focused && onResetLayout && hasCustomLayout && (
            <button type="button" className="button secondary compact" aria-label="Reset graph layout" title="Reset to automatic dependency layout" disabled={busy} onClick={() => void onResetLayout().catch(() => { /* The workspace displays the save error. */ })}>
              <RotateCcw size={14} aria-hidden="true" /> Reset layout
            </button>
          )}
        </div>
      </div>
      <div className="row graph-options">
        <label className="check-label"><input type="checkbox" checked={showPrereqs} onChange={e => setShowPrereqs(e.target.checked)} /> Prereqs</label>
        <label className="check-label"><input type="checkbox" checked={showImproves} onChange={e => setShowImproves(e.target.checked)} /> Improves</label>
        {selected && (
          <button type="button" className={`button compact ${focused ? 'primary' : 'secondary'}`} aria-pressed={focused}
            onClick={() => { setFocusMode(!focused); setScale(focused ? 1 : 'fit'); }}>
            {focused ? 'Show full graph' : 'Focus connections'}
          </button>
        )}
      </div>
      {selected && (
        <div className="graph-selection">
          <span className="record-id">{selected.id} · latest v{selected.version}</span>
          <strong>{selected.title || 'Untitled draft'}</strong>
          <GraphConnections expanded={focused} links={links} selectedId={selected.id} onSelect={onSelect} />
        </div>
      )}
      <div className="graph-viewport" ref={frame}>
        <div style={{ width: width * zoom, height: height * zoom, overflow: 'clip', marginInline: 'auto' }}>
          <div className="graph-world" style={{ width, height, transform: `scale(${zoom})` }}>
            <svg width={width} height={height} className="graph-edges" aria-hidden="true">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
                </marker>
              </defs>
              {edges.map(({ from: source, to: target, type, pin }) => {
                if (focused && source.id !== selectedId && target.id !== selectedId) return null;
                const from = rendered[source.id], to = rendered[target.id];
                const inChain = selected && highlightedIds.has(source.id) && highlightedIds.has(target.id);
                const edgeClass = [
                  type === 'improves' ? 'feedback-edge' : '',
                  inChain ? 'active-edge' : selected ? 'dim-edge' : '',
                ].filter(Boolean).join(' ');
                return (
                  <path key={`${target.id}-${source.id}-${type}-${pin}`} className={edgeClass} markerEnd="url(#arrow)"
                    d={`M ${from.x + 222} ${from.y + 48} C ${from.x + 250} ${from.y + 48}, ${to.x - 30} ${to.y + 48}, ${to.x} ${to.y + 48}`} />
                );
              })}
            </svg>
            {visible.map(node => {
              const tier = tiers.get(node.revisionId) ?? 'Draft';
              const dimmed = selected && !highlightedIds.has(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  ref={element => { if (element) cards.current.set(node.id, element); else cards.current.delete(node.id); }}
                  className={`graph-node ${selectedId === node.id ? 'selected' : ''} ${dimmed ? 'dimmed' : ''}`}
                  style={{ left: rendered[node.id].x, top: rendered[node.id].y }}
                  tabIndex={node.id === tabStop ? 0 : -1}
                  onFocus={() => setCursor(node.id)}
                  aria-current={selectedId === node.id || undefined}
                  aria-label={`${node.id} ${node.title || 'Untitled draft'} version ${node.version}`}
                  aria-describedby="graph-instructions"
                  onClick={event => { if (!suppressClick.current || event.detail === 0) onSelect(node.id); suppressClick.current = false; }}
                  onKeyDown={event => onKeyDown(event, node.id)}
                  onPointerDown={event => startDrag(event, node.id)}
                  onPointerMove={event => updateDrag(event)}
                  onPointerUp={event => updateDrag(event, true)}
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
        <span className="muted" id="graph-instructions">
          Latest revisions · Arrow keys navigate · Enter opens · {focused ? 'Temporary layout' : 'Drag or use Alt + arrows to move a card'}
        </span>
      </div>
    </div>
  );
}
