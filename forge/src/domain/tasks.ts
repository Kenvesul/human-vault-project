import type { ClaimRec, ForgeState, HazardLevel } from '../core/types.ts';
import { claimAuthors } from '../core/state.ts';
import { shortHash } from '../core/canonical.ts';
import type { Assessment } from './assess.ts';
import type { Finding } from './consistency.ts';
import { supplyGaps } from './graph.ts';
import type { GraphIndex } from './graph.ts';
import { extractQuantities } from './units.ts';

/**
 * The work queue is derived, never stored: every task is a gap in the current state.
 * Doing the work changes the state, and the task disappears by itself. Leases only stop
 * two agents from doing the same task at the same time.
 */

export type TaskKind =
  | 'verify' | 'red-team' | 'adjudicate' | 'respond-challenge' | 'resolve-challenge' | 'revise' | 'fill-unknown'
  | 'check-source' | 'structure-facts' | 'resolve-conflict' | 'fix-integrity' | 'supply-gap' | 'expand-frontier' | 'build' | 'human-review';

export const TASK_KINDS: TaskKind[] = ['verify', 'red-team', 'adjudicate', 'respond-challenge', 'resolve-challenge', 'revise', 'fill-unknown', 'check-source', 'structure-facts', 'resolve-conflict', 'fix-integrity', 'supply-gap', 'expand-frontier', 'build', 'human-review'];

/** Kinds that one agent finishes for everyone: once completed with outcome "done" they disappear. */
export const ONE_SHOT: Set<TaskKind> = new Set(['resolve-conflict', 'fix-integrity', 'supply-gap', 'expand-frontier', 'build', 'adjudicate', 'structure-facts']);

export interface Task {
  id: string;
  kind: TaskKind;
  target: string;
  rev?: number;
  title: string;
  why: string;
  priority: number;
  hazard: HazardLevel;
  audience: 'agent' | 'human' | 'coder';
  excludeRuns: string[];
}

export interface FrontierItem { key: string; title: string; branch: string; epoch: string; why: string; hints?: Record<string, unknown> }
export interface RoadmapItem { key: string; title: string; why: string; acceptance: string[]; size?: string; status?: string }

export interface TaskInputs {
  st: ForgeState;
  assessments: Map<string, Assessment>;
  findings: Finding[];
  graph: GraphIndex;
  reach: Map<string, number>;
  frontier: FrontierItem[];
  roadmap: RoadmapItem[];
}

const HAZARD_MULT: Record<HazardLevel, number> = { none: 1, elevated: 1.25, critical: 1.5 };
const KIND_WEIGHT: Record<string, number> = { safety: 1.3, instruction: 1.2, failure: 1.1, summary: 1, specification: 1, definition: 1, success: 1, cue: 0.9, substitution: 0.8 };
const BASE: Record<TaskKind, number> = {
  'fix-integrity': 120, 'resolve-conflict': 110, 'resolve-challenge': 70, revise: 65, 'respond-challenge': 60, adjudicate: 58, verify: 50,
  'check-source': 45, 'red-team': 40, 'fill-unknown': 35, 'supply-gap': 30, 'expand-frontier': 25, 'structure-facts': 15, build: 15, 'human-review': 200,
};

const round = (x: number) => Math.round(x * 10) / 10;
/** Impact multiplies a task's base priority by 0.5–2, so kinds keep their relative order. */
const scale = (m: number) => Math.min(2, Math.max(0.5, m / 3));
const taskId = (kind: string, target: string, rev?: number) => 't' + shortHash(`${kind}|${target}|${rev ?? ''}`);

export function impactOf(subject: string, inp: TaskInputs): number {
  if (inp.st.nodes.has(subject)) return 1 + Math.log2(1 + (inp.reach.get(subject) ?? 0));
  return 1 + Math.log2(1 + (inp.graph.consumers.get(subject)?.length ?? 0));
}

