import type { Claim, EvidenceTier, GlossaryEntry, TaxonomyProposal, Vault } from '../model.ts';
import { latestNodes, latestGlossary, latestTaxonomyProposals } from './revisions.ts';
import { claimsOf } from './claims.ts';
import { findStaleAcceptedClaims } from './lineage.ts';
import { assessRecordedEvidence } from './evidence.ts';

export interface PendingAiClaim {
  entityType: 'node' | 'glossary';
  entityId: string;
  revisionId: string;
  entityTitle: string;
  claimPath: string;
  claim: Claim;
  staleAcceptance?: boolean;
}

export interface PendingReviewQueue {
  aiClaims: PendingAiClaim[];
  proposedGlossary: GlossaryEntry[];
  proposedTaxonomy: TaxonomyProposal[];
}

export function getPendingReviewItems(vault: Vault, precomputedStale?: ReadonlySet<string>): PendingReviewQueue {
  const staleSet = precomputedStale ?? findStaleAcceptedClaims(vault);
  const aiClaims: PendingAiClaim[] = [];
  const glossary = latestGlossary(vault);
  for (const entry of [...latestNodes(vault), ...glossary]) {
    const isNode = 'steps' in entry;
    for (const [path, claim] of claimsOf(entry)) {
      const stale = staleSet.has(`${entry.revisionId}:${path}`);
      if (claim.origin !== 'ai-inferred' || !claim.text?.trim() || (claim.acceptedBy.trim() && !stale)) continue;
      aiClaims.push({
        entityType: isNode ? 'node' : 'glossary',
        entityId: entry.id,
        revisionId: entry.revisionId,
        entityTitle: (isNode ? entry.title : entry.name) || entry.id,
        claimPath: path,
        claim,
        staleAcceptance: stale,
      });
    }
  }
  const proposedGlossary = glossary.filter((entry) => entry.state === 'proposed');
  const proposedTaxonomy = latestTaxonomyProposals(vault).filter((entry) => entry.state === 'proposed');
  return { aiClaims, proposedGlossary, proposedTaxonomy };
}

export interface AuditSummary {
  totalActiveNodes: number;
  tierCounts: Record<EvidenceTier, number>;
  totalClaims: number;
  sourcedClaims: number;
  explicitUnknowns: number;
  unacceptedAiClaims: number;
  acceptedAiClaims: number;
  unacceptedGlossaryAiClaims: number;
  acceptedGlossaryAiClaims: number;
  legacyClaims: number;
  humanClaims: number;
  proposedGlossaryCount: number;
  pendingTaxonomyCount: number;
  globalWarningCount: number;
  sourceRightsCounts: Record<Vault['sources'][number]['rights'], number>;
}

export function getAuditSummary(vault: Vault, assessment = assessRecordedEvidence(vault)): AuditSummary {
  const active = latestNodes(vault);
  const { tiers, staleSet, globalWarningCount } = assessment;
  const tierCounts: Record<EvidenceTier, number> = {
    Draft: 0,
    'Internally consistent': 0,
    'Expert reviewed': 0,
    'Physically replicated': 0,
  };
  let totalClaims = 0,
    sourcedClaims = 0,
    explicitUnknowns = 0,
    unacceptedAiClaims = 0,
    acceptedAiClaims = 0,
    legacyClaims = 0,
    humanClaims = 0;
  for (const node of active) {
    const tier = tiers.get(node.revisionId)!;
    tierCounts[tier]++;
    for (const [path, claim] of claimsOf(node)) {
      totalClaims++;
      if (claim.text === null) {
        explicitUnknowns++;
        continue;
      }
      if (claim.sourceIds.length > 0) sourcedClaims++;
      if (claim.origin === 'human') humanClaims++;
      else if (claim.origin === 'legacy') legacyClaims++;
      else if (claim.origin === 'ai-inferred') {
        if (claim.acceptedBy.trim() && !staleSet.has(`${node.revisionId}:${path}`)) acceptedAiClaims++;
        else unacceptedAiClaims++;
      }
    }
  }
  let unacceptedGlossaryAiClaims = 0,
    acceptedGlossaryAiClaims = 0;
  const glossary = latestGlossary(vault);
  for (const term of glossary) {
    for (const [path, claim] of claimsOf(term)) {
      if (claim.origin === 'ai-inferred' && claim.text?.trim()) {
        if (claim.acceptedBy.trim() && !staleSet.has(`${term.revisionId}:${path}`)) acceptedGlossaryAiClaims++;
        else unacceptedGlossaryAiClaims++;
      }
    }
  }
  const sourceRightsCounts: Record<Vault['sources'][number]['rights'], number> = {
    'reuse-permitted': 0,
    'reference-only': 0,
    unknown: 0,
  };
  for (const source of vault.sources) sourceRightsCounts[source.rights]++;
  return {
    totalActiveNodes: active.length,
    tierCounts,
    totalClaims,
    sourcedClaims,
    explicitUnknowns,
    unacceptedAiClaims,
    acceptedAiClaims,
    unacceptedGlossaryAiClaims,
    acceptedGlossaryAiClaims,
    legacyClaims,
    humanClaims,
    proposedGlossaryCount: glossary.filter((e) => e.state === 'proposed').length,
    pendingTaxonomyCount: latestTaxonomyProposals(vault).filter((p) => p.state === 'proposed').length,
    globalWarningCount,
    sourceRightsCounts,
  };
}
