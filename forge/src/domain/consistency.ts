import type { ClaimRec, ForgeConfig, ForgeState, NormalizedFact } from '../core/types.ts';
import { shortHash } from '../core/canonical.ts';
import { anachronisms, danglingReferences, findCycles, indexGraph } from './graph.ts';
import type { GraphIndex } from './graph.ts';
import { extractQuantities } from './units.ts';

/**
 * Consistency engine: finds places where the knowledge base disagrees with itself.
 * Each finding has a stable id so tasks and notes can refer to it across runs.
 */

export interface Finding {
  id: string;
  kind: 'fact-conflict' | 'fact-problem' | 'fact-ungrounded' | 'duplicate' | 'cycle' | 'anachronism' | 'dangling' | 'source-failed';
  severity: 'error' | 'warning' | 'info';
  message: string;
  refs: string[];
  detail?: unknown;
}

const live = (c: ClaimRec) => !c.withdrawn && c.audit?.label !== 'false';
const fmt = (f: NormalizedFact) => (f.value !== undefined ? `${f.value}` : `${f.min ?? '−∞'}–${f.max ?? '∞'}`) + ` ${f.unit}`;

export function factConflicts(st: ForgeState, cfg: ForgeConfig): Finding[] {
  const groups = new Map<string, { claim: ClaimRec; fact: NormalizedFact }[]>();
  for (const c of st.claims.values()) {
    if (!live(c)) continue;
    for (const f of c.facts) {
      if (f.problem || f.siMin === undefined || f.siMax === undefined) continue;
      const key = `${f.about || c.subject}|${f.property}|${(f.conditions ?? '').trim().toLowerCase()}`;
      const list = groups.get(key) ?? []; list.push({ claim: c, fact: f }); groups.set(key, list);
    }
  }
  const out: Finding[] = [];
  const tol = cfg.consistency.relativeTolerance;
  for (const [key, list] of groups) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.claim.id === b.claim.id) continue;
      const slack = tol * Math.max(Math.abs(a.fact.siMin!), Math.abs(a.fact.siMax!), Math.abs(b.fact.siMin!), Math.abs(b.fact.siMax!), 1e-12);
      const gap = Math.max(a.fact.siMin! - b.fact.siMax!, b.fact.siMin! - a.fact.siMax!);
      if (gap > slack) {
        const [about, property, conditions] = key.split('|');
        out.push({
          id: 'f' + shortHash(`conflict|${key}|${[a.claim.id, b.claim.id].sort().join('|')}`), kind: 'fact-conflict', severity: 'error',
          message: `${property} of ${about}${conditions ? ` (${conditions})` : ''}: ${a.claim.id} says ${fmt(a.fact)}, ${b.claim.id} says ${fmt(b.fact)}`,
          refs: [a.claim.id, b.claim.id], detail: { about, property, conditions, gapSI: gap },
        });
      }
    }
  }
  return out;
}

export function factProblems(st: ForgeState): Finding[] {
  const out: Finding[] = [];
  for (const c of st.claims.values()) {
    if (!live(c)) continue;
    c.facts.forEach((f, i) => {
      if (f.problem) out.push({ id: 'f' + shortHash(`problem|${c.id}|${i}|${f.problem}`), kind: 'fact-problem', severity: 'warning', message: `${c.id} fact ${i + 1}: ${f.problem}`, refs: [c.id] });
    });
    const qs = extractQuantities(c.text);
    c.facts.forEach((f, i) => {
      if (f.problem || f.siMin === undefined) return;
      const grounded = qs.some((q) => q.dimension === f.dimension && rangesTouch(q.siMin, q.siMax, f.siMin!, f.siMax!));
      if (!grounded) out.push({ id: 'f' + shortHash(`ungrounded|${c.id}|${i}`), kind: 'fact-ungrounded', severity: 'warning', message: `${c.id} fact ${i + 1} (${f.property} ${fmt(f)}) does not match any quantity in the claim text`, refs: [c.id] });
    });
  }
  return out;
}

function rangesTouch(a1: number, a2: number, b1: number, b2: number): boolean {
  const slack = 0.01 * Math.max(Math.abs(a1), Math.abs(a2), Math.abs(b1), Math.abs(b2), 1e-12);
  return a1 <= b2 + slack && b1 <= a2 + slack;
}

const STOP = new Set('a an the of and or to in on for with by from at as is are be be into that this it its use using used than then when while over under via per not no'.split(' '));
export function tokens(text: string | null): Set<string> {
  return new Set(String(text ?? '').toLowerCase().replace(/[^a-z0-9°%.\s-]/g, ' ').split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t)));
}
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 0;
  let inter = 0; for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

export function duplicates(st: ForgeState, cfg: ForgeConfig): Finding[] {
  const out: Finding[] = [];
  for (const ids of st.bySubject.values()) {
    const cs = ids.map((id) => st.claims.get(id)!).filter((c) => live(c) && c.text);
    const toks = cs.map((c) => tokens(c.text));
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      if (toks[i].size < 4 || toks[j].size < 4) continue;
      const sim = jaccard(toks[i], toks[j]);
      if (sim >= cfg.consistency.duplicateJaccard) {
        out.push({ id: 'f' + shortHash(`dup|${cs[i].id}|${cs[j].id}`), kind: 'duplicate', severity: 'info', message: `${cs[i].id} and ${cs[j].id} on ${cs[i].subject} are near-duplicates (Jaccard ${sim.toFixed(2)})`, refs: [cs[i].id, cs[j].id] });
      }
    }
  }
  return out;
}

export function structuralFindings(st: ForgeState, g: GraphIndex = indexGraph(st)): Finding[] {
  const out: Finding[] = [];
  for (const cyc of findCycles(g)) out.push({ id: 'f' + shortHash(`cycle|${cyc.join('|')}`), kind: 'cycle', severity: 'error', message: `prerequisite cycle: ${cyc.join(' → ')}`, refs: cyc });
  for (const a of anachronisms(st, g)) out.push({ id: 'f' + shortHash(`anachronism|${a.node}|${a.prerequisite}`), kind: 'anachronism', severity: 'warning', message: `${a.node} (${a.epoch}) requires ${a.prerequisite} from a later epoch (${a.prerequisiteEpoch})`, refs: [a.node, a.prerequisite] });
  for (const d of danglingReferences(st)) out.push({ id: 'f' + shortHash(`dangling|${d.from}|${d.kind}|${d.ref}`), kind: 'dangling', severity: 'warning', message: `${d.from} references missing ${d.kind} ${d.ref}`, refs: [d.from, d.ref] });
  for (const src of st.sources.values()) {
    const last = src.checks[src.checks.length - 1];
    if (last && (last.verdict === 'mismatch' || last.verdict === 'not-found')) {
      const users = [...st.claims.values()].filter((c) => live(c) && c.sourceIds.includes(src.id)).map((c) => c.id);
      out.push({ id: 'f' + shortHash(`source|${src.id}|${last.verdict}`), kind: 'source-failed', severity: 'error', message: `source ${src.id} failed its latest check (${last.verdict}); ${users.length} claim(s) cite it`, refs: [src.id, ...users.slice(0, 50)] });
    }
  }
  return out;
}

export function consistencyReport(st: ForgeState, cfg: ForgeConfig): Finding[] {
  const g = indexGraph(st);
  return [...structuralFindings(st, g), ...factConflicts(st, cfg), ...factProblems(st), ...duplicates(st, cfg)];
}
