import type { ReviewRecord, Vault } from '../model.ts';
import { claimPathLabel } from '../claimLabels.ts';
import { awaitsAcceptance, claimStatement, lineageClaims } from './claims.ts';
import { findStaleAcceptedClaims, getClaimAcceptanceHistory } from './lineage.ts';

/** Only decisions first recorded on a revision belong in its timeline. Carried names are not new decisions. */
export function getRevisionReviews(vault: Vault, id: string, stale: ReadonlySet<string> = findStaleAcceptedClaims(vault)) {
  const decisions = getClaimAcceptanceHistory(vault, 'node', id, stale);
  const versions = new Map([...decisions].map(([key, items]) => [key, new Set(items.map(item => item.version))]));
  const reviews = new Map<string, ReviewRecord[]>();
  for (const item of vault.reviews) {
    const group = reviews.get(item.revisionId) ?? [];
    group.push(item);
    reviews.set(item.revisionId, group);
  }

  const history = vault.nodes.filter(node => node.id === id).sort((a, b) => b.version - a.version);
  return history.map(node => {
    let pending = 0, carried = 0;
    const accepted: { label: string; reviewer: string }[] = [];
    const renewals: string[] = [];
    for (const { key, path, claim } of lineageClaims(node)) {
      if (claim.origin !== 'ai-inferred' || !claimStatement(claim)) continue;
      const outdated = stale.has(`${node.revisionId}:${path}`);
      if (awaitsAcceptance(claim, outdated)) {
        pending++;
        const firstDecision = decisions.get(key)?.[0];
        if (outdated || (firstDecision && firstDecision.version < node.version)) renewals.push(claimPathLabel(path));
      } else if (versions.get(key)?.has(node.version)) {
        accepted.push({ label: claimPathLabel(path), reviewer: claim.acceptedBy });
      } else carried++;
    }
    const attestations = (reviews.get(node.revisionId) ?? []).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { node, accepted, carried, pending, renewals, attestations };
  });
}
