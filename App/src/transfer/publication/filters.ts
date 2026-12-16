import type { Claim, GlossaryEntry, ReviewRecord, SourceRecord, VaultNode } from '../../model.ts';
import type { PublicationOptions } from './types.ts';

function claimIsPendingAi(claim: Claim | undefined, stale = false): boolean {
  return Boolean(claim && claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || stale));
}

export function hasUnacceptedAiClaim(node: VaultNode, staleSet: ReadonlySet<string>): boolean {
  const claims: [string, Claim][] = [
    ['summary', node.summary],
    ['outputSpecification', node.outputSpecification],
    ...node.inputs.map((r, i) => [`inputs[${i}].specification`, r.specification] as [string, Claim]),
    ...node.outputs.map((r, i) => [`outputs[${i}].specification`, r.specification] as [string, Claim]),
    ...node.safety.map((c, i) => [`safety[${i}]`, c] as [string, Claim]),
    ...node.successCriteria.map((c, i) => [`successCriteria[${i}]`, c] as [string, Claim]),
    ...node.steps.flatMap((s, si) => [
      [`steps[${si}].instructions`, s.instructions] as [string, Claim],
      ...Object.entries(s.cues).map(([k, v]) => [`steps[${si}].cues.${k}`, v!] as [string, Claim]),
      ...s.failures.flatMap((f, fi) => [
        [`steps[${si}].failures[${fi}].description`, f.description] as [string, Claim],
        [`steps[${si}].failures[${fi}].cause`, f.cause] as [string, Claim],
        [`steps[${si}].failures[${fi}].resolution`, f.resolution] as [string, Claim],
      ]),
    ]),
  ];
  return claims.some(([path, c]) => claimIsPendingAi(c, staleSet.has(`${node.revisionId}:${path}`)));
}

export function glossaryHasUnacceptedAiClaim(term: GlossaryEntry, staleSet: ReadonlySet<string>): boolean {
  if (claimIsPendingAi(term.definition, staleSet.has(`${term.revisionId}:definition`))) return true;
  return term.substitutions.some((sub, i) => claimIsPendingAi(sub, staleSet.has(`${term.revisionId}:substitutions[${i}]`)));
}

function redactClaimFields(claim: Claim, redactPersonal: boolean): Claim {
  if (!redactPersonal) return claim;
  return {
    ...claim,
    contributor: claim.contributor.trim() ? '[Redacted contributor]' : '',
    acceptedBy: claim.acceptedBy.trim() ? '[Redacted human reviewer]' : '',
  };
}

export function sanitizeNodeForPublication(node: VaultNode, options: PublicationOptions): VaultNode {
  const copy = structuredClone(node);
  if (!options.includePrivateNotes) copy.changeNote = '';
  const redact = Boolean(options.redactPersonalIdentifiers);
  if (redact && copy.author.trim()) copy.author = '[Redacted author]';
  copy.summary = redactClaimFields(copy.summary, redact);
  copy.outputSpecification = redactClaimFields(copy.outputSpecification, redact);
  copy.inputs = copy.inputs.map(r => ({ ...r, specification: redactClaimFields(r.specification, redact) }));
  copy.outputs = copy.outputs.map(r => ({ ...r, specification: redactClaimFields(r.specification, redact) }));
  copy.safety = copy.safety.map(c => redactClaimFields(c, redact));
  copy.successCriteria = copy.successCriteria.map(c => redactClaimFields(c, redact));
  copy.steps = copy.steps.map(s => ({
    ...s,
    instructions: redactClaimFields(s.instructions, redact),
    cues: Object.fromEntries(Object.entries(s.cues).map(([k, v]) => [k, v ? redactClaimFields(v, redact) : v])),
    failures: s.failures.map(f => ({
      ...f,
      description: redactClaimFields(f.description, redact),
      cause: redactClaimFields(f.cause, redact),
      resolution: redactClaimFields(f.resolution, redact),
    })),
  }));
  return copy;
}

export function sanitizeGlossaryForPublication(term: GlossaryEntry, options: PublicationOptions): GlossaryEntry {
  const copy = structuredClone(term);
  if (!options.includePrivateNotes) copy.changeNote = '';
  const redact = Boolean(options.redactPersonalIdentifiers);
  if (redact && copy.reviewedBy.trim()) copy.reviewedBy = '[Redacted maintainer]';
  copy.definition = redactClaimFields(copy.definition, redact);
  copy.substitutions = copy.substitutions.map(c => redactClaimFields(c, redact));
  return copy;
}

export function sanitizeSourceForPublication(source: SourceRecord, options: PublicationOptions): SourceRecord {
  const copy = structuredClone(source);
  if (!options.includePrivateNotes) copy.notes = '';
  if (options.redactPersonalIdentifiers && copy.verifiedBy?.trim()) copy.verifiedBy = '[Redacted verifier]';
  return copy;
}

export function sanitizeReviewForPublication(review: ReviewRecord, options: PublicationOptions): ReviewRecord {
  const copy = structuredClone(review);
  if (!options.includeEvidenceUrls) copy.evidenceUrl = '';
  if (options.redactPersonalIdentifiers) {
    if (copy.reviewer.trim()) copy.reviewer = '[Redacted reviewer]';
    delete copy.orcid;
  }
  return copy;
}
