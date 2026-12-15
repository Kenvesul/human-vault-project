import type { GlossaryEntry, Vault, VaultNode } from '../model.ts';
import { latestNodes, latestGlossary, indexNodes } from './revisions.ts';

export interface PrerequisiteChainItem {
  node: VaultNode;
  depth: number;
  pinnedVersion: number | null;
  directFor: string[];
}

/** Ordered topological prerequisite chain from foundational requirements up to direct prerequisites (iterative, longest-path depth). */
export function getPrerequisiteChain(node: VaultNode, vault: Vault): PrerequisiteChainItem[] {
  const { resolve } = indexNodes(vault);

  const reachableNodes = new Map<string, VaultNode>();
  const childrenByRev = new Map<string, { targetRevId: string; pinnedVersion: number | null }[]>();
  const directForMap = new Map<string, Set<string>>();
  const pinnedInfo = new Map<string, number | null>();

  // Iterative DFS avoids call-stack overflow on deep chains (1,000+ nodes) and ignores back-edges cleanly.
  const color = new Map<string, number>();
  const stack: { current: VaultNode; cursor: number }[] = [{ current: node, cursor: 0 }];
  color.set(node.revisionId, 1);

  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const deps = frame.current.dependencies;
    if (frame.cursor >= deps.length) {
      color.set(frame.current.revisionId, 2);
      stack.pop();
      continue;
    }
    const dep = deps[frame.cursor++];
    if (dep.type !== 'prerequisite') continue;
    const target = resolve(dep.nodeId, dep.version);
    if (!target) continue;
    if (color.get(target.revisionId) === 1) continue; // Cycle back-edge safely ignored here (validated separately).

    reachableNodes.set(target.revisionId, target);
    const edgeList = childrenByRev.get(frame.current.revisionId) ?? [];
    if (!edgeList.some((e) => e.targetRevId === target.revisionId)) {
      edgeList.push({ targetRevId: target.revisionId, pinnedVersion: dep.version });
      childrenByRev.set(frame.current.revisionId, edgeList);
    }
    const parents = directForMap.get(target.revisionId) ?? new Set<string>();
    parents.add(frame.current.id);
    directForMap.set(target.revisionId, parents);

    if (!pinnedInfo.has(target.revisionId)) pinnedInfo.set(target.revisionId, dep.version);
    else if (pinnedInfo.get(target.revisionId) !== dep.version) pinnedInfo.set(target.revisionId, null);

    if (!color.get(target.revisionId)) {
      color.set(target.revisionId, 1);
      stack.push({ current: target, cursor: 0 });
    }
  }

  if (!reachableNodes.size) return [];

  // Deterministic topological order from root down to foundational prerequisites (Kahn's algorithm).
  const inDegree = new Map<string, number>();
  inDegree.set(node.revisionId, 0);
  for (const revId of reachableNodes.keys()) inDegree.set(revId, 0);
  for (const [, edges] of childrenByRev) {
    for (const edge of edges) inDegree.set(edge.targetRevId, (inDegree.get(edge.targetRevId) ?? 0) + 1);
  }

  const cmpRev = (a: string, b: string) => {
    const na = a === node.revisionId ? node : reachableNodes.get(a)!;
    const nb = b === node.revisionId ? node : reachableNodes.get(b)!;
    return na.id.localeCompare(nb.id) || na.version - nb.version;
  };

  const ready: string[] = [];
  for (const [revId, deg] of inDegree) if (deg === 0) ready.push(revId);
  ready.sort(cmpRev);

  const topoFromRoot: string[] = [];
  const depthMap = new Map<string, number>([[node.revisionId, 0]]);
  while (ready.length > 0) {
    const u = ready.shift()!;
    topoFromRoot.push(u);
    const uDepth = depthMap.get(u) ?? 0;
    for (const edge of childrenByRev.get(u) ?? []) {
      const v = edge.targetRevId;
      depthMap.set(v, Math.max(depthMap.get(v) ?? 0, uDepth + 1));
      const nextDeg = (inDegree.get(v) ?? 1) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) {
        ready.push(v);
        ready.sort(cmpRev);
      }
    }
  }

  // Foundational prerequisites (deepest / reversed root-to-leaf topological order) appear first.
  const orderedRevs = topoFromRoot.filter((revId) => revId !== node.revisionId).reverse();
  return orderedRevs.map((revisionId) => ({
    node: reachableNodes.get(revisionId)!,
    depth: depthMap.get(revisionId) ?? 1,
    pinnedVersion: pinnedInfo.get(revisionId) ?? null,
    directFor: [...(directForMap.get(revisionId) ?? [])].sort(),
  }));
}

export interface DependentRelation {
  node: VaultNode;
  type: 'prerequisite' | 'improves';
  pinnedVersion: number | null;
}

/** Active latest nodes that reference this node as a prerequisite or improvement target. */
export function getDependents(nodeId: string, vault: Vault): DependentRelation[] {
  const result: DependentRelation[] = [];
  for (const candidate of latestNodes(vault)) {
    for (const dep of candidate.dependencies) {
      if (dep.nodeId === nodeId) result.push({ node: candidate, type: dep.type, pinnedVersion: dep.version });
    }
  }
  return result;
}

export interface BillOfMaterialsItem {
  glossaryId: string;
  name: string;
  category: GlossaryEntry['category'] | 'Unknown';
  role: 'material' | 'tool';
  usages: {
    nodeId: string;
    version: number;
    revisionId: string;
    nodeTitle: string;
    quantity: string;
    unit: string;
  }[];
}

/** Aggregated materials and tools across a node and its entire transitive prerequisite chain (keyed per revision). */
export function getChainBillOfMaterials(node: VaultNode, vault: Vault): BillOfMaterialsItem[] {
  const glossaryMap = new Map(latestGlossary(vault, true).map((entry) => [entry.id, entry]));
  const seenRevs = new Set<string>();
  const chainNodes: VaultNode[] = [];
  for (const candidate of [...getPrerequisiteChain(node, vault).map((item) => item.node), node]) {
    if (!seenRevs.has(candidate.revisionId)) {
      seenRevs.add(candidate.revisionId);
      chainNodes.push(candidate);
    }
  }
  const items = new Map<string, BillOfMaterialsItem>();
  const add = (
    glossaryId: string,
    role: 'material' | 'tool',
    sourceNode: VaultNode,
    quantity: string,
    unit: string,
  ) => {
    const key = `${role}:${glossaryId}`;
    const entry = glossaryMap.get(glossaryId);
    const existing = items.get(key) ?? {
      glossaryId,
      name: entry?.name ?? glossaryId,
      category: entry?.category ?? 'Unknown',
      role,
      usages: [],
    };
    if (
      !existing.usages.some(
        (u) => u.revisionId === sourceNode.revisionId && u.quantity === quantity && u.unit === unit,
      )
    ) {
      existing.usages.push({
        nodeId: sourceNode.id,
        version: sourceNode.version,
        revisionId: sourceNode.revisionId,
        nodeTitle: sourceNode.title || sourceNode.id,
        quantity,
        unit,
      });
    }
    items.set(key, existing);
  };
  for (const current of chainNodes) {
    for (const input of current.inputs) add(input.glossaryId, 'material', current, input.quantity, input.unit);
    for (const toolId of current.tools) add(toolId, 'tool', current, '1+', 'tool');
  }
  return [...items.values()].sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
}
