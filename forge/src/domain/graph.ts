import type { ForgeState, NodeRec } from '../core/types.ts';
import { EPOCHS } from '../core/state.ts';

/**
 * The technology graph: prerequisite edges between nodes, and the material/tool flows that
 * glossary terms carry between them. Everything here is a pure function of state.
 */

export interface GraphIndex {
  nodes: NodeRec[];
  prereqs: Map<string, string[]>;
  dependents: Map<string, string[]>;
  producers: Map<string, string[]>;
  consumers: Map<string, string[]>;
}

export function indexGraph(st: ForgeState): GraphIndex {
  const nodes = [...st.nodes.values()].sort((a, b) => a.id.localeCompare(b.id));
  const prereqs = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  const producers = new Map<string, string[]>();
  const consumers = new Map<string, string[]>();
  for (const n of nodes) { prereqs.set(n.id, []); dependents.set(n.id, []); }
  for (const n of nodes) {
    for (const d of n.deps) {
      if (d.type !== 'prerequisite' || !st.nodes.has(d.nodeId)) continue;
      prereqs.get(n.id)!.push(d.nodeId);
      dependents.get(d.nodeId)!.push(n.id);
    }
    for (const o of n.outputs) push(producers, o.glossaryId, n.id);
    for (const i of n.inputs) push(consumers, i.glossaryId, n.id);
    for (const t of n.tools) push(consumers, t, n.id);
  }
  return { nodes, prereqs, dependents, producers, consumers };
}

function push(m: Map<string, string[]>, k: string, v: string) {
  const l = m.get(k) ?? []; if (!l.includes(v)) l.push(v); m.set(k, l);
}

/** Tarjan's strongly connected components; any component with more than one node is a prerequisite cycle. */
export function findCycles(g: GraphIndex): string[][] {
  let index = 0;
  const idx = new Map<string, number>(), low = new Map<string, number>(), onStack = new Set<string>(), stack: string[] = [], out: string[][] = [];
  const strong = (v: string) => {
    idx.set(v, index); low.set(v, index); index++; stack.push(v); onStack.add(v);
    for (const w of g.prereqs.get(v) ?? []) {
      if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!));
    }
    if (low.get(v) === idx.get(v)) {
      const comp: string[] = []; let w: string;
      do { w = stack.pop()!; onStack.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1 || (g.prereqs.get(v) ?? []).includes(v)) out.push(comp.sort());
    }
  };
  for (const n of g.nodes) if (!idx.has(n.id)) strong(n.id);
  return out;
}

/** Longest prerequisite chain below each node (roots have depth 0). Nodes in cycles get depth -1. */
export function depths(g: GraphIndex): Map<string, number> {
  const inCycle = new Set(findCycles(g).flat());
  const memo = new Map<string, number>();
  const visit = (id: string, trail: Set<string>): number => {
    if (inCycle.has(id)) return -1;
    if (memo.has(id)) return memo.get(id)!;
    if (trail.has(id)) return -1;
    trail.add(id);
    let d = 0;
    for (const p of g.prereqs.get(id) ?? []) { const pd = visit(p, trail); if (pd >= 0) d = Math.max(d, pd + 1); }
    trail.delete(id);
    memo.set(id, d);
    return d;
  };
  for (const n of g.nodes) visit(n.id, new Set());
  return memo;
}

/** Number of nodes that transitively depend on each node: its "blast radius" if its claims are wrong. */
export function reach(g: GraphIndex): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of g.nodes) {
    const seen = new Set<string>(); const q = [...(g.dependents.get(n.id) ?? [])];
    while (q.length) { const x = q.pop()!; if (seen.has(x)) continue; seen.add(x); q.push(...(g.dependents.get(x) ?? [])); }
    out.set(n.id, seen.size);
  }
  return out;
}

export interface BuildPlan {
  target: string;
  steps: { id: string; title: string; depth: number; epoch: string; hazard: string }[];
  gather: { glossaryId: string; name: string; category: string; neededBy: string[] }[];
  makeInChain: { glossaryId: string; name: string; producedBy: string[] }[];
  toolsWithoutProducer: string[];
  missing: string[];
}

/** Everything needed to build `target` from scratch, in dependency order. */
export function buildPlan(st: ForgeState, g: GraphIndex, target: string): BuildPlan {
  if (!st.nodes.has(target)) throw new Error(`unknown node ${target}`);
  const closure = new Set<string>(); const missing = new Set<string>();
  const walk = (id: string) => {
    if (closure.has(id)) return; closure.add(id);
    const n = st.nodes.get(id)!;
    for (const d of n.deps) { if (d.type !== 'prerequisite') continue; if (st.nodes.has(d.nodeId)) walk(d.nodeId); else missing.add(d.nodeId); }
  };
  walk(target);
  const dep = depths(g);
  const steps = [...closure].map((id) => st.nodes.get(id)!).sort((a, b) => (dep.get(a.id)! - dep.get(b.id)!) || a.id.localeCompare(b.id))
    .map((n) => ({ id: n.id, title: n.title, depth: dep.get(n.id) ?? -1, epoch: n.epoch, hazard: n.hazard.level }));
  const producedInChain = new Map<string, string[]>();
  for (const id of closure) for (const o of st.nodes.get(id)!.outputs) push(producedInChain, o.glossaryId, id);
  const need = new Map<string, string[]>();
  for (const id of closure) { const n = st.nodes.get(id)!; for (const r of [...n.inputs.map((i) => i.glossaryId), ...n.tools]) push(need, r, id); }
  const gather: BuildPlan['gather'] = []; const makeInChain: BuildPlan['makeInChain'] = []; const toolsWithoutProducer: string[] = [];
  for (const [gid, by] of [...need].sort()) {
    const term = st.terms.get(gid);
    if (producedInChain.has(gid)) makeInChain.push({ glossaryId: gid, name: term?.name ?? gid, producedBy: producedInChain.get(gid)! });
    else {
      gather.push({ glossaryId: gid, name: term?.name ?? gid, category: term?.category ?? 'unknown', neededBy: by });
      if (term?.category === 'Tool' && !g.producers.has(gid)) toolsWithoutProducer.push(gid);
    }
  }
  return { target, steps, gather, makeInChain, toolsWithoutProducer, missing: [...missing].sort() };
}

