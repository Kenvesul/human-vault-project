import type { EvidenceTier, SourceRecord } from '../../model.ts';

export interface PublicationOptions {
  minTier?: EvidenceTier;
  includeArchived?: boolean;
  excludeUnacceptedAi?: boolean;
  publicationVersion?: 1 | 2;
  packageMode?: 'self-contained' | 'manifest-only';
  redactPersonalIdentifiers?: boolean;
  includePrivateNotes?: boolean;
  includeEvidenceUrls?: boolean;
  exportedAt?: string;
}

export interface PublicationNodeManifest {
  nodeId: string;
  version: number;
  revisionId: string;
  title: string;
  tier: EvidenceTier;
  citation: string;
  dependencyContext: {
    nodeId: string;
    type: 'prerequisite' | 'improves';
    pinnedVersion: number | null;
    resolvedVersion: number | null;
    resolvedRevisionId: string | null;
    included?: boolean;
  }[];
  glossaryContext: {
    glossaryId: string;
    resolvedVersion: number | null;
    resolvedRevisionId: string | null;
    state: string | null;
    included?: boolean;
  }[];
}

export interface PublicationExcludedRoot {
  nodeId: string;
  version: number;
  revisionId: string;
  title: string;
  reason: string;
}

export interface PublicationExternalContext {
  kind: 'node' | 'glossary';
  id: string;
  version: number | null;
  revisionId: string | null;
  reason: string;
}

export interface PublicationPreview {
  json: string;
  byteLength: number;
  publicationVersion: 1 | 2;
  packageMode: 'self-contained' | 'manifest-only';
  includedNodeCount: number;
  includedGlossaryCount: number;
  includedSourceCount: number;
  includedReviewCount: number;
  draftNodeCount: number;
  pendingAiClaimCount: number;
  excludedRoots: PublicationExcludedRoot[];
  externalContext: PublicationExternalContext[];
  rightsCounts: Record<SourceRecord['rights'], number>;
  disclosures: string[];
}
