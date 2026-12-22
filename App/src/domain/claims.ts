import type { Claim, GlossaryEntry, VaultNode } from '../model.ts';
import { sameRecord } from './equality.ts';

/** What the app writes when nobody has filled a field in yet. It asserts nothing. */
export const UNDOCUMENTED = 'Not yet documented';

export function emptyClaim(reason = UNDOCUMENTED): Claim {
  return {
    text: null,
    unknownReason: reason.trim() || UNDOCUMENTED,
    sourceIds: [],
    origin: 'human',
    confidence: 'unknown',
    contributor: '',
    modelVersion: '',
    acceptedBy: '',
  };
}

/** The words a reader sees for this claim: its text, or the reason given for an unknown. Empty for a blank field. */
export function claimStatement(claim: Claim): string {
  const text = claim.text?.trim();
  if (text) return text;
  const reason = claim.unknownReason.trim();
  return reason === UNDOCUMENTED ? '' : reason;
}

/**
 * An AI-drafted statement counts only once a named human accepts it. That includes the reason an AI
 * gives for an unknown, because a reason can assert facts of its own.
 */
export function awaitsAcceptance(claim: Claim, stale = false): boolean {
  return claim.origin === 'ai-inferred' && Boolean(claimStatement(claim)) && (!claim.acceptedBy.trim() || stale);
}

export function appendModelVersion(priorModel: string, nextModel: string): string {
  const prior = priorModel.trim();
  const next = nextModel.trim();
  if (!prior) return next;
  if (!next || prior === next) return prior;
  const parts = modelTokens(prior);
  if (parts.includes(next)) return prior;
  return [...parts, next].join(' -> ');
}

/**
 * The model a token names, without a trailing parenthetical description, so that
 * "Gemini 4 Neon (Reputable-Source Distillation)" and "Gemini 4 Neon" name the same model.
 */
export function modelIdentity(token: string): string {
  return token.replace(/\s*\([^()]*\)$/, '').trim();
}

export function modelTokens(modelVersion: string): string[] {
  return modelVersion
    .split(' -> ')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function claimMateriallyChanged(prev: Claim, next: Claim, prevContext = '', nextContext = ''): boolean {
  if ((prev.text ?? null) !== (next.text ?? null)) return true;
  if (prev.text === null && prev.unknownReason.trim() !== next.unknownReason.trim()) return true;
  if (!sameRecord(prev.sourceIds, next.sourceIds)) return true;
  if (prev.origin !== next.origin) return true;
  if (prev.contributor.trim() !== next.contributor.trim()) return true;
  if (prev.modelVersion.trim() !== next.modelVersion.trim()) return true;
  if (prev.confidence !== next.confidence) return true;
  if ((prev.confidenceRationale ?? '').trim() !== (next.confidenceRationale ?? '').trim()) return true;
  if (prevContext !== nextContext) return true;
  return false;
}

export function claimContextForEntry(entry: VaultNode | GlossaryEntry, path: string): string {
  if (!('steps' in entry)) return '';
  const resourceMatch = /^(inputs|outputs)\[(\d+)\]\.specification$/.exec(path);
  if (resourceMatch) {
    const kind = resourceMatch[1] as 'inputs' | 'outputs';
    const item = entry[kind][Number(resourceMatch[2])];
    return `${item.glossaryId}:${item.quantity.trim()}:${item.unit.trim()}`;
  }
  const failureMatch = /^steps\[(\d+)\]\.failures\[(\d+)\]\./.exec(path);
  if (failureMatch) {
    const step = entry.steps[Number(failureMatch[1])];
    const failure = step?.failures[Number(failureMatch[2])];
    return failure ? failure.severity : '';
  }
  return '';
}

/** Use one ordered list of paths for validation, lineage, audit and acceptance. */
export function claimsOf(entry: VaultNode | GlossaryEntry): [string, Claim][] {
  if (!('steps' in entry)) {
    const claims: [string, Claim][] = [['definition', entry.definition]];
    entry.substitutions.forEach((claim, index) => claims.push([`substitutions[${index}]`, claim]));
    return claims;
  }
  const node = entry;
  const claims: [string, Claim][] = [
    ['summary', node.summary],
    ['outputSpecification', node.outputSpecification],
  ];
  for (const kind of ['inputs', 'outputs'] as const)
    node[kind].forEach((resource, index) => claims.push([`${kind}[${index}].specification`, resource.specification]));
  for (const kind of ['safety', 'successCriteria'] as const)
    node[kind].forEach((claim, index) => claims.push([`${kind}[${index}]`, claim]));
  node.steps.forEach((step, index) => {
    const at = `steps[${index}]`;
    claims.push([`${at}.instructions`, step.instructions]);
    for (const [sense, claim] of Object.entries(step.cues)) claims.push([`${at}.cues.${sense}`, claim]);
    step.failures.forEach((failure, index) => {
      for (const key of ['description', 'cause', 'resolution'] as const)
        claims.push([`${at}.failures[${index}].${key}`, failure[key]]);
    });
  });
  return claims;
}

/** Stable nested IDs survive reordering; list-only fields use their documented slot. */
export function lineageClaims(entry: VaultNode | GlossaryEntry): { key: string; path: string; claim: Claim }[] {
  return claimsOf(entry).map(([path, claim]) => {
    if (!('steps' in entry)) return { key: path, path, claim };
    let key = path;
    const stepMatch = /^steps\[(\d+)\]/.exec(path);
    if (stepMatch) {
      const step = entry.steps[Number(stepMatch[1])];
      key = path.replace(stepMatch[0], `steps:${encodeURIComponent(step.id)}`);
      const failureMatch = /\.failures\[(\d+)\]/.exec(path);
      // Failure IDs are unique across the revision, including when moved between steps.
      if (failureMatch)
        key = path.replace(
          stepMatch[0] + failureMatch[0],
          `failures:${encodeURIComponent(step.failures[Number(failureMatch[1])].id)}`,
        );
    }
    const resourceMatch = /^(inputs|outputs)\[(\d+)\]/.exec(path);
    if (resourceMatch) {
      const kind = resourceMatch[1] as 'inputs' | 'outputs';
      key = path.replace(
        resourceMatch[0],
        `${kind}:${encodeURIComponent(entry[kind][Number(resourceMatch[2])].glossaryId)}`,
      );
    }
    return { key, path, claim };
  });
}
