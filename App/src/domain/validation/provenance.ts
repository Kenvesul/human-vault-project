import type { Claim, Diagnostic } from '../../model.ts';

/**
 * How strictly the AI provenance rules apply.
 *
 * - `workspace`: browser workspaces and backups. Revisions are immutable, so data
 *   written before these rules existed must stay loadable; breaches are warnings.
 * - `reference`: the bundled reference collection and anything generated for
 *   release. Breaches are errors, so they cannot be shipped again.
 */
export type ProvenancePolicy = 'workspace' | 'reference';

/** Contributor labels that name an AI pipeline rather than a person. */
const AI_CONTRIBUTOR = /\b(AI|LLM|GPT)\b|\bmachine[- ]generated\b|\blanguage model\b/;

export function namesAiPipeline(contributor: string): boolean {
  return AI_CONTRIBUTOR.test(contributor);
}

/** FOUNDATION §4: AI may draft; it cannot rate itself above low; only named human acceptance makes a claim count. */
export function provenanceDiagnostics(
  claim: Claim,
  path: string,
  policy: ProvenancePolicy,
  staleAccepted = false,
): Diagnostic[] {
  const severity: Diagnostic['severity'] = policy === 'reference' ? 'error' : 'warning';
  const diagnostics: Diagnostic[] = [];
  if (claim.origin === 'human' && namesAiPipeline(claim.contributor))
    diagnostics.push({
      severity,
      path: `${path}.origin`,
      message: `Contributor "${claim.contributor}" is an AI pipeline. Record its claims as AI-inferred with the exact model version, not as human.`,
    });
  const accepted = Boolean(claim.acceptedBy.trim()) && !staleAccepted;
  if (claim.origin === 'ai-inferred' && !accepted && (claim.confidence === 'medium' || claim.confidence === 'high'))
    diagnostics.push({
      severity,
      path: `${path}.confidence`,
      message: `Unaccepted AI-inferred claims are capped at low confidence (stored: ${claim.confidence}). A named human must accept the claim before a higher level is recorded.`,
    });
  return diagnostics;
}
