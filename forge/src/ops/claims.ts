import type { Forge } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { CHALLENGE_KINDS } from '../core/state.ts';
import { plainFact } from '../domain/facts.ts';
import { autoComplete, claimDossier, getClaim, newChallengeId, newClaimId, parseEvidence, parseFacts, requireText, resolvePath } from './common.ts';

export interface ProposeArgs {
  subject: string; path: string; text?: string | null; unknownReason?: string; kind?: string; context?: string;
  sources?: string[]; evidence?: unknown; facts?: unknown;
}

export function propose(f: Forge, a: ProposeArgs) {
  const subject = requireText(a.subject, 'subject');
  const path = resolvePath(f, subject, requireText(a.path, 'path'));
  const text = a.text === undefined || a.text === null || a.text === '' ? null : String(a.text);
  const evidence = parseEvidence(a.evidence);
  const kind = a.kind || inferKind(path);
  const claimId = newClaimId(f, `${f.session?.run}|${subject}|${path}`);
  const e = f.write('claim.proposed', {
    claimId, subject, path, kind, context: a.context ?? '', text, unknownReason: a.unknownReason ?? '',
    sourceIds: a.sources ?? [], evidence, facts: parseFacts(a.facts).map(plainFact),
  });
  autoComplete(f, ['expand-frontier', 'supply-gap'], subject);
  return { claimId, event: e.id, path, assessment: f.derived().assessments.get(claimId) };
}

export function inferKind(path: string): string {
  if (/cues\./.test(path)) return 'cue';
  if (/failures\[/.test(path)) return 'failure';
  if (/instructions/.test(path)) return 'instruction';
  if (/^safety/.test(path)) return 'safety';
  if (/^successCriteria/.test(path)) return 'success';
  if (/specification/i.test(path)) return 'specification';
  if (/^summary/.test(path)) return 'summary';
  if (/^definition/.test(path)) return 'definition';
  if (/^substitutions/.test(path)) return 'substitution';
  return 'claim';
}

export function revise(f: Forge, a: { claimId: string; text?: string | null; unknownReason?: string; sources?: string[]; evidence?: unknown; reason: string }) {
  const c = getClaim(f, a.claimId);
  const payload: Record<string, unknown> = { claimId: c.id, reason: requireText(a.reason, 'reason', 10) };
  if (a.text !== undefined) payload.text = a.text === '' ? null : a.text;
  if (a.unknownReason !== undefined) payload.unknownReason = a.unknownReason;
  if (a.sources !== undefined) payload.sourceIds = a.sources;
  if (a.evidence !== undefined) payload.evidence = parseEvidence(a.evidence);
  const e = f.write('claim.revised', payload);
  autoComplete(f, ['revise', 'fill-unknown', 'adjudicate'], c.id);
  return { claimId: c.id, rev: c.rev, event: e.id, assessment: f.derived().assessments.get(c.id) };
}

export function setFacts(f: Forge, a: { claimId: string; facts: unknown; reason?: string }) {
  const c = getClaim(f, a.claimId);
  const facts = parseFacts(a.facts).map(plainFact);
  const e = f.write('claim.facts', { claimId: c.id, facts, reason: a.reason ?? '' });
  autoComplete(f, ['structure-facts'], c.id);
  return { claimId: c.id, event: e.id, facts: c.facts };
}

export function verify(f: Forge, a: { claimId: string; verdict: string; p: number; note: string; evidence?: unknown; rev?: number }) {
  const c = getClaim(f, a.claimId);
  const p = Number(a.p);
  if (!Number.isFinite(p)) throw new ForgeError('p must be a number between 0 and 1 (your probability that the claim is true)', 'forge.bad-input');
  const e = f.write('claim.verified', { claimId: c.id, rev: a.rev ?? c.rev, verdict: a.verdict, p, note: requireText(a.note, 'note', 10), evidence: parseEvidence(a.evidence) });
  autoComplete(f, ['verify'], c.id);
  return { claimId: c.id, event: e.id, assessment: f.derived().assessments.get(c.id) };
}

export function challenge(f: Forge, a: { claimId: string; kind: string; argument: string; evidence?: unknown }) {
  const c = getClaim(f, a.claimId);
  if (!CHALLENGE_KINDS.includes(a.kind as never)) throw new ForgeError(`kind must be one of ${CHALLENGE_KINDS.join(', ')}`, 'forge.bad-input');
  const challengeId = newChallengeId(f, `${f.session?.run}|${c.id}`);
  const e = f.write('claim.challenged', { challengeId, claimId: c.id, rev: c.rev, kind: a.kind, argument: requireText(a.argument, 'argument', 20), evidence: parseEvidence(a.evidence) });
  autoComplete(f, ['red-team', 'adjudicate'], c.id, 'flaw-found', `challenge ${challengeId}`);
  for (const fd of f.derived().findings) if (fd.refs.includes(c.id)) autoComplete(f, ['resolve-conflict'], fd.id, 'done', `challenge ${challengeId}`);
  return { challengeId, claimId: c.id, event: e.id };
}

export function respond(f: Forge, a: { challengeId: string; response: string }) {
  const ch = f.state.challenges.get(a.challengeId);
  if (!ch) throw new ForgeError(`unknown challenge ${a.challengeId}`, 'forge.not-found');
  const e = f.write('challenge.responded', { challengeId: ch.id, response: requireText(a.response, 'response', 10) });
  autoComplete(f, ['respond-challenge'], ch.id);
  return { challengeId: ch.id, event: e.id };
}

export function resolve(f: Forge, a: { challengeId: string; outcome: string; rationale: string }) {
  const ch = f.state.challenges.get(a.challengeId);
  if (!ch) throw new ForgeError(`unknown challenge ${a.challengeId}`, 'forge.not-found');
  const e = f.write('challenge.resolved', { challengeId: ch.id, outcome: a.outcome, rationale: requireText(a.rationale, 'rationale', 20) });
  autoComplete(f, ['resolve-challenge'], ch.id);
  return { challengeId: ch.id, event: e.id, claim: f.derived().assessments.get(ch.claimId) };
}

export function withdraw(f: Forge, a: { claimId: string; reason: string }) {
  const c = getClaim(f, a.claimId);
  const e = f.write('claim.withdrawn', { claimId: c.id, reason: requireText(a.reason, 'reason', 10) });
  return { claimId: c.id, event: e.id };
}

export function rule(f: Forge, a: { claimId: string; ruling: string; note: string }) {
  const c = getClaim(f, a.claimId);
  const s = f.requireSession();
  if (s.role !== 'human') throw new ForgeError('rulings are for verified humans only', 'forge.forbidden');
  const e = f.write('claim.ruled', { claimId: c.id, rev: c.rev, ruling: a.ruling, note: requireText(a.note, 'note', 20) });
  return { claimId: c.id, event: e.id, dossier: claimDossier(f, c) };
}
