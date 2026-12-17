import type { Dependency, Vault, VaultNode } from '../model.ts';
import { indexNodes } from './revisions.ts';
import type { DependentRelation } from './dependencies.ts';

export interface FollowingRecord {
  node: VaultNode;
  depth: number;
  via?: VaultNode;
}

/**
 * A floating prerequisite follows the newest revision even inside a pinned intermediate record.
 * Walk the reverse graph by revision, then report each active latest dependent at its shortest distance.
 * Pins to the starting node and improvement links are separate direct references, never traversal edges.
 */
export function getRevisionImpact(vault: Vault, id: string) {
  const { latestById, resolve } = indexNodes(vault);
  const reverse = new Map<string, VaultNode[]>();
  const pinned: DependentRelation[] = [];
  const improvements: DependentRelation[] = [];
  const queue: FollowingRecord[] = [];
  const visited = new Set<string>();
  const active = (node: VaultNode) => !node.archived && latestById.get(node.id) === node;
  function enqueue(node: VaultNode, depth: number, via?: VaultNode) {
    if (node.id === id || visited.has(node.revisionId)) return;
    visited.add(node.revisionId);
    queue.push({ node, depth, via });
  }

  for (const node of vault.nodes) {
    for (const dep of node.dependencies) {
      const target = resolve(dep.nodeId, dep.version);
      if (!target) continue;
      if (dep.nodeId === id) {
        if (dep.type === 'prerequisite' && dep.version === null) enqueue(node, 1);
        else if (active(node)) {
          const group = dep.type === 'improves' ? improvements : pinned;
          group.push({ node, type: dep.type, pinnedVersion: dep.version });
        }
      } else if (dep.type === 'prerequisite') {
        const parents = reverse.get(target.revisionId) ?? [];
        parents.push(node);
        reverse.set(target.revisionId, parents);
      }
    }
  }
  const following: FollowingRecord[] = [];
  for (let i = 0; i < queue.length; i++) {
    const { node, depth } = queue[i];
    if (active(node)) following.push(queue[i]);
    for (const parent of reverse.get(node.revisionId) ?? []) enqueue(parent, depth + 1, node);
  }
  return { following, pinned, improvements, latest: latestById.get(id) };
}

export interface LinkChange {
  id: string;
  type: Dependency['type'];
  before?: Dependency;
  after?: Dependency;
}

/** Match by target and link kind so a change to a version pin stays on one line. */
export function dependencyChanges(earlier: VaultNode | null, later: VaultNode): LinkChange[] {
  const rows = new Map<string, LinkChange>();
  function collect(node: VaultNode, side: 'before' | 'after') {
    for (const dep of node.dependencies) {
      const key = dep.type + ':' + dep.nodeId;
      const row = rows.get(key) ?? { id: dep.nodeId, type: dep.type };
      row[side] = dep;
      rows.set(key, row);
    }
  }
  if (earlier) collect(earlier, 'before');
  collect(later, 'after');
  return [...rows.values()].filter(link => link.before?.version !== link.after?.version);
}