export interface FrontierWave { wave: number; nodes: { id: string; title: string }[] }

/**
 * Bootstrap simulation. Start with `have` (glossary ids on hand) and `done` (nodes already
 * mastered). Each wave adds every node whose prerequisites are done and whose inputs and tools
 * are on hand or produced by done nodes. Unless `strict`, raw materials (Material terms that no
 * node produces) count as gatherable from nature.
 */
export function frontier(st: ForgeState, g: GraphIndex, have: string[], done: string[], strict = false): { waves: FrontierWave[]; unreachable: { id: string; title: string; blockedBy: string[] }[] } {
  const avail = new Set(have);
  const finished = new Set(done.filter((d) => st.nodes.has(d)));
  for (const d of finished) for (const o of st.nodes.get(d)!.outputs) avail.add(o.glossaryId);
  const gatherable = (gid: string) => !strict && st.terms.get(gid)?.category === 'Material' && !g.producers.has(gid);
  const blockers = (n: NodeRec) => {
    const b: string[] = [];
    for (const d of n.deps) if (d.type === 'prerequisite' && !finished.has(d.nodeId)) b.push(d.nodeId);
    for (const r of [...n.inputs.map((i) => i.glossaryId), ...n.tools]) if (!avail.has(r) && !gatherable(r)) b.push(r);
    return b;
  };
  const waves: FrontierWave[] = [];
  for (let w = 1; w <= 1000; w++) {
    const ready = g.nodes.filter((n) => !finished.has(n.id) && blockers(n).length === 0);
    if (!ready.length) break;
    waves.push({ wave: w, nodes: ready.map((n) => ({ id: n.id, title: n.title })) });
    for (const n of ready) { finished.add(n.id); for (const o of n.outputs) avail.add(o.glossaryId); }
  }
  const unreachable = g.nodes.filter((n) => !finished.has(n.id)).map((n) => ({ id: n.id, title: n.title, blockedBy: [...new Set(blockers(n))] }));
  return { waves, unreachable };
}

export interface SupplyGap { glossaryId: string; name: string; category: string; consumers: string[] }

/** Tools (and non-raw materials) that some node needs but no node produces: candidates for new nodes. */
export function supplyGaps(st: ForgeState, g: GraphIndex): SupplyGap[] {
  const out: SupplyGap[] = [];
  for (const [gid, users] of g.consumers) {
    if (g.producers.has(gid)) continue;
    const term = st.terms.get(gid);
    if (term && term.category !== 'Tool') continue;
    out.push({ glossaryId: gid, name: term?.name ?? `(unregistered ${gid})`, category: term?.category ?? 'unknown', consumers: users.sort() });
  }
  return out.sort((a, b) => b.consumers.length - a.consumers.length || a.glossaryId.localeCompare(b.glossaryId));
}

export interface Anachronism { node: string; epoch: string; prerequisite: string; prerequisiteEpoch: string }

/** A node cannot need something invented in a later epoch than itself. */
export function anachronisms(st: ForgeState, g: GraphIndex): Anachronism[] {
  const rank = (e: string) => (EPOCHS as readonly string[]).indexOf(e);
  const out: Anachronism[] = [];
  for (const n of g.nodes) for (const p of g.prereqs.get(n.id) ?? []) {
    const pn = st.nodes.get(p)!;
    if (rank(pn.epoch) > rank(n.epoch)) out.push({ node: n.id, epoch: n.epoch, prerequisite: p, prerequisiteEpoch: pn.epoch });
  }
  return out;
}

/** What breaks if a node is lost or proven wrong: every node that can no longer be reached. */
export function counterfactual(st: ForgeState, g: GraphIndex, removed: string): { removed: string; orphaned: { id: string; title: string }[] } {
  const lost = new Set<string>([removed]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of g.nodes) {
      if (lost.has(n.id)) continue;
      if ((g.prereqs.get(n.id) ?? []).some((p) => lost.has(p))) { lost.add(n.id); changed = true; }
    }
  }
  lost.delete(removed);
  return { removed, orphaned: [...lost].sort().map((id) => ({ id, title: st.nodes.get(id)!.title })) };
}

export function danglingReferences(st: ForgeState): { from: string; kind: string; ref: string }[] {
  const out: { from: string; kind: string; ref: string }[] = [];
  for (const n of st.nodes.values()) {
    for (const d of n.deps) if (!st.nodes.has(d.nodeId)) out.push({ from: n.id, kind: 'dependency', ref: d.nodeId });
    for (const r of [...n.inputs, ...n.outputs]) if (!st.terms.has(r.glossaryId)) out.push({ from: n.id, kind: 'resource', ref: r.glossaryId });
    for (const t of n.tools) if (!st.terms.has(t)) out.push({ from: n.id, kind: 'tool', ref: t });
  }
  for (const c of st.claims.values()) {
    if (c.withdrawn) continue;
    for (const sid of c.sourceIds) if (!st.sources.has(sid)) out.push({ from: c.id, kind: 'source', ref: sid });
  }
  return out;
}
