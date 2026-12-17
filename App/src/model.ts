/** Versioned local data contract. Content revisions are append-only. */
export const SCHEMA_VERSION = 2 as const;
/** Workspace identifier stamped on every release of the bundled reference collection (full and demo). */
export const REFERENCE_WORKSPACE_ID = '54a4dab6-4e1b-4dd4-a8ab-ccdfbc18e295';
export const MAJORS = { P: 'Primitive technology', A: 'Agriculture', F: 'Fire & thermal engineering', M: 'Mechanics & metallurgy', C: 'Chemistry', E: 'Electronics', S: 'Computing' } as const;
export const EPOCHS = ['Paleolithic', 'Neolithic', 'Bronze Age', 'Iron Age', 'Industrial', 'Information'] as const;
export const TAGS = ['Materials', 'Tools', 'Survival', 'Agriculture', 'Energy', 'Metallurgy', 'Infrastructure', 'Computing', 'Chemical'] as const;
export const SENSES = ['visual', 'auditory', 'tactile', 'olfactory', 'kinesthetic'] as const;
export type EvidenceTier = 'Draft' | 'Internally consistent' | 'Expert reviewed' | 'Physically replicated';
export interface Claim {
  text: string | null;
  unknownReason: string;
  sourceIds: string[];
  origin: 'human' | 'ai-inferred' | 'legacy';
  confidence: 'unknown' | 'low' | 'medium' | 'high';
  confidenceRationale?: string;
  contributor: string;
  modelVersion: string;
  acceptedBy: string;
  /** Distinguishes an explicit new decision from a copied reviewer name in an older backup. */
  acceptanceId?: string;
}
export interface SourceRecord {
  id: string;
  title: string;
  url: string;
  kind: 'paper' | 'book' | 'video' | 'field-report' | 'expert-testimony' | 'standard' | 'other';
  authors: string;
  locator: string;
  license: string;
  rights: 'unknown' | 'reference-only' | 'reuse-permitted';
  accessedAt: string;
  notes: string;
  /** Named human who opened the source and confirmed it exists and matches this record. Separate from accessedAt. */
  verifiedBy?: string;
  /** Date of that human check (ISO date or timestamp). */
  verifiedAt?: string;
  /**
   * IDs of national sources (for example a US agency manual) that this international standard covers
   * the same ground as. It points readers to the international text first; it does not say the standard
   * supports any claim. Claims cite it only after a person has checked it.
   */
  counterpartOf?: string[];
}
/** A local, append-only check of one citation. Never changes claim acceptance or evidence tiers. */
export interface SourceCheck {
  id: string;
  sourceId: string;
  checkedBy: string;
  checkedOn: string;
  outcome: 'matched' | 'mismatch';
  notes: string;
}
export interface MediaRef {
  type: 'youtube' | 'self-hosted' | 'archive-org' | 'partner' | 'search-query';
  ref: string;
  timestampSeconds: number;
}
export interface FailureMode { id: string; description: Claim; cause: Claim; resolution: Claim; severity: 'Low' | 'Medium' | 'High' }
export interface ProcedureStep { id: string; title: string; instructions: Claim; cues: Partial<Record<typeof SENSES[number], Claim>>; failures: FailureMode[]; media: MediaRef[] }
export interface ResourceAmount { glossaryId: string; quantity: string; unit: string; specification: Claim }
export interface Dependency { nodeId: string; type: 'prerequisite' | 'improves'; version: number | null }
export interface VaultNode {
  id: string;
  revisionId: string;
  version: number;
  title: string;
  epoch: typeof EPOCHS[number];
  tags: string[];
  summary: Claim;
  inputs: ResourceAmount[];
  outputs: ResourceAmount[];
  tools: string[];
  steps: ProcedureStep[];
  safety: Claim[];
  successCriteria: Claim[];
  outputSpecification: Claim;
  dependencies: Dependency[];
  media: MediaRef[];
  author: string;
  archived: boolean;
  createdAt: string;
  changeNote: string;
}
export interface GlossaryEntry {
  id: string;
  revisionId: string;
  version: number;
  name: string;
  category: 'Material' | 'Tool' | 'Process' | 'Concept';
  definition: Claim;
  aliases: string[];
  regionalVariants: string[];
  substitutions: Claim[];
  state: 'proposed' | 'accepted' | 'rejected';
  reviewedBy: string;
  archived: boolean;
  createdAt: string;
  changeNote: string;
}
export interface ReviewRecord {
  id: string;
  revisionId: string;
  kind: 'expert' | 'replication';
  reviewer: string;
  qualification: string;
  createdAt: string;
  observedAt?: string;
  outcome: 'approved' | 'changes-requested' | 'successful' | 'unsuccessful';
  notes: string;
  evidenceUrl: string;
  independent: boolean;
  conditions: string;
  measurements: string;
  uncertainty?: string;
  deviations: string;
  orcid?: string;
}
export interface TaxonomyProposal {
  id: string;
  revisionId: string;
  version: number;
  kind: 'tag' | 'epoch' | 'sub-block';
  value: string;
  branch?: keyof typeof MAJORS;
  rationale: string;
  proposer: string;
  state: 'proposed' | 'accepted' | 'rejected';
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
}
export interface LegacyAlias {
  legacyId: string;
  canonicalId: string;
  kind: 'node' | 'glossary';
  migratedAt: string;
}
export interface Vault {
  schemaVersion: typeof SCHEMA_VERSION;
  workspaceId: string;
  revision: number;
  updatedAt: string;
  nodes: VaultNode[];
  glossary: GlossaryEntry[];
  sources: SourceRecord[];
  sourceChecks?: SourceCheck[];
  reviews: ReviewRecord[];
  positions: Record<string, { x: number; y: number }>;
  taxonomyProposals?: TaxonomyProposal[];
  legacyAliases?: LegacyAlias[];
}
export interface Diagnostic { severity: 'error' | 'warning'; path: string; message: string }
