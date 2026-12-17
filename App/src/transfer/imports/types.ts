import type { Diagnostic, Vault } from '../../model.ts';

export type ImportConflictKind =
  | 'node-revision'
  | 'node-branch'
  | 'glossary-revision'
  | 'glossary-branch'
  | 'source'
  | 'review'
  | 'taxonomy-proposal-revision'
  | 'taxonomy-proposal-branch'
  | 'legacy-alias'
  | 'dependent-reference'
  | 'citation-context';

export type ImportConflictEntityType = 'node' | 'glossary' | 'source' | 'review' | 'taxonomy-proposal' | 'legacy-alias';
export type ConflictResolutionAction =
  | 'keep-existing'
  | 'accept-as-new-version'
  | 'import-as-copy'
  | 'skip-record'
  | 'rebind-to-existing'
  | 'accept-incoming';

export interface ConflictFieldDiff {
  field: string;
  existingValue: string;
  incomingValue: string;
  note?: string;
}

export interface ConflictRecordMeta {
  author?: string;
  createdAt?: string;
  changeNote?: string;
  version?: number;
  state?: string;
}

export interface ImportConflict {
  key: string;
  kind: ImportConflictKind;
  entityType: ImportConflictEntityType;
  entityId: string;
  title: string;
  displayName: string;
  targetNodeId?: string;
  existingRevisionId?: string;
  incomingRevisionId?: string;
  version?: number;
  proposedNextVersion?: number;
  reason: string;
  existingMeta: ConflictRecordMeta;
  incomingMeta: ConflictRecordMeta;
  diffs: ConflictFieldDiff[];
  allowedResolutions: ConflictResolutionAction[];
  /** The choice "accept all" should make when the generic one would be wrong, e.g. keeping a source that differs only in record-keeping fields. */
  recommendedResolution?: ConflictResolutionAction;
}

export type ConflictResolutionMap = Record<string, ConflictResolutionAction>;

export interface AppliedConflictResolution {
  conflict: ImportConflict;
  action: ConflictResolutionAction;
  resultingLabel: string;
}

export interface SkippedReviewReport {
  reviewId: string;
  reviewer: string;
  kind: string;
  outcome: string;
  targetNodeId?: string;
  targetRevisionId: string;
  reason: string;
}

export interface AdditionCounts {
  nodes: number;
  glossary: number;
  sources: number;
  sourceChecks: number;
  reviews: number;
  taxonomyProposals: number;
  legacyAliases: number;
  positions: number;
}

export interface ImportPreview {
  vault: Vault;
  diagnostics: Diagnostic[];
  migrated: boolean;
  summary: string;
  noChanges?: boolean;
  additionCounts?: AdditionCounts;
  appliedResolutions?: AppliedConflictResolution[];
  skippedReviews?: SkippedReviewReport[];
  contextWarnings?: string[];
  knownPackDivergence?: { title: string; description: string };
}

export interface ImportSession {
  readonly sessionId: string;
  readonly sha256: string;
  readonly incoming: Vault;
  readonly migrated: boolean;
  readonly byteLength: number;
}

export class ImportConflictError extends Error {
  readonly conflicts: ImportConflict[];
  readonly incoming: Vault;
  readonly migrated: boolean;
  readonly knownPackDivergence?: { title: string; description: string };

  constructor(
    message: string,
    conflicts: ImportConflict[],
    incoming: Vault,
    migrated: boolean,
    knownPackDivergence?: { title: string; description: string },
  ) {
    super(message);
    this.name = 'ImportConflictError';
    this.conflicts = conflicts;
    this.incoming = incoming;
    this.migrated = migrated;
    this.knownPackDivergence = knownPackDivergence;
  }
}
