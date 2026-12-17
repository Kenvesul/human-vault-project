import { useMemo } from 'react';
import { getPendingReviewItems, latestNodes, latestGlossary } from '../domain';
import { assessRecordedEvidence } from '../domain/evidence';
import type { EvidenceTier, Vault } from '../model';
import { indexSourceChecks } from '../sourceStatus';

export function useWorkspaceSummary(vault: Vault | null) {
  const sourceChecks = useMemo(() => indexSourceChecks(vault?.sourceChecks), [vault?.sourceChecks]);
  const { tiers, pendingReviewCount, pendingNodeIds } = useMemo(() => {
    const pendingNodeIds = new Set<string>();
    if (!vault) return { tiers: new Map<string, EvidenceTier>(), pendingReviewCount: 0, pendingNodeIds };
    const { tiers, staleSet } = assessRecordedEvidence(vault);
    const queue = getPendingReviewItems(vault, staleSet);
    for (const item of queue.aiClaims) {
      if (item.entityType === 'node') pendingNodeIds.add(item.entityId);
    }
    const pendingReviewCount = queue.aiClaims.length + queue.proposedGlossary.length + queue.proposedTaxonomy.length;
    return { tiers, pendingReviewCount, pendingNodeIds };
  }, [vault]);

  const allNodes = useMemo(() => vault ? latestNodes(vault, true) : [], [vault]);
  const nodes = useMemo(() => allNodes.filter(node => !node.archived), [allNodes]);
  const termCount = useMemo(() => vault ? latestGlossary(vault).length : 0, [vault]);
  const consistent = vault ? nodes.filter(n => tiers.get(n.revisionId) !== 'Draft').length : 0;
  return { sourceChecks, tiers, pendingReviewCount, pendingNodeIds, allNodes, nodes, termCount, consistent };
}
