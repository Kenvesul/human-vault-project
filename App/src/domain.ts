/** Public domain API for application code, transfer modules and local tools. */
export {
  nextNodeId,
  latestNodes,
  latestGlossary,
  latestTaxonomyProposals,
  resolveNodeRevision,
  createNode,
  reviseNode,
  getRevisionDiff,
  formatCitation,
} from './domain/revisions.ts';
export type { RevisionDiffEntry } from './domain/revisions.ts';
export { getRevisionChanges, type RevisionChange } from './domain/revisionChanges.ts';
export { dependencyChanges, getRevisionImpact } from './domain/revisionImpact.ts';
export { getRevisionReviews } from './domain/revisionReviews.ts';
export { emptyClaim, appendModelVersion, awaitsAcceptance, claimMateriallyChanged, claimStatement, UNDOCUMENTED } from './domain/claims.ts';
export {
  reconcileClaimAcceptance,
  reconcileNodeAiAcceptance,
  reconcileGlossaryAiAcceptance,
  acceptAiClaimsInNode,
  acceptAiClaimsInGlossary,
} from './domain/acceptance.ts';
export type { AcceptedConfidence } from './domain/acceptance.ts';
export { findStaleAcceptedClaims, getClaimAcceptanceHistory } from './domain/lineage.ts';
export type { ClaimDecisionHistoryItem } from './domain/lineage.ts';
export { validateVault, validateNode } from './domain/validation/validate.ts';
export type { ValidationOptions } from './domain/validation/validate.ts';
export { provenanceDiagnostics, namesAiPipeline } from './domain/validation/provenance.ts';
export type { ProvenancePolicy } from './domain/validation/provenance.ts';
export { getTierFromDiagnostics, getTier, getRecordedTiers } from './domain/evidence.ts';
export { getPrerequisiteChain, getDependents, getChainBillOfMaterials } from './domain/dependencies.ts';
export type { PrerequisiteChainItem, DependentRelation, BillOfMaterialsItem } from './domain/dependencies.ts';
export { getPendingReviewItems, getAuditSummary } from './domain/audit.ts';
export type { PendingAiClaim, PendingReviewQueue, AuditSummary } from './domain/audit.ts';
export { detectNearDuplicates } from './domain/duplicates.ts';
export type { DuplicateCandidate } from './domain/duplicates.ts';
export { migrateLegacy } from './domain/legacy.ts';
export { safeHttpUrl } from './domain/validation/fields.ts';
