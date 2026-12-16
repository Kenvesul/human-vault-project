import { randomHex, shortHash } from '../core/canonical.ts';
import type { ClaimRec, Evidence, Fact } from '../core/types.ts';
import type { Forge } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { claimHazard } from '../domain/assess.ts';
import { extractQuantities } from '../domain/units.ts';

export function newClaimId(f: Forge, seed: string): string {
  for (;;) {
    const id = 'c' + shortHash(`${seed}|${randomHex(4)}`, 10);
    if (!f.state.claims.has(id)) return id;
  }
}

export function newChallengeId(f: Forge, seed: string): string {
  for (;;) {
    const id = 'x' + shortHash(`${seed}|${randomHex(4)}`, 10);
    if (!f.state.challenges.has(id)) return id;
  }
}

export function getClaim(f: Forge, id: unknown): ClaimRec {
  const c = typeof id === 'string' ? f.state.claims.get(id) : undefined;
  if (!c) throw new ForgeError(`unknown claim ${String(id)}`, 'forge.not-found');
  return c;
}

/** Accepts evidence as objects, or as "sourceId|locator|quote" strings. */
export function parseEvidence(raw: unknown): Evidence[] {
  if (raw === undefined || raw === null || raw === '') return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list.map((x) => {
    if (typeof x === 'string') {
      const [sourceId, locator, ...rest] = x.split('|');
      return { sourceId: sourceId.trim(), locator: locator?.trim() || undefined, quote: rest.join('|').trim() || undefined };
    }
    return x as Evidence;
  }).filter((e) => e && typeof e.sourceId === 'string' && e.sourceId);
}

export function parseFacts(raw: unknown): Fact[] {
  if (raw === undefined || raw === null || raw === '') return [];
  if (typeof raw === 'string') return parseFacts(JSON.parse(raw));
  return (Array.isArray(raw) ? raw : [raw]) as Fact[];
}

/** "safety[+]" becomes the next free index under that subject. */
export function resolvePath(f: Forge, subject: string, path: string): string {
  const m = path.match(/^(.*)\[\+\]$/);
  if (!m) return path;
  const used = new Set((f.state.bySubject.get(subject) ?? []).map((id) => f.state.claims.get(id)!.path));
  for (let i = 0; ; i++) if (!used.has(`${m[1]}[${i}]`)) return `${m[1]}[${i}]`;
}

export function subjectBrief(f: Forge, id: string) {
  const n = f.state.nodes.get(id);
  if (n) return { id, type: 'node', title: n.title, branch: n.branch, epoch: n.epoch, hazard: n.hazard };
  const t = f.state.terms.get(id);
  if (t) return { id, type: 'term', title: t.name, category: t.category, aliases: t.aliases };
  return { id, type: 'missing' };
}

export function sourceBrief(f: Forge, id: string) {
  const s = f.state.sources.get(id);
  if (!s) return { id, missing: true };
  const last = s.checks[s.checks.length - 1];
  return { id, title: s.title, url: s.url, kind: s.kind, authors: s.authors, locator: s.locator, rights: s.rights, doi: s.doi, isbn: s.isbn, lastCheck: last ? { verdict: last.verdict, method: last.method } : null };
}

/**
 * What a verifier sees. Blind: no proposer, no model, no other verdicts, no legacy confidence,
 * so verifiers judge the claim against the sources instead of following the crowd.
 */
export function claimBrief(f: Forge, c: ClaimRec) {
  return {
    claimId: c.id, rev: c.rev, subject: subjectBrief(f, c.subject), path: c.path, kind: c.kind, context: c.context,
    text: c.text, unknownReason: c.unknownReason || undefined, hazard: claimHazard(c, f.state, f.hazardPolicy),
    sources: c.sourceIds.map((id) => sourceBrief(f, id)), evidence: c.evidence,
    facts: c.facts.map(({ property, about, min, max, value, unit, conditions, problem }) => ({ property, about, min, max, value, unit, conditions, problem })),
    quantitiesInText: extractQuantities(c.text).map((q) => ({ text: q.text, dimension: q.dimension })),
    siblings: (f.state.bySubject.get(c.subject) ?? []).filter((id) => id !== c.id).slice(0, 40).map((id) => {
      const s = f.state.claims.get(id)!; return { claimId: id, path: s.path, text: s.text };
    }),
  };
}

/** Everything about a claim, for proposers, adjudicators and humans. */
export function claimDossier(f: Forge, c: ClaimRec) {
  const a = f.derived().assessments.get(c.id)!;
  const run = (id: string) => { const r = f.state.runs.get(id); return r ? { run: id, role: r.role, model: r.model, family: r.family, name: r.name || undefined } : { run: id }; };
  return {
    ...claimBrief(f, c), origin: c.origin, attributedModel: c.attributedModel, proposedBy: run(c.proposedBy), legacy: c.legacy, createdAt: c.createdAt,
    assessment: a,
    history: c.history.map((h) => ({ ...h, by: run(h.by) })),
    verifications: c.verifications.map((v) => ({ ...run(v.run), rev: v.rev, verdict: v.verdict, p: v.p, note: v.note, evidence: v.evidence, ts: v.ts, current: v.rev === c.rev })),
    challenges: c.challengeIds.map((id) => f.state.challenges.get(id)!).map((ch) => ({ ...ch, by: run(ch.run), current: ch.rev === c.rev })),
    redTeam: c.redTeam, ruling: c.ruling, withdrawn: c.withdrawn,
    factsBy: c.factsBy ? run(c.factsBy) : undefined,
  };
}

/** After an action that does a leased task's work, close the lease so others see it as done. */
export function autoComplete(f: Forge, kinds: string[], target: string, outcome = 'done', note = ''): void {
  const run = f.session?.run;
  if (!run) return;
  for (const t of f.derived().tasks) {
    if (t.target !== target || !kinds.includes(t.kind)) continue;
    const lease = f.state.leases.get(t.id);
    if (lease && lease.run === run) {
      try { f.write('task.completed', { taskId: t.id, kind: t.kind, target, rev: t.rev, outcome, note: note || `completed by ${t.kind} action` }); } catch { /* lease already closed */ }
    }
  }
}

export function requireText(v: unknown, name: string, min = 1): string {
  if (typeof v !== 'string' || v.trim().length < min) throw new ForgeError(`${name} is required${min > 1 ? ` (≥ ${min} characters)` : ''}`, 'forge.bad-input');
  return v.trim();
}