export function generateTasks(inp: TaskInputs): Task[] {
  const { st, assessments } = inp;
  const tasks: Task[] = [];
  const add = (t: Omit<Task, 'id'>) => tasks.push({ ...t, id: taskId(t.kind, t.target, t.rev), priority: round(t.priority) });

  for (const c of st.claims.values()) {
    const a = assessments.get(c.id);
    if (!a || c.withdrawn) continue;
    const runBy = st.runs.get(c.proposedBy);
    if (runBy?.role === 'auditor' && c.audit?.label) continue;
    const authors = [...claimAuthors(c)];
    const impact = impactOf(c.subject, inp) * HAZARD_MULT[a.hazard] * (KIND_WEIGHT[c.kind] ?? 1);
    const label = `${c.subject} · ${c.context || c.path}`;
    switch (a.status) {
      case 'proposed':
      case 'corroborating': {
        const done = c.verifications.filter((v) => v.rev === c.rev).map((v) => v.run);
        add({ kind: 'verify', target: c.id, rev: c.rev, title: `Verify: ${label}`, why: a.needs.join('; '), priority: BASE.verify * scale(impact * (a.supports === 0 ? 1.2 : 1)), hazard: a.hazard, audience: 'agent', excludeRuns: [...authors, ...done] });
        if (a.supports > 0 && (a.hazard !== 'none' || (inp.reach.get(c.subject) ?? 0) >= 3) && !a.redTeamed) {
          add({ kind: 'red-team', target: c.id, rev: c.rev, title: `Red-team: ${label}`, why: `high-impact or hazardous claim with support but no adversarial pass (${a.hazard} hazard, ${inp.reach.get(c.subject) ?? 0} dependent nodes)`, priority: BASE['red-team'] * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: [...authors, ...c.redTeam.filter((r) => r.rev === c.rev).map((r) => r.run)] });
        }
        break;
      }
      case 'contested': {
        if (!a.openChallenges.length) add({ kind: 'adjudicate', target: c.id, rev: c.rev, title: `Adjudicate dissent: ${label}`, why: `${a.supports} support vs ${a.refutes} refute; decide with a formal challenge or a revision`, priority: BASE.adjudicate * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: authors });
        break;
      }
      case 'refuted':
      case 'needs-revision':
        add({ kind: 'revise', target: c.id, rev: c.rev, title: `Revise: ${label}`, why: a.needs.join('; '), priority: BASE.revise * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: [] });
        break;
      case 'unknown':
        add({ kind: 'fill-unknown', target: c.id, rev: c.rev, title: `Fill unknown: ${label}`, why: `explicit unknown: ${c.unknownReason}`, priority: BASE['fill-unknown'] * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: [] });
        break;
      case 'ready-for-human':
        add({ kind: 'human-review', target: c.id, rev: c.rev, title: `Human ruling: ${label}`, why: `${a.supports} independent supports across ${a.families.join(', ')}; consensus ${a.consensus}`, priority: BASE['human-review'] * scale(impact), hazard: a.hazard, audience: 'human', excludeRuns: [] });
        break;
    }
    if (c.text && !c.facts.length && a.status !== 'refuted' && extractQuantities(c.text).length) {
      add({ kind: 'structure-facts', target: c.id, rev: c.rev, title: `Structure quantities: ${label}`, why: 'the text states quantities but carries no structured facts, so the consistency engine cannot check them', priority: BASE['structure-facts'] * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: [] });
    }
  }

  for (const ch of st.challenges.values()) {
    if (ch.resolution) continue;
    const c = st.claims.get(ch.claimId);
    if (!c || c.withdrawn || ch.rev !== c.rev) continue;
    const a = assessments.get(c.id)!;
    const impact = impactOf(c.subject, inp) * HAZARD_MULT[a.hazard];
    if (!ch.responses.length) add({ kind: 'respond-challenge', target: ch.id, title: `Respond to ${ch.kind} challenge on ${c.id}`, why: 'a challenge with no response: defend with evidence, or concede and revise the claim', priority: BASE['respond-challenge'] * scale(impact), hazard: a.hazard, audience: 'agent', excludeRuns: [ch.run] });
    add({ kind: 'resolve-challenge', target: ch.id, title: `Resolve ${ch.kind} challenge on ${c.id}`, why: ch.responses.length ? 'challenge and response are both in: an independent run should decide' : 'unanswered challenge: decide on the merits if no response comes', priority: BASE['resolve-challenge'] * scale(impact) * (ch.responses.length ? 1 : 0.6), hazard: a.hazard, audience: 'agent', excludeRuns: [ch.run, ...claimAuthors(c)] });
  }

  const citing = new Map<string, number>();
  for (const c of st.claims.values()) if (!c.withdrawn) for (const s of c.sourceIds) citing.set(s, (citing.get(s) ?? 0) + 1);
  for (const src of st.sources.values()) {
    if (src.checks.some((k) => st.runs.get(k.run)?.role === 'agent')) continue;
    const n = citing.get(src.id) ?? 0;
    add({ kind: 'check-source', target: src.id, title: `Check source: ${src.title}`, why: `${n} claim(s) cite it; no agent has compared the record with the real ${src.doi ? 'DOI' : src.isbn ? 'ISBN' : 'source'} yet`, priority: BASE['check-source'] * scale(1 + Math.log2(1 + n)), hazard: 'none', audience: 'agent', excludeRuns: [] });
  }

  for (const f of inp.findings) {
    if (f.kind === 'fact-conflict') add({ kind: 'resolve-conflict', target: f.id, title: `Resolve conflict: ${f.message}`, why: 'two live claims state incompatible values for the same property; find which is wrong (or which conditions differ) and challenge or revise', priority: BASE['resolve-conflict'], hazard: 'none', audience: 'agent', excludeRuns: [] });
    else if (f.kind === 'cycle' || f.kind === 'dangling' || f.kind === 'anachronism') add({ kind: 'fix-integrity', target: f.id, title: `Fix ${f.kind}: ${f.message}`, why: 'structural integrity problem in the technology graph', priority: BASE['fix-integrity'] * (f.severity === 'error' ? 1 : 0.6), hazard: 'none', audience: 'agent', excludeRuns: [] });
  }

  for (const gap of supplyGaps(st, inp.graph)) {
    add({ kind: 'supply-gap', target: gap.glossaryId, title: `Supply gap: nothing produces ${gap.name}`, why: `${gap.consumers.length} node(s) need it (${gap.consumers.slice(0, 6).join(', ')}) but no node makes it; propose the node that does`, priority: BASE['supply-gap'] * scale(1 + Math.log2(1 + gap.consumers.length)), hazard: 'none', audience: 'agent', excludeRuns: [] });
  }

  const keys = new Set([...st.nodes.values()].map((n) => n.frontierKey).filter(Boolean));
  for (const item of inp.frontier) {
    if (keys.has(item.key)) continue;
    add({ kind: 'expand-frontier', target: item.key, title: `Expand frontier: ${item.title}`, why: item.why, priority: BASE['expand-frontier'], hazard: 'none', audience: 'agent', excludeRuns: [] });
  }
  for (const item of inp.roadmap) {
    if (item.status === 'done') continue;
    add({ kind: 'build', target: item.key, title: `Build: ${item.title}`, why: item.why, priority: BASE.build, hazard: 'none', audience: 'coder', excludeRuns: [] });
  }

  return tasks.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}

export interface Availability { available: boolean; reason?: string }

export function availability(t: Task, run: string | null, st: ForgeState, nowMs: number): Availability {
  if (run && t.excludeRuns.includes(run)) return { available: false, reason: 'independence: this run wrote or already judged it' };
  const lease = st.leases.get(t.id);
  if (lease && lease.until > nowMs && lease.run !== run) return { available: false, reason: `leased by ${lease.run}` };
  const done = st.completions.get(t.id) ?? [];
  if (run && done.some((d) => d.run === run)) return { available: false, reason: 'this run already completed it' };
  if (ONE_SHOT.has(t.kind) && done.some((d) => d.outcome === 'done')) return { available: false, reason: 'completed' };
  return { available: true };
}

/** Spread parallel agents over different tasks: near-equal priorities are ordered by a per-run hash. */
export function pickFor(tasks: Task[], run: string): Task[] {
  return [...tasks].sort((a, b) => {
    const pa = Math.round(a.priority / 5), pb = Math.round(b.priority / 5);
    if (pa !== pb) return pb - pa;
    return shortHash(run + a.id, 8).localeCompare(shortHash(run + b.id, 8));
  });
}

export function claimLabel(c: ClaimRec): string {
  return `${c.subject} · ${c.context || c.path}`;
}
