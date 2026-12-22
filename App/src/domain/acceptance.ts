import type { Claim, GlossaryEntry, VaultNode } from '../model.ts';
import { now, uniqueId, reviseNode } from './revisions.ts';
import { awaitsAcceptance, claimMateriallyChanged, claimContextForEntry, claimsOf, lineageClaims } from './claims.ts';

export function reconcileClaimAcceptance(
  prev: Claim | undefined,
  next: Claim,
  prevContext = '',
  nextContext = '',
): Claim {
  if (next.origin !== 'ai-inferred') return next;
  const inherited = prev && prev.acceptedBy.trim() && next.acceptedBy === prev.acceptedBy;
  if ((!prev && next.acceptedBy.trim()) || (inherited && claimMateriallyChanged(prev, next, prevContext, nextContext))) {
    const cleared = { ...next, acceptedBy: '' };
    delete cleared.acceptanceId;
    return cleared;
  }
  return next;
}

function lineageKeyMap(
  entry: VaultNode | GlossaryEntry,
): Map<string, { claim: Claim; context: string; path: string }> {
  const map = new Map<string, { claim: Claim; context: string; path: string }>();
  for (const item of lineageClaims(entry)) {
    map.set(item.key, { claim: item.claim, context: claimContextForEntry(entry, item.path), path: item.path });
  }
  return map;
}

export function reconcileNodeAiAcceptance(previous: VaultNode | undefined, next: VaultNode): VaultNode {
  if (!previous) return next;
  const prevMap = lineageKeyMap(previous);
  const updated = structuredClone(next);
  const reconcile = (key: string, claim: Claim, context = '') => {
    const prevItem = prevMap.get(key);
    return reconcileClaimAcceptance(prevItem?.claim, claim, prevItem?.context ?? '', context);
  };
  updated.summary = reconcile('summary', updated.summary);
  updated.outputSpecification = reconcile('outputSpecification', updated.outputSpecification);
  updated.inputs = updated.inputs.map((r) => ({
    ...r,
    specification: reconcile(
      `inputs:${encodeURIComponent(r.glossaryId)}.specification`,
      r.specification,
      `${r.glossaryId}:${r.quantity.trim()}:${r.unit.trim()}`,
    ),
  }));
  updated.outputs = updated.outputs.map((r) => ({
    ...r,
    specification: reconcile(
      `outputs:${encodeURIComponent(r.glossaryId)}.specification`,
      r.specification,
      `${r.glossaryId}:${r.quantity.trim()}:${r.unit.trim()}`,
    ),
  }));
  updated.safety = updated.safety.map((c, idx) => reconcile(`safety[${idx}]`, c));
  updated.successCriteria = updated.successCriteria.map((c, idx) => reconcile(`successCriteria[${idx}]`, c));
  updated.steps = updated.steps.map((step) => {
    const stepPrefix = `steps:${encodeURIComponent(step.id)}`;
    return {
      ...step,
      instructions: reconcile(`${stepPrefix}.instructions`, step.instructions),
      cues: Object.fromEntries(
        Object.entries(step.cues).map(([sense, cue]) => [
          sense,
          cue ? reconcile(`${stepPrefix}.cues.${sense}`, cue) : cue,
        ]),
      ),
      failures: step.failures.map((f) => {
        const fPrefix = `failures:${encodeURIComponent(f.id)}`;
        return {
          ...f,
          description: reconcile(`${fPrefix}.description`, f.description, f.severity),
          cause: reconcile(`${fPrefix}.cause`, f.cause, f.severity),
          resolution: reconcile(`${fPrefix}.resolution`, f.resolution, f.severity),
        };
      }),
    };
  });
  return updated;
}

export function reconcileGlossaryAiAcceptance(
  previous: GlossaryEntry | undefined,
  next: GlossaryEntry,
): GlossaryEntry {
  if (!previous) return next;
  const prevMap = lineageKeyMap(previous);
  const updated = structuredClone(next);
  const prevDef = prevMap.get('definition');
  updated.definition = reconcileClaimAcceptance(prevDef?.claim, updated.definition, prevDef?.context ?? '', '');
  updated.substitutions = updated.substitutions.map((sub, idx) => {
    const prevSub = prevMap.get(`substitutions[${idx}]`);
    return reconcileClaimAcceptance(prevSub?.claim, sub, prevSub?.context ?? '', '');
  });
  return updated;
}

/** The reviewer's own rating of an accepted claim, with the reason for it. AI never sets either. */
export type AcceptedConfidence = ReadonlyMap<string, { confidence: Claim['confidence']; rationale: string }>;

function acceptPending(
  entry: VaultNode | GlossaryEntry,
  revisionId: string,
  reviewer: string,
  claimPaths?: string[],
  stalePaths?: ReadonlySet<string>,
  ratings?: AcceptedConfidence,
): boolean {
  let updated = false;
  for (const [path, claim] of claimsOf(entry)) {
    if (!awaitsAcceptance(claim, stalePaths?.has(`${revisionId}:${path}`))) continue;
    if (claimPaths && !claimPaths.includes(path)) continue;
    claim.acceptedBy = reviewer;
    claim.acceptanceId = entry.revisionId;
    const rating = ratings?.get(path);
    // An unknown has nothing to rate.
    if (rating && claim.text?.trim()) {
      claim.confidence = rating.confidence;
      claim.confidenceRationale = rating.rationale.trim();
    }
    updated = true;
  }
  return updated;
}

/** Creates a new immutable node revision recording human acceptance on AI-inferred claims while preserving AI lineage. */
export function acceptAiClaimsInNode(
  node: VaultNode,
  acceptedBy: string,
  claimPaths?: string[],
  changeNote?: string,
  stalePaths?: ReadonlySet<string>,
  ratings?: AcceptedConfidence,
): VaultNode {
  const reviewer = acceptedBy.trim();
  if (!reviewer) throw new Error('Provide the name of the human reviewer accepting these claims.');
  const next = reviseNode(
    node,
    changeNote?.trim() || `Human acceptance recorded by ${reviewer} for AI-inferred claims`,
  );
  if (!acceptPending(next, node.revisionId, reviewer, claimPaths, stalePaths, ratings)) {
    throw new Error('No pending AI-inferred claims matched for acceptance.');
  }
  return next;
}

/** Creates a new immutable glossary revision recording human acceptance on AI-inferred definition/substitutions while keeping term state separate. */
export function acceptAiClaimsInGlossary(
  entry: GlossaryEntry,
  acceptedBy: string,
  claimPaths?: string[],
  changeNote?: string,
  stalePaths?: ReadonlySet<string>,
  ratings?: AcceptedConfidence,
): GlossaryEntry {
  const reviewer = acceptedBy.trim();
  if (!reviewer) throw new Error('Provide the name of the human reviewer accepting these claims.');
  const next: GlossaryEntry = {
    ...structuredClone(entry),
    revisionId: uniqueId(),
    version: entry.version + 1,
    createdAt: now(),
    changeNote: changeNote?.trim() || `Human acceptance recorded by ${reviewer} for glossary AI-inferred claims`,
  };
  if (!acceptPending(next, entry.revisionId, reviewer, claimPaths, stalePaths, ratings)) {
    throw new Error('No pending AI-inferred glossary claims matched for acceptance.');
  }
  return next;
}
