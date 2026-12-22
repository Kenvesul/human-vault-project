import type { Dependency, Vault, VaultNode } from '../../model.ts';
import { resolveNodeRevision } from '../../domain.ts';

export type Point = { x: number; y: number };
export type Points = Record<string, Point>;

/** Iterative dependency-level layout so deep chains never hit call-stack recursion limits. */
export function layout(nodes: VaultNode[]): Points {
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

export const directions: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};

/** Favour the nearest card along the requested axis over a far-off diagonal. */
export function nearestNode(points: Points, id: string, direction: Point): string | undefined {
  const origin = points[id];
  if (!origin) return;
  let best = Infinity;
  let result: string | undefined;
  for (const [otherId, point] of Object.entries(points)) {
    const dx = point.x - origin.x, dy = point.y - origin.y;
    const forward = dx * direction.x + dy * direction.y;
    if (forward <= 0) continue;
    const across = Math.abs(dx * direction.y - dy * direction.x);
    const score = forward + 2 * across;
    if (score < best) {
      best = score;
      result = otherId;
    }
  }
  return result;
}

export interface Connection {
  id: string;
  title: string;
  version: number | null;
  side: 'left' | 'right';
  relation: 'Prerequisite' | 'Depends on this' | 'Improves' | 'Improved by';
  pin: number | null;
}

interface GraphEdge {
  from: VaultNode;
  to: VaultNode;
  type: Dependency['type'];
  pin: number | null;
}

/** Resolve visible edges once for both the diagram and the list, independently of card positions. */
export function graphEdges(vault: Vault, nodes: VaultNode[], prereqs: boolean, improves: boolean): GraphEdge[] {
  const visible = new Map(nodes.map(node => [node.id, node]));
  const edges: GraphEdge[] = [];
  for (const to of nodes) {
    for (const { nodeId, type, version } of to.dependencies) {
      if (type === 'prerequisite' ? !prereqs : !improves) continue;
      const latest = visible.get(nodeId);
      if (!latest || nodeId === to.id) continue;
      const from = version === null ? latest : resolveNodeRevision(vault, nodeId, version);
      if (from) edges.push({ from, to, type, pin: version });
    }
  }
  return edges;
}

/** Outgoing dependencies follow their exact pins. Incoming records open at their own latest revision. */
export function directConnections(edges: GraphEdge[], selectedId: string): Connection[] {
  const result: Connection[] = [];
  for (const { from, to, pin, type } of edges) {
    const outgoing = to.id === selectedId;
    if (!outgoing && from.id !== selectedId) continue;
    const other = outgoing ? from : to;
    const prerequisite = type === 'prerequisite';
    result.push({
      id: other.id, title: other.title || other.id, version: outgoing ? pin : null,
      side: outgoing ? 'left' : 'right', pin,
      relation: outgoing ? (prerequisite ? 'Prerequisite' : 'Improves') : (prerequisite ? 'Depends on this' : 'Improved by'),
    });
  }
  return result;
}

/** A temporary three-column layout. Reciprocal links share a single card. */
export function connectionLayout(id: string, links: readonly Connection[]): Points {
  const left = new Set<string>(), right = new Set<string>();
  for (const link of links) {
    if (link.side === 'left') left.add(link.id);
    else right.add(link.id);
  }
  for (const key of left) right.delete(key);
  const center = 32 + (Math.max(left.size, right.size, 1) - 1) * 66;
  const x = left.size ? 306 : 28;
  const points: Points = { [id]: { x, y: center } };
  for (const group of [left, right]) {
    let y = center - (group.size - 1) * 66;
    for (const key of group) {
      points[key] = { x: x + (group === left ? -278 : 278), y };
      y += 132;
    }
  }
  return points;
}
