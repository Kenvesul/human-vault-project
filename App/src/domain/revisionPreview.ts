import type { Vault, VaultNode } from '../model.ts';
import { reconcileNodeAiAcceptance } from './acceptance.ts';
import { findStaleAcceptedClaims } from './lineage.ts';
import { getRevisionImpact } from './revisionImpact.ts';
import { getRevisionReviews } from './revisionReviews.ts';

/** Apply the editor's save rules to a copy. Review lineage is local to the node's own history. */
export function previewNodeRevision(vault: Vault, saved: VaultNode, draft: VaultNode) {
  const candidate = reconcileNodeAiAcceptance(saved, draft);
  const nodes = vault.nodes.filter(node => node.id === saved.id);
  nodes.push(candidate);
  const history = { ...vault, nodes, glossary: [] };
  const stale = findStaleAcceptedClaims(history);
  const review = getRevisionReviews(history, saved.id, stale).find(item => item.node === candidate)!;
  const { following, pinned } = getRevisionImpact(vault, saved.id);
  return { candidate, stale, review, following, pinned };
}
