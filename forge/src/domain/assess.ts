import type { ClaimRec, ClaimStatus, ForgeConfig, ForgeState, HazardLevel, Verification } from '../core/types.ts';
import { claimAuthors } from '../core/state.ts';
import { maxHazard, textHazard } from './hazard.ts';
import type { CompiledHazardPolicy } from './hazard.ts';

/**
 * Derived claim status. Nothing here is stored: status is recomputed from the ledger so a
 * change to quorum rules applies to the whole history at once.
 *
 * `consensus` is an agent-consensus indicator in (0, 1). It is NOT a confidence level and is
 * never exported as one: Human Vault confidence above `low` is set only by a human.
 */

export interface Assessment {
  id: string;
  status: ClaimStatus;
  hazard: HazardLevel;
  supports: number;
  refutes: number;
  insufficient: number;
  families: string[];
  consensus: number;
  openChallenges: string[];
  upheld: string[];
  needed: number;
  redTeamed: boolean;
  needs: string[];
}

const FACTUAL = new Set(['factual', 'source-mismatch', 'unsupported']);

export function independentVerifications(c: ClaimRec, st: ForgeState, cfg: ForgeConfig): Verification[] {
  const authors = claimAuthors(c);
  const authorModels = new Set<string>([c.attributedModel]);
  for (const a of authors) { const r = st.runs.get(a); if (r?.model) authorModels.add(r.model); }
  return c.verifications.filter((v) => {
    if (v.rev !== c.rev || authors.has(v.run)) return false;
    const r = st.runs.get(v.run);
    if (!r) return false;
    if (cfg.independence.requireDifferentModel && authorModels.has(r.model)) return false;
    return true;
  });
}

export function claimHazard(c: ClaimRec, st: ForgeState, policy: CompiledHazardPolicy): HazardLevel {
  const node = st.nodes.get(c.subject);
  return maxHazard(node?.hazard.level ?? 'none', textHazard(policy, c.text), c.kind === 'safety' ? 'elevated' : 'none');
}

export function assessClaim(c: ClaimRec, st: ForgeState, cfg: ForgeConfig, policy: CompiledHazardPolicy, weights: Map<string, number>): Assessment {
  const hazard = claimHazard(c, st, policy);
  const verifs = independentVerifications(c, st, cfg);
  const supports = verifs.filter((v) => v.verdict === 'supports');
  const refutes = verifs.filter((v) => v.verdict === 'refutes');
  const insufficient = verifs.length - supports.length - refutes.length;
  const families = [...new Set(supports.map((v) => st.runs.get(v.run)?.family ?? 'unknown'))].sort();
  const challenges = c.challengeIds.map((id) => st.challenges.get(id)!).filter(Boolean);
  const current = challenges.filter((ch) => ch.rev === c.rev);
  const open = current.filter((ch) => !ch.resolution).map((ch) => ch.id);
  const upheld = current.filter((ch) => ch.resolution?.outcome === 'upheld');
  const dismissed = current.filter((ch) => ch.resolution?.outcome === 'dismissed');
  const needed = cfg.quorum.supports + (hazard !== 'none' ? cfg.quorum.hazardExtraSupports : 0);
  const redTeamed = c.redTeam.some((r) => r.rev === c.rev) || dismissed.length > 0;

  let x = 0;
  for (const v of verifs) {
    const model = st.runs.get(v.run)?.model ?? '';
    x += (weights.get(model) ?? 1) * (2 * v.p - 1) * 2;
  }
  x -= 2 * upheld.length + 0.5 * open.length;
  const consensus = Math.round((1 / (1 + Math.exp(-x))) * 1000) / 1000;

  const needs: string[] = [];
  let status: ClaimStatus;
  if (c.withdrawn) status = 'withdrawn';
  else if (c.audit?.label === 'false') status = 'audit-false';
  else if (c.ruling && c.ruling.rev === c.rev) status = c.ruling.ruling === 'accept' ? 'accepted' : 'rejected';
  else if (upheld.some((ch) => FACTUAL.has(ch.kind))) { status = 'refuted'; needs.push('revise the claim to address the upheld challenge, or withdraw it'); }
  else if (upheld.length) { status = 'needs-revision'; needs.push(`revise to address upheld ${upheld.map((u) => u.kind).join(', ')} challenge`); }
  else if (open.length) { status = 'contested'; needs.push(`${open.length} open challenge(s) need a response and an independent resolution`); }
  else if (c.text === null) { status = 'unknown'; needs.push('research whether sources can fill this explicit unknown'); }
  else if (refutes.length >= cfg.quorum.refutes && refutes.length > supports.length) { status = 'refuted'; needs.push('independent agents refute this: revise, or challenge their reasoning'); }
  else if (refutes.length > 0 && supports.length >= needed) { status = 'contested'; needs.push('verifiers disagree: an independent agent should adjudicate with a formal challenge or revision'); }
  else {
    const missing: string[] = [];
    if (supports.length < needed) missing.push(`${needed - supports.length} more independent supporting verification(s)`);
    if (families.length < cfg.quorum.distinctFamilies) missing.push(`support from ${cfg.quorum.distinctFamilies - families.length} more model family(ies)`);
    if (hazard === 'critical' && cfg.quorum.criticalNeedsRedTeam && !redTeamed) missing.push('a red-team pass by an independent run (critical hazard)');
    if (refutes.length) missing.push(`resolve ${refutes.length} refuting verdict(s)`);
    if (!missing.length) { status = 'ready-for-human'; needs.push('a verified human ruling'); }
    else { status = supports.length ? 'corroborating' : 'proposed'; needs.push(...missing); }
  }
  if (c.ruling && c.ruling.rev !== c.rev) needs.push(`the human ruling applied to rev ${c.ruling.rev}; the current rev ${c.rev} needs a new ruling`);
  return { id: c.id, status, hazard, supports: supports.length, refutes: refutes.length, insufficient, families, consensus, openChallenges: open, upheld: upheld.map((u) => u.id), needed, redTeamed, needs };
}

export function assessAll(st: ForgeState, cfg: ForgeConfig, policy: CompiledHazardPolicy, weights: Map<string, number>): Map<string, Assessment> {
  const out = new Map<string, Assessment>();
  for (const c of st.claims.values()) out.set(c.id, assessClaim(c, st, cfg, policy, weights));
  return out;
}
