import type { Diagnostic, EvidenceTier, ReviewRecord, Vault, VaultNode } from '../model.ts';
import { sameRecord } from './equality.ts';
import { findStaleAcceptedClaims } from './lineage.ts';
import { indexContent, contentDiagnostics } from './validation/content.ts';
import { reviewComplete } from './validation/reviews.ts';
import { inspectVault, validateNode } from './validation/validate.ts';

export function getTierFromDiagnostics(
  node: VaultNode,
  vault: Vault,
  nodeDiagnostics: Diagnostic[],
  staleSet?: ReadonlySet<string>,
): EvidenceTier {
  const invalid = nodeDiagnostics.some((diagnostic) => diagnostic.severity === 'error');
  return tierFromValidation(node, vault, invalid, staleSet);
}

export function getTier(node: VaultNode, vault: Vault): EvidenceTier {
  // Structural consistency is an automatic check; the two higher tiers require recorded human evidence.
  // Explicit unknowns satisfy the documented-field rule; unsupported assertions do not.
  return tierFromValidation(
    node,
    vault,
    validateNode(node, vault).some((diagnostic) => diagnostic.severity === 'error'),
  );
}

function evidenceIndex(vault: Vault) {
  const nodes = new Map<string, VaultNode>();
  for (const node of vault.nodes) if (!nodes.has(node.revisionId)) nodes.set(node.revisionId, node);
  const reviews = new Map<string, ReviewRecord[]>();
  for (const review of vault.reviews) {
    if (!reviewComplete(review)) continue;
    const existing = reviews.get(review.revisionId);
    if (existing) existing.push(review);
    else reviews.set(review.revisionId, [review]);
  }
  return { nodes, reviews, content: indexContent(vault) };
}

/** Share validation results, stale claim paths and source lookups across an entire snapshot. */
export function assessRecordedEvidence(vault: Vault) {
  const { diagnostics, staleSet } = inspectVault(vault);
  const invalidIndices = new Set<number>();
  let globalError = false;
  let globalWarningCount = 0;
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity === 'warning') {
      globalWarningCount++;
      continue;
    }
    const match = /^nodes\[(\d+)\]\./.exec(diagnostic.path);
    if (match) invalidIndices.add(Number(match[1]));
    else globalError = true;
  }
  // Global errors can include malformed reviews. No evidence may be used in that case.
  const index = globalError ? undefined : evidenceIndex(vault);
  const tiers = new Map<string, EvidenceTier>();
  vault.nodes.forEach((node, i) => {
    const invalid = globalError || invalidIndices.has(i);
    tiers.set(node.revisionId, tierFromValidation(node, vault, invalid, staleSet, index));
  });
  return { tiers, staleSet, globalWarningCount, diagnostics };
}

/** Validate a saved snapshot once for all collection badges and summary counts. */
export function getRecordedTiers(vault: Vault): Map<string, EvidenceTier> {
  return assessRecordedEvidence(vault).tiers;
}

function tierFromValidation(
  node: VaultNode,
  vault: Vault,
  invalid: boolean,
  staleSet?: ReadonlySet<string>,
  index?: ReturnType<typeof evidenceIndex>,
): EvidenceTier {
  if (invalid) return 'Draft';
  const resolvedStale = staleSet ?? findStaleAcceptedClaims(vault);
  if (contentDiagnostics(node, index?.content ?? indexContent(vault), false, resolvedStale).length) return 'Draft';
  // A caller editing an in-memory object must not inherit attestations merely by retaining its revision ID.
  const recorded = index
    ? index.nodes.get(node.revisionId)
    : vault.nodes.find((record) => record.revisionId === node.revisionId);
  if (!recorded || (recorded !== node && !sameRecord(recorded, node))) return 'Internally consistent';
  const reviews = index
    ? (index.reviews.get(node.revisionId) ?? [])
    : vault.reviews.filter((review) => review.revisionId === node.revisionId && reviewComplete(review));
  if (
    reviews.some((review) => review.kind === 'expert' && review.outcome === 'changes-requested') ||
    reviews.some((review) => review.kind === 'replication' && review.outcome === 'unsuccessful')
  )
    return 'Internally consistent';
  if (!reviews.some((review) => review.kind === 'expert' && review.outcome === 'approved'))
    return 'Internally consistent';
  return reviews.some((review) => review.kind === 'replication' && review.outcome === 'successful')
    ? 'Physically replicated'
    : 'Expert reviewed';
}
