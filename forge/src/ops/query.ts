import type { Forge } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { tokens } from '../domain/consistency.ts';
import { buildPlan, counterfactual as cf, depths, findCycles, frontier as fr, supplyGaps, anachronisms } from '../domain/graph.ts';
import { availability } from '../domain/tasks.ts';
import { claimDossier, sourceBrief } from './common.ts';
import { taskPayload } from './work.ts';

export function show(f: Forge, a: { id: string }) {
  const id = String(a.id ?? '').trim();
  const st = f.state;
  if (st.claims.has(id)) return { type: 'claim', ...claimDossier(f, st.claims.get(id)!) };
  if (st.challenges.has(id)) { const ch = st.challenges.get(id)!; return { type: 'challenge', ...ch, claim: claimDossier(f, st.claims.get(ch.claimId)!) }; }
  if (st.nodes.has(id)) {
    const n = st.nodes.get(id)!; const d = f.derived();
    const claims = (st.bySubject.get(id) ?? []).map((cid) => { const c = st.claims.get(cid)!; const as = d.assessments.get(cid)!; return { claimId: cid, path: c.path, status: as.status, hazard: as.hazard, text: c.text }; });
    return { type: 'node', ...n, dependents: d.graph.dependents.get(id), reach: d.reach.get(id), depth: depths(d.graph).get(id), claims };
  }
  if (st.terms.has(id)) {
    const t = st.terms.get(id)!; const d = f.derived();
    return { type: 'term', ...t, producedBy: d.graph.producers.get(id) ?? [], usedBy: d.graph.consumers.get(id) ?? [], claims: (st.bySubject.get(id) ?? []).map((cid) => ({ claimId: cid, path: st.claims.get(cid)!.path, text: st.claims.get(cid)!.text })) };
  }
  if (st.sources.has(id)) {
    const s = st.sources.get(id)!;
    return { type: 'source', ...s, citedBy: [...st.claims.values()].filter((c) => c.sourceIds.includes(id)).map((c) => c.id) };
  }
  if (st.runs.has(id)) {
    const r = st.runs.get(id)!;
    return { type: 'run', ...r, publicKey: undefined, notes: st.notes.filter((n) => n.run === id).slice(-10) };
  }
  const task = f.derived().tasks.find((t) => t.id === id);
  if (task) return { type: 'task', ...task, availability: availability(task, f.session?.run ?? null, st, f.now()), payload: taskPayload(f, task) };
  const finding = f.derived().findings.find((x) => x.id === id);
  if (finding) return { type: 'finding', ...finding };
  throw new ForgeError(`nothing found with id ${id}`, 'forge.not-found');
}

export function search(f: Forge, a: { query: string; limit?: number; types?: string[] }) {
  const q = tokens(String(a.query ?? ''));
  if (!q.size) throw new ForgeError('query is empty', 'forge.bad-input');
  const types = new Set(a.types ?? ['node', 'term', 'claim', 'source']);
  const results: { type: string; id: string; title: string; score: number }[] = [];
  const score = (text: string, boost = 1) => {
    const t = tokens(text); let hit = 0;
    for (const w of q) { if (t.has(w)) hit += 1; else if ([...t].some((x) => x.startsWith(w) || w.startsWith(x) && x.length > 3)) hit += 0.5; }
    return hit ? (hit / q.size) * boost : 0;
  };
  const st = f.state;
  if (types.has('node')) for (const n of st.nodes.values()) { const s = score(`${n.title} ${n.tags.join(' ')} ${n.id}`, 1.5); if (s) results.push({ type: 'node', id: n.id, title: n.title, score: s }); }
  if (types.has('term')) for (const t of st.terms.values()) { const s = score(`${t.name} ${t.aliases.join(' ')} ${t.id}`, 1.3); if (s) results.push({ type: 'term', id: t.id, title: t.name, score: s }); }
  if (types.has('source')) for (const s of st.sources.values()) { const sc = score(`${s.title} ${s.authors} ${s.id}`, 1.1); if (sc) results.push({ type: 'source', id: s.id, title: s.title, score: sc }); }
  if (types.has('claim')) for (const c of st.claims.values()) { if (c.withdrawn) continue; const s = score(`${c.text ?? ''} ${c.context}`); if (s) results.push({ type: 'claim', id: c.id, title: `${c.subject} · ${String(c.text ?? c.unknownReason).slice(0, 110)}`, score: s }); }
  results.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
  return { query: a.query, results: results.slice(0, a.limit ?? 15).map((r) => ({ ...r, score: Math.round(r.score * 100) / 100 })) };
}

export function plan(f: Forge, a: { nodeId: string }) {
  return buildPlan(f.state, f.derived().graph, String(a.nodeId));
}

export function frontier(f: Forge, a: { have?: string[]; done?: string[]; strict?: boolean }) {
  return fr(f.state, f.derived().graph, a.have ?? [], a.done ?? [], !!a.strict);
}

export function counterfactual(f: Forge, a: { nodeId: string }) {
  if (!f.state.nodes.has(a.nodeId)) throw new ForgeError(`unknown node ${a.nodeId}`, 'forge.not-found');
  return cf(f.state, f.derived().graph, a.nodeId);
}

export function graphStats(f: Forge) {
  const d = f.derived();
  const dep = depths(d.graph);
  const nodes = d.graph.nodes;
  const byBranch: Record<string, number> = {}; const byEpoch: Record<string, number> = {};
  for (const n of nodes) { byBranch[n.branch] = (byBranch[n.branch] ?? 0) + 1; byEpoch[n.epoch] = (byEpoch[n.epoch] ?? 0) + 1; }
  const bottlenecks = nodes.map((n) => ({ id: n.id, title: n.title, reach: d.reach.get(n.id) ?? 0 })).sort((x, y) => y.reach - x.reach).slice(0, 10);
  const deepest = nodes.map((n) => ({ id: n.id, title: n.title, depth: dep.get(n.id) ?? 0 })).sort((x, y) => y.depth - x.depth).slice(0, 10);
  const roots = nodes.filter((n) => !(d.graph.prereqs.get(n.id) ?? []).length).map((n) => n.id);
  const isolated = nodes.filter((n) => !(d.graph.prereqs.get(n.id) ?? []).length && !(d.graph.dependents.get(n.id) ?? []).length).map((n) => n.id);
  return { nodes: nodes.length, edges: [...d.graph.prereqs.values()].reduce((s, l) => s + l.length, 0), byBranch, byEpoch, roots: roots.length, isolated, cycles: findCycles(d.graph), anachronisms: anachronisms(f.state, d.graph), bottlenecks, deepest, supplyGaps: supplyGaps(f.state, d.graph).slice(0, 20) };
}

export function consistency(f: Forge, a: { kind?: string; limit?: number }) {
  const all = f.derived().findings.filter((x) => !a.kind || x.kind === a.kind);
  const byKind: Record<string, number> = {};
  for (const x of all) byKind[x.kind] = (byKind[x.kind] ?? 0) + 1;
  return { total: all.length, byKind, findings: all.slice(0, a.limit ?? 50) };
}

export function leaderboard(f: Forge) {
  const c = f.derived().calibration;
  return {
    groundTruthClaims: c.truths,
    note: 'Brier score: mean squared error of p against ground truth (0 = perfect, 0.25 = coin flip). Weight scales a model’s influence on agent consensus once it has enough graded verdicts. Ground truth comes only from verified human rulings and revealed audit claims.',
    models: c.models,
  };
}

export { sourceBrief };
