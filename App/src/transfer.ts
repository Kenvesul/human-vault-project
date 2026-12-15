import type {
  Claim,
  Dependency,
  Diagnostic,
  EvidenceTier,
  GlossaryEntry,
  LegacyAlias,
  MediaRef,
  ProcedureStep,
  ResourceAmount,
  ReviewRecord,
  SourceRecord,
  TaxonomyProposal,
  Vault,
  VaultNode,
} from './model.ts';
import { EPOCHS, MAJORS, SCHEMA_VERSION, SENSES, TAGS } from './model.ts';
import {
  findStaleAcceptedClaims,
  formatCitation,
  getRecordedTiers,
  latestGlossary,
  latestNodes,
  migrateLegacy,
  reconcileGlossaryAiAcceptance,
  reconcileNodeAiAcceptance,
  resolveNodeRevision,
  validateVault,
} from './domain.ts';
import { sameRecord, VaultValidationError, vaultsSemanticallyEqual } from './repository.ts';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
export const MAX_LARGE_ARCHIVE_BYTES = 128 * 1024 * 1024;
export const DEFAULT_MULTIPART_CHUNK_BYTES = 5 * 1024 * 1024;

export function measureUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

// Synchronous pure-JS SHA-256 works in both Node tests and non-secure or offline browser contexts.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const len = bytes.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  return Array.from(h, v => v.toString(16).padStart(8, '0')).join('');
}

function detSessionUuid(sessionId: string, key: string): string {
  const hex = sha256Hex(`${sessionId}:${key}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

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

export interface MultipartBackupPartMeta {
  partIndex: number;
  filename: string;
  payloadBytes: number;
  partBytes: number;
  payloadSha256: string;
}

export interface MultipartBackupManifest {
  format: 'human-vault-backup-manifest';
  backupVersion: 2;
  archiveId: string;
  exportedAt: string;
  totalParts: number;
  totalPayloadBytes: number;
  archiveSha256: string;
  parts: MultipartBackupPartMeta[];
}

export interface MultipartBackupBundle {
  manifestJson: string;
  manifest: MultipartBackupManifest;
  parts: {
    partIndex: number;
    filename: string;
    json: string;
    byteLength: number;
    payloadSha256: string;
  }[];
}

const TIER_RANK: Record<EvidenceTier, number> = {
  Draft: 0,
  'Internally consistent': 1,
  'Expert reviewed': 2,
  'Physically replicated': 3,
};

function claimIsPendingAi(claim: Claim | undefined, stale = false): boolean {
  return Boolean(claim && claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || stale));
}

function hasUnacceptedAiClaim(node: VaultNode, staleSet: ReadonlySet<string>): boolean {
  const claims: [string, Claim][] = [
    ['summary', node.summary],
    ['outputSpecification', node.outputSpecification],
    ...node.inputs.map((r, i) => [`inputs[${i}].specification`, r.specification] as [string, Claim]),
    ...node.outputs.map((r, i) => [`outputs[${i}].specification`, r.specification] as [string, Claim]),
    ...node.safety.map((c, i) => [`safety[${i}]`, c] as [string, Claim]),
    ...node.successCriteria.map((c, i) => [`successCriteria[${i}]`, c] as [string, Claim]),
    ...node.steps.flatMap((s, si) => [
      [`steps[${si}].instructions`, s.instructions] as [string, Claim],
      ...Object.entries(s.cues).map(([k, v]) => [`steps[${si}].cues.${k}`, v!] as [string, Claim]),
      ...s.failures.flatMap((f, fi) => [
        [`steps[${si}].failures[${fi}].description`, f.description] as [string, Claim],
        [`steps[${si}].failures[${fi}].cause`, f.cause] as [string, Claim],
        [`steps[${si}].failures[${fi}].resolution`, f.resolution] as [string, Claim],
      ]),
    ]),
  ];
  return claims.some(([path, c]) => claimIsPendingAi(c, staleSet.has(`${node.revisionId}:${path}`)));
}

function glossaryHasUnacceptedAiClaim(term: GlossaryEntry, staleSet: ReadonlySet<string>): boolean {
  if (claimIsPendingAi(term.definition, staleSet.has(`${term.revisionId}:definition`))) return true;
  return term.substitutions.some((sub, i) => claimIsPendingAi(sub, staleSet.has(`${term.revisionId}:substitutions[${i}]`)));
}

export function collectSourceIds(nodes: VaultNode[], glossary: GlossaryEntry[]): Set<string> {
  const ids = new Set<string>();
  const addClaim = (claim: { sourceIds: string[] } | undefined) => { if (claim) for (const id of claim.sourceIds) ids.add(id); };
  for (const node of nodes) {
    addClaim(node.summary); addClaim(node.outputSpecification);
    for (const r of [...node.inputs, ...node.outputs]) addClaim(r.specification);
    for (const c of [...node.safety, ...node.successCriteria]) addClaim(c);
    for (const step of node.steps) {
      addClaim(step.instructions);
      for (const cue of Object.values(step.cues)) addClaim(cue);
      for (const f of step.failures) { addClaim(f.description); addClaim(f.cause); addClaim(f.resolution); }
    }
  }
  for (const term of glossary) {
    addClaim(term.definition);
    for (const sub of term.substitutions) addClaim(sub);
  }
  return ids;
}

function redactClaimFields(claim: Claim, redactPersonal: boolean): Claim {
  if (!redactPersonal) return claim;
  return {
    ...claim,
    contributor: claim.contributor.trim() ? '[Redacted contributor]' : '',
    acceptedBy: claim.acceptedBy.trim() ? '[Redacted human reviewer]' : '',
  };
}

function sanitizeNodeForPublication(node: VaultNode, options: PublicationOptions): VaultNode {
  const copy = structuredClone(node);
  if (!options.includePrivateNotes) copy.changeNote = '';
  const redact = Boolean(options.redactPersonalIdentifiers);
  if (redact && copy.author.trim()) copy.author = '[Redacted author]';
  copy.summary = redactClaimFields(copy.summary, redact);
  copy.outputSpecification = redactClaimFields(copy.outputSpecification, redact);
  copy.inputs = copy.inputs.map(r => ({ ...r, specification: redactClaimFields(r.specification, redact) }));
  copy.outputs = copy.outputs.map(r => ({ ...r, specification: redactClaimFields(r.specification, redact) }));
  copy.safety = copy.safety.map(c => redactClaimFields(c, redact));
  copy.successCriteria = copy.successCriteria.map(c => redactClaimFields(c, redact));
  copy.steps = copy.steps.map(s => ({
    ...s,
    instructions: redactClaimFields(s.instructions, redact),
    cues: Object.fromEntries(Object.entries(s.cues).map(([k, v]) => [k, v ? redactClaimFields(v, redact) : v])),
    failures: s.failures.map(f => ({
      ...f,
      description: redactClaimFields(f.description, redact),
      cause: redactClaimFields(f.cause, redact),
      resolution: redactClaimFields(f.resolution, redact),
    })),
  }));
  return copy;
}

function sanitizeGlossaryForPublication(term: GlossaryEntry, options: PublicationOptions): GlossaryEntry {
  const copy = structuredClone(term);
  if (!options.includePrivateNotes) copy.changeNote = '';
  const redact = Boolean(options.redactPersonalIdentifiers);
  if (redact && copy.reviewedBy.trim()) copy.reviewedBy = '[Redacted maintainer]';
  copy.definition = redactClaimFields(copy.definition, redact);
  copy.substitutions = copy.substitutions.map(c => redactClaimFields(c, redact));
  return copy;
}

function sanitizeSourceForPublication(source: SourceRecord, options: PublicationOptions): SourceRecord {
  const copy = structuredClone(source);
  if (!options.includePrivateNotes) copy.notes = '';
  return copy;
}

function sanitizeReviewForPublication(review: ReviewRecord, options: PublicationOptions): ReviewRecord {
  const copy = structuredClone(review);
  if (!options.includeEvidenceUrls) copy.evidenceUrl = '';
  if (options.redactPersonalIdentifiers) {
    if (copy.reviewer.trim()) copy.reviewer = '[Redacted reviewer]';
    delete copy.orcid;
  }
  return copy;
}

/** Preview and serialize a FAIR publication package with explicit filtering, exact-revision manifests, and privacy controls. */
export function previewPublicationExport(vault: Vault, options: PublicationOptions = {}): PublicationPreview {
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export a publication package from an invalid workspace');

  const publicationVersion: 1 | 2 = options.publicationVersion ?? 1;
  const packageMode: 'self-contained' | 'manifest-only' = options.packageMode ?? (publicationVersion === 2 ? 'self-contained' : 'manifest-only');
  const minRank = TIER_RANK[options.minTier ?? 'Draft'];
  const includeArchived = Boolean(options.includeArchived);
  const excludeUnacceptedAi = Boolean(options.excludeUnacceptedAi);
  const tiers = getRecordedTiers(vault);
  const staleSet = findStaleAcceptedClaims(vault);
  const glossaryMap = new Map(latestGlossary(vault, true).map(g => [g.id, g]));

  const nodeEligible = (node: VaultNode, isPinnedHistorical = false): string | null => {
    if (!includeArchived && node.archived) return 'Archived node excluded by filter';
    if (!includeArchived && !isPinnedHistorical && latestNodes(vault, true).find(l => l.id === node.id)?.archived) {
      return 'Archived node excluded by filter';
    }
    const tier = tiers.get(node.revisionId) ?? 'Draft';
    if (TIER_RANK[tier] < minRank) return `Evidence tier ${tier} is below minimum ${options.minTier ?? 'Draft'}`;
    if (excludeUnacceptedAi && hasUnacceptedAiClaim(node, staleSet)) return 'Contains unaccepted AI-inferred claims';
    return null;
  };

  const glossaryEligible = (term: GlossaryEntry | undefined, glossaryId: string): string | null => {
    if (!term) return `Missing glossary term ${glossaryId}`;
    if (term.archived || term.state === 'rejected') return `Glossary term ${glossaryId} is ${term.archived ? 'archived' : 'rejected'}`;
    if (excludeUnacceptedAi && glossaryHasUnacceptedAiClaim(term, staleSet)) return `Referenced glossary term ${glossaryId} (${term.name}) contains unaccepted AI-inferred claims`;
    return null;
  };

  const candidates = latestNodes(vault, includeArchived);
  const excludedRoots: PublicationExcludedRoot[] = [];
  const includedNodeRevs = new Map<string, VaultNode>();
  const includedGlossaryMap = new Map<string, GlossaryEntry>();
  const externalContextMap = new Map<string, PublicationExternalContext>();

  for (const root of candidates) {
    const rootReason = nodeEligible(root, false);
    if (rootReason) {
      excludedRoots.push({ nodeId: root.id, version: root.version, revisionId: root.revisionId, title: root.title || root.id, reason: rootReason });
      continue;
    }

    // Iteratively resolve exact prerequisite graph and collect glossary dependencies.
    const chainRevs = new Map<string, VaultNode>([[root.revisionId, root]]);
    const stack: VaultNode[] = [root];
    const neededTerms = new Map<string, GlossaryEntry>();

    const checkTermsFor = (n: VaultNode): string | null => {
      const ids = new Set([...n.inputs.map(r => r.glossaryId), ...n.outputs.map(r => r.glossaryId), ...n.tools]);
      for (const gid of ids) {
        const term = glossaryMap.get(gid);
        const gErr = glossaryEligible(term, gid);
        if (gErr) {
          if (packageMode === 'self-contained') return gErr;
          externalContextMap.set(`glossary:${gid}`, { kind: 'glossary', id: gid, version: term?.version ?? null, revisionId: term?.revisionId ?? null, reason: gErr });
        } else if (term) {
          neededTerms.set(gid, term);
        }
      }
      return null;
    };

    let chainBlockReason: string | null = checkTermsFor(root);
    while (stack.length > 0 && !chainBlockReason) {
      const current = stack.pop()!;
      for (const dep of current.dependencies) {
        if (dep.type !== 'prerequisite') continue;
        const target = resolveNodeRevision(vault, dep.nodeId, dep.version);
        if (!target) {
          chainBlockReason = `Missing prerequisite ${dep.nodeId}${dep.version !== null ? ` v${dep.version}` : ''}`;
          break;
        }
        const depErr = nodeEligible(target, dep.version !== null);
        if (depErr) {
          if (packageMode === 'self-contained') {
            chainBlockReason = `Prerequisite ${target.id} v${target.version}: ${depErr}`;
            break;
          }
          externalContextMap.set(`node:${target.revisionId}`, { kind: 'node', id: target.id, version: target.version, revisionId: target.revisionId, reason: depErr });
          continue;
        }
        if (!chainRevs.has(target.revisionId)) {
          chainRevs.set(target.revisionId, target);
          const tErr = checkTermsFor(target);
          if (tErr) { chainBlockReason = tErr; break; }
          stack.push(target);
        }
      }
    }

    if (chainBlockReason) {
      excludedRoots.push({ nodeId: root.id, version: root.version, revisionId: root.revisionId, title: root.title || root.id, reason: chainBlockReason });
      continue;
    }

    if (packageMode === 'self-contained') {
      for (const [revId, nodeRev] of chainRevs) includedNodeRevs.set(revId, nodeRev);
    } else {
      includedNodeRevs.set(root.revisionId, root);
    }
    for (const [gid, term] of neededTerms) includedGlossaryMap.set(gid, term);
  }

  // Record any external `improves` targets referenced by included nodes without ever looping or pulling ineligible targets.
  for (const node of includedNodeRevs.values()) {
    for (const dep of node.dependencies) {
      if (dep.type !== 'improves') continue;
      const target = resolveNodeRevision(vault, dep.nodeId, dep.version);
      if (target && !includedNodeRevs.has(target.revisionId)) {
        externalContextMap.set(`node:${target.revisionId}`, {
          kind: 'node',
          id: target.id,
          version: target.version,
          revisionId: target.revisionId,
          reason: 'Improvement feedback link points outside the selected package nodes',
        });
      }
    }
  }

  const rawIncludedNodes = [...includedNodeRevs.values()].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);
  const rawIncludedGlossary = [...includedGlossaryMap.values()].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);

  const includedSourceIds = collectSourceIds(rawIncludedNodes, rawIncludedGlossary);
  const rawIncludedSources = vault.sources.filter(s => includedSourceIds.has(s.id));
  const includedRevisionIds = new Set(rawIncludedNodes.map(n => n.revisionId));
  const rawIncludedReviews = vault.reviews.filter(r => includedRevisionIds.has(r.revisionId));

  // Build manifests using raw tier/IDs while applying privacy redactions consistently.
  const manifests: PublicationNodeManifest[] = rawIncludedNodes.map(node => {
    const nodeGlossaryIds = new Set([...node.inputs.map(r => r.glossaryId), ...node.outputs.map(r => r.glossaryId), ...node.tools]);
    const sanitizedForCitation = sanitizeNodeForPublication(node, options);
    return {
      nodeId: node.id,
      version: node.version,
      revisionId: node.revisionId,
      title: node.title,
      tier: tiers.get(node.revisionId) ?? 'Draft',
      citation: formatCitation(sanitizedForCitation),
      dependencyContext: node.dependencies.map(dep => {
        const target = resolveNodeRevision(vault, dep.nodeId, dep.version);
        const included = Boolean(target && includedNodeRevs.has(target.revisionId));
        return {
          nodeId: dep.nodeId,
          type: dep.type,
          pinnedVersion: dep.version,
          resolvedVersion: target?.version ?? null,
          resolvedRevisionId: target?.revisionId ?? null,
          ...(publicationVersion === 2 ? { included } : {}),
        };
      }),
      glossaryContext: [...nodeGlossaryIds].map(glossaryId => {
        const term = glossaryMap.get(glossaryId);
        const included = includedGlossaryMap.has(glossaryId);
        return {
          glossaryId,
          resolvedVersion: term?.version ?? null,
          resolvedRevisionId: term?.revisionId ?? null,
          state: term?.state ?? null,
          ...(publicationVersion === 2 ? { included } : {}),
        };
      }),
    };
  });

  const emittedNodes = rawIncludedNodes.map(n => sanitizeNodeForPublication(n, options));
  const emittedGlossary = rawIncludedGlossary.map(g => sanitizeGlossaryForPublication(g, options));
  const emittedSources = rawIncludedSources.map(s => sanitizeSourceForPublication(s, options));
  const emittedReviews = rawIncludedReviews.map(r => sanitizeReviewForPublication(r, options));

  const rightsCounts: Record<SourceRecord['rights'], number> = { 'reuse-permitted': 0, 'reference-only': 0, unknown: 0 };
  for (const s of emittedSources) rightsCounts[s.rights]++;

  let draftNodeCount = 0;
  let pendingAiClaimCount = 0;
  for (const n of rawIncludedNodes) {
    if ((tiers.get(n.revisionId) ?? 'Draft') === 'Draft') draftNodeCount++;
    if (hasUnacceptedAiClaim(n, staleSet)) pendingAiClaimCount++;
  }
  for (const g of rawIncludedGlossary) {
    if (glossaryHasUnacceptedAiClaim(g, staleSet)) pendingAiClaimCount++;
  }

  const disclosures: string[] = [];
  if (draftNodeCount > 0) disclosures.push(`${draftNodeCount} included node revision(s) have Draft evidence tier.`);
  if (pendingAiClaimCount > 0) disclosures.push(`${pendingAiClaimCount} included record(s) contain unaccepted AI-inferred claims.`);
  if (rightsCounts['reference-only'] > 0 || rightsCounts.unknown > 0) {
    disclosures.push(`Source rights: ${rightsCounts['reuse-permitted']} reuse-permitted, ${rightsCounts['reference-only']} reference-only, ${rightsCounts.unknown} unknown. Human rights review is required before redistribution.`);
  }
  if (!options.includePrivateNotes) disclosures.push('Source notes and revision change notes stripped by distribution allowlist.');
  if (options.redactPersonalIdentifiers) disclosures.push('Author, contributor, reviewer names and ORCID iDs redacted.');
  if (!options.includeEvidenceUrls) disclosures.push('External evidence URLs omitted from review records.');

  const externalContext = [...externalContextMap.values()];
  const payload = publicationVersion === 1
    ? {
        format: 'human-vault-publication',
        publicationVersion: 1,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: options.exportedAt ?? new Date().toISOString(),
        license: {
          contentLicense: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          commercialNotice: 'Original content is licensed under CC BY 4.0: any use, including commercial use, is allowed with attribution to the Human Vault contributors. Third-party material keeps its own licence (FOUNDATION.md §8).',
        },
        filter: {
          minTier: options.minTier ?? 'Draft',
          includeArchived,
          excludeUnacceptedAi,
        },
        validation: {
          scope: 'Snapshot of selected latest revisions with exact dependency and glossary revision manifests. Local evidence attestations are unauthenticated and do not certify safety or universal validity.',
          includedNodeCount: emittedNodes.length,
          includedGlossaryCount: emittedGlossary.length,
          includedSourceCount: emittedSources.length,
          includedReviewCount: emittedReviews.length,
          workspaceWarningCount: diagnostics.filter(d => d.severity === 'warning').length,
        },
        manifest: manifests,
        nodes: emittedNodes,
        glossary: emittedGlossary,
        sources: emittedSources,
        reviews: emittedReviews,
      }
    : {
        format: 'human-vault-publication',
        publicationVersion: 2,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: options.exportedAt ?? new Date().toISOString(),
        packageMode,
        privacy: {
          redactPersonalIdentifiers: Boolean(options.redactPersonalIdentifiers),
          includePrivateNotes: Boolean(options.includePrivateNotes),
          includeEvidenceUrls: Boolean(options.includeEvidenceUrls),
        },
        license: {
          contentLicense: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          rightsSummary: rightsCounts,
          commercialNotice: 'Original content is licensed under CC BY 4.0: any use, including commercial use, is allowed with attribution to the Human Vault contributors. Third-party material keeps its own licence (FOUNDATION.md §8). Source rights flags do not substitute for human legal permissions review.',
        },
        filter: {
          minTier: options.minTier ?? 'Draft',
          includeArchived,
          excludeUnacceptedAi,
        },
        validation: {
          scope: 'FAIR publication package with exact prerequisite revision closure, glossary context manifests, and privacy allowlist filtering. Local evidence attestations are unauthenticated and do not certify safety or universal validity.',
          includedNodeCount: emittedNodes.length,
          includedGlossaryCount: emittedGlossary.length,
          includedSourceCount: emittedSources.length,
          includedReviewCount: emittedReviews.length,
          excludedRootCount: excludedRoots.length,
          externalContextCount: externalContext.length,
          workspaceWarningCount: diagnostics.filter(d => d.severity === 'warning').length,
        },
        manifest: manifests,
        excludedRoots,
        externalContext,
        nodes: emittedNodes,
        glossary: emittedGlossary,
        sources: emittedSources,
        reviews: emittedReviews,
      };

  const json = JSON.stringify(payload, null, 2);
  return {
    json,
    byteLength: measureUtf8Bytes(json),
    publicationVersion,
    packageMode,
    includedNodeCount: emittedNodes.length,
    includedGlossaryCount: emittedGlossary.length,
    includedSourceCount: emittedSources.length,
    includedReviewCount: emittedReviews.length,
    draftNodeCount,
    pendingAiClaimCount,
    excludedRoots,
    externalContext,
    rightsCounts,
    disclosures,
  };
}

/** Separate FAIR publication package with reproducible context manifest and license metadata. */
export function serializePublicationExport(vault: Vault, options: PublicationOptions = {}): string {
  return previewPublicationExport(vault, options).json;
}

/** Validate a FAIR publication package's internal references, counts, and filter compliance. */
export function validatePublicationPackage(value: unknown): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const err = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  if (!isObject(value)) {
    err('publication', 'Publication package must be a JSON object.');
    return diagnostics;
  }
  if (value.format !== 'human-vault-publication' || ![1, 2].includes(Number(value.publicationVersion))) {
    err('publication.format', 'Expected format "human-vault-publication" with publicationVersion 1 or 2.');
    return diagnostics;
  }
  if (value.schemaVersion !== SCHEMA_VERSION) {
    err('publication.schemaVersion', `Unsupported schema version ${String(value.schemaVersion)}.`);
  }
  const nodes = Array.isArray(value.nodes) ? value.nodes as VaultNode[] : null;
  const glossary = Array.isArray(value.glossary) ? value.glossary as GlossaryEntry[] : null;
  const sources = Array.isArray(value.sources) ? value.sources as SourceRecord[] : null;
  const reviews = Array.isArray(value.reviews) ? value.reviews as ReviewRecord[] : null;
  const manifest = Array.isArray(value.manifest) ? value.manifest as PublicationNodeManifest[] : null;
  if (!nodes || !glossary || !sources || !reviews || !manifest) {
    err('publication', 'Missing required arrays (manifest, nodes, glossary, sources, reviews).');
    return diagnostics;
  }

  const validation = isObject(value.validation) ? value.validation : null;
  if (validation) {
    if (validation.includedNodeCount !== nodes.length) err('validation.includedNodeCount', `Expected ${nodes.length}, found ${String(validation.includedNodeCount)}.`);
    if (validation.includedGlossaryCount !== glossary.length) err('validation.includedGlossaryCount', `Expected ${glossary.length}, found ${String(validation.includedGlossaryCount)}.`);
    if (validation.includedSourceCount !== sources.length) err('validation.includedSourceCount', `Expected ${sources.length}, found ${String(validation.includedSourceCount)}.`);
    if (validation.includedReviewCount !== reviews.length) err('validation.includedReviewCount', `Expected ${reviews.length}, found ${String(validation.includedReviewCount)}.`);
  } else {
    err('validation', 'Missing validation summary.');
  }

  const nodeByRev = new Map(nodes.map(n => [n.revisionId, n]));
  const glossaryById = new Map(glossary.map(g => [g.id, g]));
  const sourceById = new Map(sources.map(s => [s.id, s]));
  const isSelfContained = value.packageMode === 'self-contained';
  const filter = isObject(value.filter) ? value.filter : {};
  const excludeUnacceptedAi = Boolean(filter.excludeUnacceptedAi);

  for (let i = 0; i < manifest.length; i++) {
    const entry = manifest[i];
    if (!nodeByRev.has(entry.revisionId)) err(`manifest[${i}].revisionId`, `Manifest revision ${entry.revisionId} is absent from nodes payload.`);
    for (const dep of entry.dependencyContext ?? []) {
      if (dep.type === 'prerequisite' && isSelfContained && (!dep.resolvedRevisionId || !nodeByRev.has(dep.resolvedRevisionId))) {
        err(`manifest[${i}].dependencyContext`, `Self-contained package missing prerequisite revision ${dep.nodeId}${dep.pinnedVersion !== null ? ` v${dep.pinnedVersion}` : ''}.`);
      }
      if (dep.included === true && (!dep.resolvedRevisionId || !nodeByRev.has(dep.resolvedRevisionId))) {
        err(`manifest[${i}].dependencyContext`, `Dependency ${dep.nodeId} marked included but absent from nodes.`);
      }
    }
    for (const gc of entry.glossaryContext ?? []) {
      if (isSelfContained && !glossaryById.has(gc.glossaryId)) {
        err(`manifest[${i}].glossaryContext`, `Self-contained package missing glossary term ${gc.glossaryId}.`);
      }
      if (gc.included === true && !glossaryById.has(gc.glossaryId)) {
        err(`manifest[${i}].glossaryContext`, `Glossary term ${gc.glossaryId} marked included but absent from glossary.`);
      }
    }
  }

  for (const sid of collectSourceIds(nodes, glossary)) {
    if (!sourceById.has(sid)) err('sources', `Cited source ${sid} is missing from publication sources.`);
  }
  for (let i = 0; i < reviews.length; i++) {
    if (!nodeByRev.has(reviews[i].revisionId)) err(`reviews[${i}].revisionId`, `Review target revision ${reviews[i].revisionId} is absent from publication nodes.`);
  }

  if (excludeUnacceptedAi) {
    const emptySet = new Set<string>();
    nodes.forEach((n, i) => {
      if (hasUnacceptedAiClaim(n, emptySet)) err(`nodes[${i}]`, `Node ${n.id} v${n.version} contains unaccepted AI-inferred claims despite excludeUnacceptedAi filter.`);
    });
    glossary.forEach((g, i) => {
      if (glossaryHasUnacceptedAiClaim(g, emptySet)) err(`glossary[${i}]`, `Glossary term ${g.id} v${g.version} contains unaccepted AI-inferred claims despite excludeUnacceptedAi filter.`);
    });
  }

  return diagnostics;
}

function escapeBibTexText(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([%&#_$])/g, '\\$1')
    .replace(/[{}]/g, '');
}

/** Export recorded sources in BibTeX format for academic citation managers with unique keys and strict year parsing. */
export function exportBibTeX(vault: Vault): string {
  const typeMap: Record<SourceRecord['kind'], string> = {
    paper: 'article',
    book: 'book',
    video: 'misc',
    'field-report': 'techreport',
    'expert-testimony': 'misc',
    standard: 'manual',
    other: 'misc',
  };
  const usedKeys = new Set<string>();
  return vault.sources.map((source, index) => {
    const baseKey = source.id.replace(/[^a-zA-Z0-9_-]/g, '') || `source${index + 1}`;
    let key = baseKey;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${baseKey}-${suffix}`;
      suffix += 1;
    }
    usedKeys.add(key);

    const entryType = typeMap[source.kind] ?? 'misc';
    // Only extract a publication year from explicit locator citations (not notes or arbitrary code/standard numbers).
    const strippedLocator = source.locator
      .replace(/\b(?:ISO|IEC|ASTM|IEEE|ANSI|DIN|EN|NIST|NFPA)\s*\d{3,5}\b/gi, '')
      .replace(/\b(?:pp?\.?|pages?)\s*\d+\s*[-–]\s*\d+\b/gi, '');
    const yearMatch = /(?:^|[\s(,;[ ])(1[5-9]\d{2}|20\d{2})(?:[\s),;.\]]|$)/.exec(strippedLocator);

    const noteParts: string[] = [];
    if (source.locator.trim()) noteParts.push(`Locator: ${escapeBibTexText(source.locator)}`);
    if (source.license.trim()) noteParts.push(`License: ${escapeBibTexText(source.license)}`);
    noteParts.push(`Rights: ${source.rights}`);

    const fields = [
      `  title = {${escapeBibTexText(source.title)}}`,
      source.authors.trim() ? `  author = {{${escapeBibTexText(source.authors)}}}` : '',
      yearMatch ? `  year = {${yearMatch[1]}}` : '',
      source.url.trim() ? `  url = {${source.url.trim().replace(/[{}]/g, '')}}` : '',
      source.locator.trim() ? `  note = {${noteParts.join('; ')}}` : '',
      source.accessedAt ? `  urldate = {${source.accessedAt.slice(0, 10)}}` : '',
    ].filter(Boolean);
    return `@${entryType}{${key},\n${fields.join(',\n')}\n}`;
  }).join('\n\n');
}

export interface ParsedBibTeXEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
}

/** Lightweight balanced-brace BibTeX parser for verification and citation-reader checks. */
export function parseBibTeXEntries(bibtex: string): ParsedBibTeXEntry[] {
  const entries: ParsedBibTeXEntry[] = [];
  let i = 0;
  const n = bibtex.length;
  while (i < n) {
    const at = bibtex.indexOf('@', i);
    if (at < 0) break;
    let j = at + 1;
    while (j < n && /[a-zA-Z]/.test(bibtex[j])) j++;
    const type = bibtex.slice(at + 1, j).toLowerCase();
    while (j < n && /\s/.test(bibtex[j])) j++;
    if (bibtex[j] !== '{') { i = j + 1; continue; }
    j++;
    const comma = bibtex.indexOf(',', j);
    if (comma < 0) break;
    const key = bibtex.slice(j, comma).trim();
    j = comma + 1;
    const fields: Record<string, string> = {};
    while (j < n) {
      while (j < n && /[\s,]/.test(bibtex[j])) j++;
      if (j >= n || bibtex[j] === '}') { j++; break; }
      const eq = bibtex.indexOf('=', j);
      if (eq < 0) break;
      const fieldName = bibtex.slice(j, eq).trim().toLowerCase();
      j = eq + 1;
      while (j < n && /\s/.test(bibtex[j])) j++;
      if (bibtex[j] === '{') {
        let depth = 0;
        const start = j + 1;
        while (j < n) {
          if (bibtex[j] === '{') depth++;
          else if (bibtex[j] === '}') {
            depth--;
            if (depth === 0) {
              fields[fieldName] = bibtex.slice(start, j);
              j++;
              break;
            }
          }
          j++;
        }
      } else {
        const end = bibtex.slice(j).search(/[,\n}]/);
        const stop = end < 0 ? n : j + end;
        fields[fieldName] = bibtex.slice(j, stop).trim();
        j = stop;
      }
    }
    entries.push({ type, key, fields });
    i = j;
  }
  return entries;
}

export function serializeBackup(vault: Vault, options?: { exportedAt?: string }): string {
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export an invalid workspace');
  return JSON.stringify({
    format: 'human-vault-backup',
    backupVersion: 2,
    exportedAt: options?.exportedAt ?? new Date().toISOString(),
    validation: {
      scope: 'Schema, references and dependency integrity only. This does not establish factual accuracy, safety, expert review or physical replication.',
      errorCount: diagnostics.filter(item => item.severity === 'error').length,
      warningCount: diagnostics.filter(item => item.severity === 'warning').length,
      diagnostics,
    },
    vault,
  }, null, 2);
}

export function inspectBackupSize(vault: Vault): { json: string; byteLength: number; exceedsStandardLimit: boolean; maxStandardBytes: number } {
  const json = serializeBackup(vault);
  const byteLength = measureUtf8Bytes(json);
  return {
    json,
    byteLength,
    exceedsStandardLimit: byteLength > MAX_IMPORT_BYTES,
    maxStandardBytes: MAX_IMPORT_BYTES,
  };
}

function splitUtf8Chunks(text: string, maxPayloadBytes: number): string[] {
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let lo = 1;
    let hi = text.length - start;
    let best = 1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      // Avoid splitting in the middle of a surrogate pair.
      let end = start + mid;
      if (end < text.length) {
        const code = text.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end += 1;
      }
      const sliceBytes = encoder.encode(text.slice(start, end)).byteLength;
      if (sliceBytes <= maxPayloadBytes) {
        best = end - start;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    chunks.push(text.slice(start, start + best));
    start += best;
  }
  return chunks;
}

function buildMultipartFromJson(fullJson: string, exportedAt: string, maxPartBytes = DEFAULT_MULTIPART_CHUNK_BYTES): MultipartBackupBundle {
  const totalPayloadBytes = measureUtf8Bytes(fullJson);
  const archiveSha256 = sha256Hex(fullJson);
  const archiveId = `archive-${archiveSha256.slice(0, 12)}`;
  const dateStamp = exportedAt.slice(0, 10);
  // Reserve headroom for the part envelope JSON overhead (~512 bytes plus JSON string escaping).
  const safePayloadBudget = Math.max(4096, Math.floor(maxPartBytes * 0.65));
  const rawChunks = splitUtf8Chunks(fullJson, safePayloadBudget);
  const totalParts = rawChunks.length;

  const parts: MultipartBackupBundle['parts'] = [];
  const partMetas: MultipartBackupPartMeta[] = [];

  rawChunks.forEach((payload, index) => {
    const partIndex = index + 1;
    const payloadBytes = measureUtf8Bytes(payload);
    const payloadSha256 = sha256Hex(payload);
    const filename = `human-vault-${dateStamp}-${archiveId}.part-${String(partIndex).padStart(3, '0')}-of-${String(totalParts).padStart(3, '0')}.json`;
    const partJson = JSON.stringify({
      format: 'human-vault-backup-part',
      backupVersion: 2,
      archiveId,
      partIndex,
      totalParts,
      payloadBytes,
      payloadSha256,
      payload,
    });
    const byteLength = measureUtf8Bytes(partJson);
    parts.push({ partIndex, filename, json: partJson, byteLength, payloadSha256 });
    partMetas.push({ partIndex, filename, payloadBytes, partBytes: byteLength, payloadSha256 });
  });

  const manifest: MultipartBackupManifest = {
    format: 'human-vault-backup-manifest',
    backupVersion: 2,
    archiveId,
    exportedAt,
    totalParts,
    totalPayloadBytes,
    archiveSha256,
    parts: partMetas,
  };
  const manifestJson = JSON.stringify(manifest, null, 2);
  return { manifestJson, manifest, parts };
}

export function serializeMultipartBackup(
  vault: Vault,
  options?: { maxPartBytes?: number; exportedAt?: string },
): MultipartBackupBundle {
  const exportedAt = options?.exportedAt ?? new Date().toISOString();
  const fullJson = serializeBackup(vault, { exportedAt });
  return buildMultipartFromJson(fullJson, exportedAt, options?.maxPartBytes ?? DEFAULT_MULTIPART_CHUNK_BYTES);
}

/** Bounded local conversion route for oversized single-file v2 backups from earlier builds. */
export function convertOversizedBackupToMultipart(
  rawText: string,
  options?: { maxPartBytes?: number; maxArchiveBytes?: number },
): MultipartBackupBundle {
  const ceiling = options?.maxArchiveBytes ?? MAX_LARGE_ARCHIVE_BYTES;
  if (typeof rawText !== 'string' || !rawText.trim()) throw new Error('Choose a non-empty Human Vault JSON backup.');
  if (measureUtf8Bytes(rawText) > ceiling) {
    throw new Error(`This archive exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery ceiling.`);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(rawText); }
  catch { throw new Error('The oversized archive is not valid JSON.'); }
  if (!isObject(parsed)) throw new Error('Expected a Human Vault v2 backup or workspace object.');
  if (parsed.format === 'human-vault-publication') {
    throw new Error('This file is a FAIR publication package, not a workspace backup.');
  }
  const exportedAt = typeof parsed.exportedAt === 'string' && parsed.exportedAt ? parsed.exportedAt : new Date().toISOString();
  const candidate = 'format' in parsed ? parsed.vault : parsed;
  const diagnostics = validateVault(candidate);
  if (diagnostics.some(d => d.severity === 'error')) throw new VaultValidationError(diagnostics, 'convert this oversized backup');
  return buildMultipartFromJson(rawText, exportedAt, options?.maxPartBytes ?? DEFAULT_MULTIPART_CHUNK_BYTES);
}

export function assembleMultipartBackup(files: string[], options?: { maxArchiveBytes?: number }): string {
  const ceiling = options?.maxArchiveBytes ?? MAX_LARGE_ARCHIVE_BYTES;
  if (!files.length) throw new Error('Select the multipart manifest and all part JSON files.');

  let manifest: MultipartBackupManifest | null = null;
  const partsByIndex = new Map<number, {
    archiveId: string;
    partIndex: number;
    totalParts: number;
    payloadBytes: number;
    payloadSha256: string;
    payload: string;
  }>();

  for (let i = 0; i < files.length; i++) {
    let parsed: unknown;
    try { parsed = JSON.parse(files[i]); }
    catch { throw new Error(`Multipart file #${i + 1} is not valid JSON.`); }
    if (!isObject(parsed)) throw new Error(`Multipart file #${i + 1} must be a JSON object.`);

    if (parsed.format === 'human-vault-backup-manifest') {
      if (manifest) throw new Error('Multiple multipart manifests selected. Include exactly one manifest file.');
      if (parsed.backupVersion !== 2 || typeof parsed.archiveId !== 'string' || typeof parsed.totalParts !== 'number' || !Array.isArray(parsed.parts) || typeof parsed.archiveSha256 !== 'string' || typeof parsed.totalPayloadBytes !== 'number') {
        throw new Error('The multipart manifest is malformed or uses an unsupported version.');
      }
      if (parsed.totalPayloadBytes > ceiling) {
        throw new Error(`Multipart archive size (${parsed.totalPayloadBytes} bytes) exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery limit.`);
      }
      manifest = parsed as unknown as MultipartBackupManifest;
    } else if (parsed.format === 'human-vault-backup-part') {
      if (
        parsed.backupVersion !== 2 ||
        typeof parsed.archiveId !== 'string' ||
        typeof parsed.partIndex !== 'number' ||
        !Number.isInteger(parsed.partIndex) ||
        parsed.partIndex < 1 ||
        typeof parsed.totalParts !== 'number' ||
        typeof parsed.payloadBytes !== 'number' ||
        typeof parsed.payloadSha256 !== 'string' ||
        typeof parsed.payload !== 'string'
      ) {
        throw new Error(`Multipart part #${i + 1} is malformed.`);
      }
      if (partsByIndex.has(parsed.partIndex)) {
        throw new Error(`Duplicate multipart part ${parsed.partIndex} selected. Each part must appear exactly once.`);
      }
      partsByIndex.set(parsed.partIndex, {
        archiveId: parsed.archiveId,
        partIndex: parsed.partIndex,
        totalParts: parsed.totalParts,
        payloadBytes: parsed.payloadBytes,
        payloadSha256: parsed.payloadSha256,
        payload: parsed.payload,
      });
    } else {
      throw new Error(`Unexpected file format "${String(parsed.format ?? 'unknown')}" in multipart selection.`);
    }
  }

  if (!manifest) throw new Error('Missing multipart manifest file (human-vault-backup-manifest).');
  if (manifest.parts.length !== manifest.totalParts || manifest.totalParts < 1) {
    throw new Error('Multipart manifest part table does not match totalParts.');
  }
  if (partsByIndex.size !== manifest.totalParts) {
    const missing: number[] = [];
    for (let idx = 1; idx <= manifest.totalParts; idx++) if (!partsByIndex.has(idx)) missing.push(idx);
    throw new Error(`Incomplete multipart archive: missing part(s) ${missing.join(', ')} of ${manifest.totalParts}.`);
  }

  const orderedPayloads: string[] = [];
  let assembledBytes = 0;
  for (let idx = 1; idx <= manifest.totalParts; idx++) {
    const part = partsByIndex.get(idx);
    const meta = manifest.parts.find(m => m.partIndex === idx);
    if (!part || !meta) throw new Error(`Missing part ${idx} or manifest metadata.`);
    if (part.archiveId !== manifest.archiveId) throw new Error(`Part ${idx} belongs to archive ${part.archiveId}, expected ${manifest.archiveId}.`);
    if (part.totalParts !== manifest.totalParts) throw new Error(`Part ${idx} reports totalParts=${part.totalParts}, expected ${manifest.totalParts}.`);
    const actualBytes = measureUtf8Bytes(part.payload);
    if (actualBytes !== part.payloadBytes || actualBytes !== meta.payloadBytes) {
      throw new Error(`Part ${idx} byte count mismatch (expected ${meta.payloadBytes}, got ${actualBytes}).`);
    }
    const actualHash = sha256Hex(part.payload);
    if (actualHash !== part.payloadSha256 || actualHash !== meta.payloadSha256) {
      throw new Error(`Part ${idx} checksum mismatch — file may be corrupt or modified.`);
    }
    assembledBytes += actualBytes;
    if (assembledBytes > ceiling) {
      throw new Error(`Assembled archive exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery ceiling.`);
    }
    orderedPayloads.push(part.payload);
  }

  const fullText = orderedPayloads.join('');
  if (measureUtf8Bytes(fullText) !== manifest.totalPayloadBytes) {
    throw new Error('Assembled archive byte length does not match manifest totalPayloadBytes.');
  }
  if (sha256Hex(fullText) !== manifest.archiveSha256) {
    throw new Error('Assembled archive SHA-256 digest does not match manifest archiveSha256.');
  }
  return fullText;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function formatClaim(claim: Claim | undefined): string {
  if (!claim) return '(none)';
  const base = claim.text?.trim() ? claim.text.trim() : `Unknown (${claim.unknownReason || 'no reason'})`;
  const parts = [`origin: ${claim.origin}`, `confidence: ${claim.confidence}`];
  if (claim.confidenceRationale?.trim()) parts.push(`rationale: ${claim.confidenceRationale.trim()}`);
  if (claim.contributor.trim()) parts.push(`contributor: ${claim.contributor.trim()}`);
  if (claim.modelVersion.trim()) parts.push(`model: ${claim.modelVersion.trim()}`);
  if (claim.sourceIds.length) parts.push(`sources: ${claim.sourceIds.join(', ')}`);
  if (claim.acceptedBy.trim()) parts.push(`accepted by: ${claim.acceptedBy.trim()}`);
  return `${base}\n[${parts.join(' · ')}]`;
}

function diffClaims(field: string, existing: Claim | undefined, incoming: Claim | undefined, diffs: ConflictFieldDiff[]): void {
  if (sameRecord(existing, incoming)) return;
  const subChanges: string[] = [];
  if (existing && incoming) {
    if ((existing.text ?? null) !== (incoming.text ?? null)) subChanges.push('text');
    if (existing.unknownReason !== incoming.unknownReason) subChanges.push('unknown reason');
    if (existing.origin !== incoming.origin) subChanges.push('origin');
    if (existing.confidence !== incoming.confidence) subChanges.push('confidence');
    if ((existing.confidenceRationale ?? '') !== (incoming.confidenceRationale ?? '')) subChanges.push('confidence rationale');
    if (!sameRecord(existing.sourceIds, incoming.sourceIds)) subChanges.push('sources');
    if (existing.contributor !== incoming.contributor) subChanges.push('contributor');
    if (existing.modelVersion !== incoming.modelVersion) subChanges.push('model version');
    if (existing.acceptedBy !== incoming.acceptedBy) subChanges.push('human acceptance');
  }
  diffs.push({
    field,
    existingValue: formatClaim(existing),
    incomingValue: formatClaim(incoming),
    note: subChanges.length ? `Changed: ${subChanges.join(', ')}` : undefined,
  });
}

function formatResourceList(items: ResourceAmount[]): string {
  if (!items.length) return '(none)';
  return items.map(item => `${item.glossaryId}: ${item.quantity || '?'} ${item.unit || ''} — ${formatClaim(item.specification)}`.trim()).join('\n');
}

function formatDependencies(deps: Dependency[]): string {
  if (!deps.length) return '(none)';
  return deps.map(d => `${d.type} -> ${d.nodeId}${d.version === null ? ' (latest)' : ` (v${d.version})`}`).join('\n');
}

function formatMedia(media: MediaRef[]): string {
  if (!media.length) return '(none)';
  return media.map(m => `${m.type}: ${m.ref} @${m.timestampSeconds}s`).join('\n');
}

function pushTextDiff(diffs: ConflictFieldDiff[], field: string, existing: string, incoming: string, note?: string): void {
  if (existing !== incoming) diffs.push({ field, existingValue: existing || '(empty)', incomingValue: incoming || '(empty)', note });
}

function diffStepsByStableId(existingSteps: ProcedureStep[], incomingSteps: ProcedureStep[], diffs: ConflictFieldDiff[]): void {
  const existingById = new Map(existingSteps.map((s, idx) => [s.id, { step: s, index: idx }]));
  const incomingById = new Map(incomingSteps.map((s, idx) => [s.id, { step: s, index: idx }]));

  incomingSteps.forEach((inc, incIdx) => {
    const prevEntry = existingById.get(inc.id);
    if (!prevEntry) {
      diffs.push({
        field: `Step ${incIdx + 1} (${inc.id})`,
        existingValue: '(not present)',
        incomingValue: `${inc.title || '(untitled)'}\n${formatClaim(inc.instructions)}`,
      });
      return;
    }
    const ex = prevEntry.step;
    const stepPrefix = `Step ${incIdx + 1}${prevEntry.index !== incIdx ? ` (was #${prevEntry.index + 1})` : ''} · ${inc.title || ex.title || inc.id}`;
    if (prevEntry.index !== incIdx) {
      diffs.push({ field: `${stepPrefix} · Order`, existingValue: `Position ${prevEntry.index + 1}`, incomingValue: `Position ${incIdx + 1}` });
    }
    pushTextDiff(diffs, `${stepPrefix} · Title`, ex.title, inc.title);
    diffClaims(`${stepPrefix} · Instructions`, ex.instructions, inc.instructions, diffs);

    const senses = new Set([...Object.keys(ex.cues), ...Object.keys(inc.cues)]) as Set<typeof SENSES[number]>;
    for (const sense of senses) {
      diffClaims(`${stepPrefix} · Cue (${sense})`, ex.cues[sense], inc.cues[sense], diffs);
    }

    const exFailures = new Map(ex.failures.map(f => [f.id, f]));
    const incFailures = new Map(inc.failures.map(f => [f.id, f]));
    inc.failures.forEach((f, fIdx) => {
      const exF = exFailures.get(f.id);
      const fLabel = `${stepPrefix} · Failure ${fIdx + 1} (${f.id})`;
      if (!exF) {
        diffs.push({ field: fLabel, existingValue: '(not present)', incomingValue: `[${f.severity}] ${formatClaim(f.description)}` });
        return;
      }
      pushTextDiff(diffs, `${fLabel} · Severity`, exF.severity, f.severity);
      diffClaims(`${fLabel} · Description`, exF.description, f.description, diffs);
      diffClaims(`${fLabel} · Cause`, exF.cause, f.cause, diffs);
      diffClaims(`${fLabel} · Resolution`, exF.resolution, f.resolution, diffs);
    });
    ex.failures.forEach((exF, fIdx) => {
      if (!incFailures.has(exF.id)) {
        diffs.push({ field: `${stepPrefix} · Failure ${fIdx + 1} (${exF.id})`, existingValue: `[${exF.severity}] ${formatClaim(exF.description)}`, incomingValue: '(removed)' });
      }
    });

    if (!sameRecord(ex.media, inc.media)) {
      diffs.push({ field: `${stepPrefix} · Media`, existingValue: formatMedia(ex.media), incomingValue: formatMedia(inc.media) });
    }
  });

  existingSteps.forEach((ex, exIdx) => {
    if (!incomingById.has(ex.id)) {
      diffs.push({
        field: `Step ${exIdx + 1} (${ex.id})`,
        existingValue: `${ex.title || '(untitled)'}\n${formatClaim(ex.instructions)}`,
        incomingValue: '(removed)',
      });
    }
  });
}

function ensureFallbackDiff(diffs: ConflictFieldDiff[], existing: unknown, incoming: unknown): ConflictFieldDiff[] {
  if (diffs.length > 0 || sameRecord(existing, incoming)) return diffs;
  return [{
    field: 'Record metadata / full JSON',
    existingValue: JSON.stringify(existing, null, 2),
    incomingValue: JSON.stringify(incoming, null, 2),
    note: 'Difference outside summarized fields',
  }];
}

function diffNodes(existing: VaultNode, incoming: VaultNode): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Title', existing.title, incoming.title);
  pushTextDiff(diffs, 'Epoch', existing.epoch, incoming.epoch);
  pushTextDiff(diffs, 'Author', existing.author, incoming.author);
  if (existing.archived !== incoming.archived) {
    diffs.push({ field: 'Archive state', existingValue: existing.archived ? 'Archived' : 'Active', incomingValue: incoming.archived ? 'Archived' : 'Active' });
  }
  if (!sameRecord(existing.tags, incoming.tags)) {
    diffs.push({ field: 'Tags', existingValue: existing.tags.join(', ') || '(none)', incomingValue: incoming.tags.join(', ') || '(none)' });
  }
  diffClaims('Summary', existing.summary, incoming.summary, diffs);
  if (!sameRecord(existing.inputs, incoming.inputs)) {
    diffs.push({ field: 'Inputs', existingValue: formatResourceList(existing.inputs), incomingValue: formatResourceList(incoming.inputs) });
  }
  if (!sameRecord(existing.outputs, incoming.outputs)) {
    diffs.push({ field: 'Outputs', existingValue: formatResourceList(existing.outputs), incomingValue: formatResourceList(incoming.outputs) });
  }
  if (!sameRecord(existing.tools, incoming.tools)) {
    diffs.push({ field: 'Tools', existingValue: existing.tools.join(', ') || '(none)', incomingValue: incoming.tools.join(', ') || '(none)' });
  }
  diffClaims('Output specification', existing.outputSpecification, incoming.outputSpecification, diffs);
  if (!sameRecord(existing.steps, incoming.steps)) {
    diffStepsByStableId(existing.steps, incoming.steps, diffs);
  }
  if (!sameRecord(existing.safety, incoming.safety)) {
    const count = Math.max(existing.safety.length, incoming.safety.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Safety claim ${i + 1}`, existing.safety[i], incoming.safety[i], diffs);
  }
  if (!sameRecord(existing.successCriteria, incoming.successCriteria)) {
    const count = Math.max(existing.successCriteria.length, incoming.successCriteria.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Success criterion ${i + 1}`, existing.successCriteria[i], incoming.successCriteria[i], diffs);
  }
  if (!sameRecord(existing.dependencies, incoming.dependencies)) {
    diffs.push({ field: 'Dependencies', existingValue: formatDependencies(existing.dependencies), incomingValue: formatDependencies(incoming.dependencies) });
  }
  if (!sameRecord(existing.media, incoming.media)) {
    diffs.push({ field: 'Media', existingValue: formatMedia(existing.media), incomingValue: formatMedia(incoming.media) });
  }
  pushTextDiff(diffs, 'Change note', existing.changeNote, incoming.changeNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  if (existing.revisionId !== incoming.revisionId) {
    pushTextDiff(diffs, 'Revision ID', existing.revisionId, incoming.revisionId);
  }
  return ensureFallbackDiff(diffs, existing, incoming);
}

function diffGlossary(existing: GlossaryEntry, incoming: GlossaryEntry): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Name', existing.name, incoming.name);
  pushTextDiff(diffs, 'Category', existing.category, incoming.category);
  pushTextDiff(diffs, 'State', existing.state, incoming.state);
  pushTextDiff(diffs, 'Maintainer', existing.reviewedBy, incoming.reviewedBy);
  if (existing.archived !== incoming.archived) {
    diffs.push({ field: 'Archive state', existingValue: existing.archived ? 'Archived' : 'Active', incomingValue: incoming.archived ? 'Archived' : 'Active' });
  }
  diffClaims('Definition', existing.definition, incoming.definition, diffs);
  if (!sameRecord(existing.aliases, incoming.aliases)) {
    diffs.push({ field: 'Aliases', existingValue: existing.aliases.join(', ') || '(none)', incomingValue: incoming.aliases.join(', ') || '(none)' });
  }
  if (!sameRecord(existing.regionalVariants, incoming.regionalVariants)) {
    diffs.push({ field: 'Regional variants', existingValue: existing.regionalVariants.join(', ') || '(none)', incomingValue: incoming.regionalVariants.join(', ') || '(none)' });
  }
  if (!sameRecord(existing.substitutions, incoming.substitutions)) {
    const count = Math.max(existing.substitutions.length, incoming.substitutions.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Substitution ${i + 1}`, existing.substitutions[i], incoming.substitutions[i], diffs);
  }
  pushTextDiff(diffs, 'Change note', existing.changeNote, incoming.changeNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  if (existing.revisionId !== incoming.revisionId) {
    pushTextDiff(diffs, 'Revision ID', existing.revisionId, incoming.revisionId);
  }
  return ensureFallbackDiff(diffs, existing, incoming);
}

function diffSources(existing: SourceRecord, incoming: SourceRecord): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Title', existing.title, incoming.title);
  pushTextDiff(diffs, 'Authors', existing.authors, incoming.authors);
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'URL', existing.url, incoming.url);
  pushTextDiff(diffs, 'Locator', existing.locator, incoming.locator);
  pushTextDiff(diffs, 'Reuse rights', existing.rights, incoming.rights);
  pushTextDiff(diffs, 'License', existing.license, incoming.license);
  pushTextDiff(diffs, 'Accessed date', existing.accessedAt, incoming.accessedAt);
  pushTextDiff(diffs, 'Notes', existing.notes, incoming.notes);
  return ensureFallbackDiff(diffs, existing, incoming);
}

function diffReviews(existing: ReviewRecord, incoming: ReviewRecord): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Target revision ID', existing.revisionId, incoming.revisionId);
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Outcome', existing.outcome, incoming.outcome);
  pushTextDiff(diffs, 'Reviewer', existing.reviewer, incoming.reviewer);
  pushTextDiff(diffs, 'Qualification', existing.qualification, incoming.qualification);
  if (existing.independent !== incoming.independent) {
    diffs.push({ field: 'Independent', existingValue: existing.independent ? 'Yes' : 'No', incomingValue: incoming.independent ? 'Yes' : 'No' });
  }
  pushTextDiff(diffs, 'Notes', existing.notes, incoming.notes);
  pushTextDiff(diffs, 'Conditions', existing.conditions, incoming.conditions);
  pushTextDiff(diffs, 'Measurements', existing.measurements, incoming.measurements);
  pushTextDiff(diffs, 'Deviations', existing.deviations, incoming.deviations);
  pushTextDiff(diffs, 'Evidence URL', existing.evidenceUrl, incoming.evidenceUrl);
  pushTextDiff(diffs, 'ORCID', existing.orcid ?? '', incoming.orcid ?? '');
  pushTextDiff(diffs, 'Observed date', existing.observedAt ?? '', incoming.observedAt ?? '');
  pushTextDiff(diffs, 'Uncertainty', existing.uncertainty ?? '', incoming.uncertainty ?? '');
  pushTextDiff(diffs, 'Recorded timestamp', existing.createdAt, incoming.createdAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}

function diffTaxonomyProposals(existing: TaxonomyProposal, incoming: TaxonomyProposal): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Branch', existing.branch ?? '', incoming.branch ?? '');
  pushTextDiff(diffs, 'Value', existing.value, incoming.value);
  pushTextDiff(diffs, 'Proposer', existing.proposer, incoming.proposer);
  pushTextDiff(diffs, 'Rationale', existing.rationale, incoming.rationale);
  pushTextDiff(diffs, 'State', existing.state, incoming.state);
  pushTextDiff(diffs, 'Reviewer', existing.reviewedBy, incoming.reviewedBy);
  pushTextDiff(diffs, 'Review note', existing.reviewNote, incoming.reviewNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}

function diffLegacyAliases(existing: LegacyAlias, incoming: LegacyAlias): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Canonical ID', existing.canonicalId, incoming.canonicalId);
  pushTextDiff(diffs, 'Migrated timestamp', existing.migratedAt, incoming.migratedAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}

function stripConflictNote(note: string): string {
  return note.replace(/\s*(?:·\s*)?\[(?:Adopted from import conflict on v\d+ as v\d+|Bound pinned dependency .*?)\]/g, '').trim();
}

function normalizedSourceMatch(existing: SourceRecord, incoming: SourceRecord): boolean {
  return sameRecord({ ...existing, id: '' }, { ...incoming, id: '' });
}

function normalizedVersionedMatch<T extends { id: string; revisionId: string; version: number; createdAt: string }>(
  existing: T,
  incoming: T,
  remapSources: (r: T) => T,
): boolean {
  const remapped = remapSources(structuredClone(incoming));
  const cleanExisting = structuredClone(existing) as Record<string, unknown>;
  const cleanIncoming = structuredClone(remapped) as Record<string, unknown>;
  cleanExisting.revisionId = '';
  cleanIncoming.revisionId = '';
  cleanExisting.version = 0;
  cleanIncoming.version = 0;
  cleanExisting.createdAt = '';
  cleanIncoming.createdAt = '';
  if (typeof cleanExisting.changeNote === 'string') cleanExisting.changeNote = stripConflictNote(cleanExisting.changeNote);
  if (typeof cleanIncoming.changeNote === 'string') cleanIncoming.changeNote = stripConflictNote(cleanIncoming.changeNote);
  if (typeof cleanExisting.reviewNote === 'string') cleanExisting.reviewNote = stripConflictNote(cleanExisting.reviewNote);
  if (typeof cleanIncoming.reviewNote === 'string') cleanIncoming.reviewNote = stripConflictNote(cleanIncoming.reviewNote);
  return sameRecord(cleanExisting, cleanIncoming);
}

function maxVersionById<T extends { id: string; version: number }>(records: T[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of records) map.set(r.id, Math.max(map.get(r.id) ?? 0, r.version));
  return map;
}

function resolveAction(resolutions: ConflictResolutionMap | undefined, primaryKey: string, legacyKey?: string): ConflictResolutionAction | undefined {
  if (!resolutions) return undefined;
  return resolutions[primaryKey] ?? (legacyKey ? resolutions[legacyKey] : undefined);
}

function detectVersionedConflicts<T extends { id: string; revisionId: string; version: number; createdAt: string }>(options: {
  current: T[];
  incoming: T[];
  entityType: 'node' | 'glossary' | 'taxonomy-proposal';
  keyPrefix: string;
  label: string;
  resolutions?: ConflictResolutionMap;
  alreadyReconciledKeys: Set<string>;
  getTitle: (r: T) => string;
  getDisplayName: (existing: T, incoming: T) => string;
  getMeta: (r: T) => ConflictRecordMeta;
  getDiffs: (existing: T, incoming: T) => ConflictFieldDiff[];
  getTargetNodeId?: (existing: T) => string | undefined;
}): ImportConflict[] {
  const conflicts: ImportConflict[] = [];
  const existingByRev = new Map(options.current.map(r => [r.revisionId, r]));
  const existingByIdVer = new Map(options.current.map(r => [`${r.id}@${r.version}`, r]));
  const nextVersions = maxVersionById(options.current);

  const sortedIncoming = [...options.incoming].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);
  for (const rec of sortedIncoming) {
    const revMatch = existingByRev.get(rec.revisionId);
    if (revMatch) {
      if (sameRecord(revMatch, rec) || options.alreadyReconciledKeys.has(`rev:${rec.revisionId}`)) continue;
      const key = `${options.keyPrefix}-rev:${rec.revisionId}`;
      const chosen = resolveAction(options.resolutions, key);
      const currentNext = (nextVersions.get(rec.id) ?? rec.version) + 1;
      if (!chosen || chosen === 'accept-as-new-version') {
        nextVersions.set(rec.id, currentNext);
      }
      conflicts.push({
        key,
        kind: `${options.keyPrefix}-revision` as ImportConflictKind,
        entityType: options.entityType,
        entityId: rec.id,
        title: options.getTitle(revMatch) || options.getTitle(rec),
        displayName: options.getDisplayName(revMatch, rec),
        targetNodeId: options.getTargetNodeId?.(revMatch),
        existingRevisionId: revMatch.revisionId,
        incomingRevisionId: rec.revisionId,
        version: rec.version,
        proposedNextVersion: currentNext,
        reason: `Revision ${rec.revisionId.slice(0, 8)}… already exists in this workspace for ${rec.id} v${rec.version} with different content. Immutable revision identifiers cannot point to two different snapshots.`,
        existingMeta: options.getMeta(revMatch),
        incomingMeta: options.getMeta(rec),
        diffs: options.getDiffs(revMatch, rec),
        allowedResolutions: ['keep-existing', 'accept-as-new-version'],
      });
      continue;
    }

    const branchMatch = existingByIdVer.get(`${rec.id}@${rec.version}`);
    if (branchMatch) {
      if (options.alreadyReconciledKeys.has(`branch:${rec.id}@${rec.version}:${rec.revisionId}`)) continue;
      const stableKey = `${options.keyPrefix}-branch:${rec.id}@${rec.version}`;
      const legacyKey = `${options.keyPrefix}-branch:${rec.id}@${rec.version}:${rec.revisionId}`;
      const chosen = resolveAction(options.resolutions, stableKey, legacyKey);
      const currentNext = (nextVersions.get(rec.id) ?? rec.version) + 1;
      if (!chosen || chosen === 'accept-as-new-version') {
        nextVersions.set(rec.id, currentNext);
      }
      conflicts.push({
        key: legacyKey,
        kind: `${options.keyPrefix}-branch` as ImportConflictKind,
        entityType: options.entityType,
        entityId: rec.id,
        title: options.getTitle(branchMatch) || options.getTitle(rec),
        displayName: options.getDisplayName(branchMatch, rec),
        targetNodeId: options.getTargetNodeId?.(branchMatch),
        existingRevisionId: branchMatch.revisionId,
        incomingRevisionId: rec.revisionId,
        version: rec.version,
        proposedNextVersion: currentNext,
        reason: `Both this workspace and the incoming archive contain distinct ${options.label} branches for ${rec.id} version ${rec.version}. Adopting the incoming proposal requires appending it as version ${currentNext}.`,
        existingMeta: options.getMeta(branchMatch),
        incomingMeta: options.getMeta(rec),
        diffs: options.getDiffs(branchMatch, rec),
        allowedResolutions: ['keep-existing', 'accept-as-new-version'],
      });
    }
  }
  return conflicts;
}

function remapClaimSources(claim: Claim, remap: Map<string, string>): { claim: Claim; changed: boolean } {
  if (!remap.size || !claim.sourceIds.some(id => remap.has(id))) return { claim, changed: false };
  return {
    claim: { ...claim, sourceIds: [...new Set(claim.sourceIds.map(id => remap.get(id) ?? id))] },
    changed: true,
  };
}

function remapNodeSources(node: VaultNode, remap: Map<string, string>): { record: VaultNode; changed: boolean } {
  if (!remap.size) return { record: node, changed: false };
  let changed = false;
  const mapClaim = (c: Claim) => {
    const res = remapClaimSources(c, remap);
    if (res.changed) changed = true;
    return res.claim;
  };
  const next: VaultNode = {
    ...structuredClone(node),
    summary: mapClaim(node.summary),
    outputSpecification: mapClaim(node.outputSpecification),
    inputs: node.inputs.map(r => ({ ...r, specification: mapClaim(r.specification) })),
    outputs: node.outputs.map(r => ({ ...r, specification: mapClaim(r.specification) })),
    safety: node.safety.map(mapClaim),
    successCriteria: node.successCriteria.map(mapClaim),
    steps: node.steps.map(s => ({
      ...s,
      instructions: mapClaim(s.instructions),
      cues: Object.fromEntries(Object.entries(s.cues).map(([k, v]) => [k, v ? mapClaim(v) : v])),
      failures: s.failures.map(f => ({
        ...f,
        description: mapClaim(f.description),
        cause: mapClaim(f.cause),
        resolution: mapClaim(f.resolution),
      })),
    })),
  };
  return { record: changed ? next : node, changed };
}

function remapGlossarySources(entry: GlossaryEntry, remap: Map<string, string>): { record: GlossaryEntry; changed: boolean } {
  if (!remap.size) return { record: entry, changed: false };
  let changed = false;
  const mapClaim = (c: Claim) => {
    const res = remapClaimSources(c, remap);
    if (res.changed) changed = true;
    return res.claim;
  };
  const next: GlossaryEntry = {
    ...structuredClone(entry),
    definition: mapClaim(entry.definition),
    substitutions: entry.substitutions.map(mapClaim),
  };
  return { record: changed ? next : entry, changed };
}

function nodeCitedSources(node: VaultNode): string[] {
  const ids = new Set<string>();
  const add = (c: Claim) => c.sourceIds.forEach(id => ids.add(id));
  add(node.summary); add(node.outputSpecification);
  node.inputs.forEach(r => add(r.specification));
  node.outputs.forEach(r => add(r.specification));
  node.safety.forEach(add);
  node.successCriteria.forEach(add);
  node.steps.forEach(s => {
    add(s.instructions);
    Object.values(s.cues).forEach(c => c && add(c));
    s.failures.forEach(f => { add(f.description); add(f.cause); add(f.resolution); });
  });
  return [...ids];
}

function glossaryCitedSources(term: GlossaryEntry): string[] {
  const ids = new Set<string>(term.definition.sourceIds);
  term.substitutions.forEach(s => s.sourceIds.forEach(id => ids.add(id)));
  return [...ids];
}

function nextTimestampIso(incomingIso: string, previousMaxMs: number): string {
  const incomingMs = Date.parse(incomingIso);
  const floorMs = Number.isFinite(previousMaxMs) ? previousMaxMs : 0;
  const safeMs = Math.max(Date.now(), Number.isFinite(incomingMs) ? incomingMs : 0, floorMs > 0 ? floorMs + 1 : 0);
  return new Date(safeMs).toISOString();
}

function appendConflictNote(existingNote: string, originalVersion: number, nextVersion: number): string {
  const suffix = `[Adopted from import conflict on v${originalVersion} as v${nextVersion}]`;
  return existingNote.trim() ? `${existingNote.trim()} · ${suffix}` : suffix;
}

function appendRebindNote(existingNote: string, detail: string): string {
  const suffix = `[${detail}]`;
  return existingNote.trim() ? `${existingNote.trim()} · ${suffix}` : suffix;
}

function formatConflictErrorMessage(conflicts: ImportConflict[]): string {
  const first = conflicts[0];
  const extra = conflicts.length > 1 ? ` (${conflicts.length - 1} more conflict${conflicts.length === 2 ? '' : 's'} detected)` : '';
  if (first.kind.endsWith('-branch')) {
    const labelMap: Record<string, string> = {
      'node-branch': 'node',
      'glossary-branch': 'glossary term',
      'taxonomy-proposal-branch': 'taxonomy proposal',
    };
    return `Cannot merge this backup — Import conflict: ${labelMap[first.kind] ?? 'record'} ${first.displayName} has a different revision for version ${first.version} in this workspace${extra}. No records were changed. Compare existing and proposed records to resolve.`;
  }
  const labelMap: Record<ImportConflictKind, string> = {
    'node-revision': 'node revision',
    'glossary-revision': 'glossary revision',
    source: 'source',
    review: 'review',
    'taxonomy-proposal-revision': 'taxonomy proposal revision',
    'legacy-alias': 'legacy alias',
    'node-branch': 'node',
    'glossary-branch': 'glossary term',
    'taxonomy-proposal-branch': 'taxonomy proposal',
    'dependent-reference': 'dependent reference',
    'citation-context': 'citation context',
  };
  const shortId = first.incomingRevisionId ?? first.entityId;
  return `Import conflict: ${labelMap[first.kind]} ${first.displayName} (${shortId}) has different content in this workspace${extra}. No records were changed. Compare existing and proposed records to resolve.`;
}

function parseIncomingArchive(text: string, maxBytes: number): { incoming: Vault; migrated: boolean } {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Choose a non-empty Human Vault JSON backup.');
  if (measureUtf8Bytes(text) > maxBytes) {
    throw new Error(`This backup exceeds the ${Math.round(maxBytes / (1024 * 1024))} MiB import limit. Use the Bounded Large-Archive / Multipart Recovery route for archives above ${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} MiB; media files should be stored separately.`);
  }

  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { throw new Error('The selected file is not valid JSON. Choose an unmodified .json backup exported by Human Vault.'); }
  if (!isObject(parsed)) throw new Error('Expected a Human Vault backup object with nodes and glossary records.');

  let candidate: unknown = parsed;
  let migrated = false;
  if ('format' in parsed) {
    if (parsed.format === 'human-vault-publication') {
      throw new Error('This file is a FAIR publication package, not a workspace backup. Publication exports omit full history and private fields and cannot be imported as a workspace backup.');
    }
    if (parsed.format !== 'human-vault-backup' || parsed.backupVersion !== 2) {
      throw new Error('Unsupported backup format or version. Use a Human Vault version 2 backup or a supported legacy export.');
    }
    candidate = parsed.vault;
    if (!isObject(candidate) || candidate.schemaVersion !== SCHEMA_VERSION) {
      throw new Error('The backup does not contain a supported version 2 workspace.');
    }
  } else if ('schemaVersion' in parsed) {
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      throw new Error(`Unsupported workspace schema version ${String(parsed.schemaVersion)}. This application supports version ${SCHEMA_VERSION}.`);
    }
  } else {
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.glossary)) {
      throw new Error('This file is not a supported backup: nodes and glossary arrays are required.');
    }
    try { candidate = migrateLegacy(parsed); }
    catch (error) { throw new Error(`Legacy import failed: ${error instanceof Error ? error.message : 'invalid legacy records'}`, { cause: error }); }
    migrated = true;
  }

  const incomingDiagnostics = validateVault(candidate);
  if (incomingDiagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(incomingDiagnostics, 'import this backup');
  return { incoming: candidate as Vault, migrated };
}

export function createImportSession(text: string, options?: { maxBytes?: number }): ImportSession {
  const maxBytes = options?.maxBytes ?? MAX_IMPORT_BYTES;
  const { incoming, migrated } = parseIncomingArchive(text, maxBytes);
  return {
    sessionId: `sess-${sha256Hex(text).slice(0, 16)}`,
    incoming,
    migrated,
    byteLength: measureUtf8Bytes(text),
  };
}

function buildPreReconciledIndex(current: Vault, incoming: Vault): {
  alreadyCopiedSources: Map<string, string>;
  alreadyReconciledNodeKeys: Set<string>;
  alreadyReconciledGlossaryKeys: Set<string>;
  alreadyReconciledTaxKeys: Set<string>;
  reconciledNodeVersionMap: Map<string, number>;
  reconciledGlossaryVersionMap: Map<string, number>;
} {
  const alreadyCopiedSources = new Map<string, string>();
  const existingSources = new Map(current.sources.map(s => [s.id, s]));
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src)) continue;
    const matchCopy = current.sources.find(c => c.id !== src.id && normalizedSourceMatch(c, src));
    if (matchCopy) alreadyCopiedSources.set(src.id, matchCopy.id);
  }

  const alreadyReconciledGlossaryKeys = new Set<string>();
  const reconciledGlossaryVersionMap = new Map<string, number>();
  const currentGlossaryById = new Map<string, GlossaryEntry[]>();
  for (const g of current.glossary) {
    const list = currentGlossaryById.get(g.id) ?? [];
    list.push(g);
    currentGlossaryById.set(g.id, list);
  }
  const curGlossaryByRev = new Map(current.glossary.map(g => [g.revisionId, g]));
  const curGlossaryByIdVer = new Map(current.glossary.map(g => [`${g.id}@${g.version}`, g]));
  for (const incG of incoming.glossary) {
    const revMatch = curGlossaryByRev.get(incG.revisionId);
    const branchMatch = curGlossaryByIdVer.get(`${incG.id}@${incG.version}`);
    if ((revMatch && !sameRecord(revMatch, incG)) || (!revMatch && branchMatch)) {
      const candidates = (currentGlossaryById.get(incG.id) ?? []).filter(c => c.version > (revMatch ?? branchMatch)!.version);
      const adopted = candidates.find(c => normalizedVersionedMatch(c, incG, g => remapGlossarySources(g, alreadyCopiedSources).record));
      if (adopted) {
        if (revMatch) alreadyReconciledGlossaryKeys.add(`rev:${incG.revisionId}`);
        else alreadyReconciledGlossaryKeys.add(`branch:${incG.id}@${incG.version}:${incG.revisionId}`);
        reconciledGlossaryVersionMap.set(`${incG.id}@${incG.version}`, adopted.version);
      }
    }
  }

  const alreadyReconciledNodeKeys = new Set<string>();
  const reconciledNodeVersionMap = new Map<string, number>();
  const currentNodesById = new Map<string, VaultNode[]>();
  for (const n of current.nodes) {
    const list = currentNodesById.get(n.id) ?? [];
    list.push(n);
    currentNodesById.set(n.id, list);
  }
  const curNodeByRev = new Map(current.nodes.map(n => [n.revisionId, n]));
  const curNodeByIdVer = new Map(current.nodes.map(n => [`${n.id}@${n.version}`, n]));
  for (const incN of incoming.nodes) {
    const revMatch = curNodeByRev.get(incN.revisionId);
    const branchMatch = curNodeByIdVer.get(`${incN.id}@${incN.version}`);
    if ((revMatch && !sameRecord(revMatch, incN)) || (!revMatch && branchMatch)) {
      const candidates = (currentNodesById.get(incN.id) ?? []).filter(c => c.version > (revMatch ?? branchMatch)!.version);
      const adopted = candidates.find(c => normalizedVersionedMatch(c, incN, n => remapNodeSources(n, alreadyCopiedSources).record));
      if (adopted) {
        if (revMatch) alreadyReconciledNodeKeys.add(`rev:${incN.revisionId}`);
        else alreadyReconciledNodeKeys.add(`branch:${incN.id}@${incN.version}:${incN.revisionId}`);
        reconciledNodeVersionMap.set(`${incN.id}@${incN.version}`, adopted.version);
      }
    }
  }

  const alreadyReconciledTaxKeys = new Set<string>();
  const currentTaxById = new Map<string, TaxonomyProposal[]>();
  for (const t of current.taxonomyProposals ?? []) {
    const list = currentTaxById.get(t.id) ?? [];
    list.push(t);
    currentTaxById.set(t.id, list);
  }
  const curTaxByRev = new Map((current.taxonomyProposals ?? []).map(t => [t.revisionId, t]));
  const curTaxByIdVer = new Map((current.taxonomyProposals ?? []).map(t => [`${t.id}@${t.version}`, t]));
  for (const incT of incoming.taxonomyProposals ?? []) {
    const revMatch = curTaxByRev.get(incT.revisionId);
    const branchMatch = curTaxByIdVer.get(`${incT.id}@${incT.version}`);
    if ((revMatch && !sameRecord(revMatch, incT)) || (!revMatch && branchMatch)) {
      const candidates = (currentTaxById.get(incT.id) ?? []).filter(c => c.version > (revMatch ?? branchMatch)!.version);
      const adopted = candidates.find(c => normalizedVersionedMatch(c, incT, x => x));
      if (adopted) {
        if (revMatch) alreadyReconciledTaxKeys.add(`rev:${incT.revisionId}`);
        else alreadyReconciledTaxKeys.add(`branch:${incT.id}@${incT.version}:${incT.revisionId}`);
      }
    }
  }

  return {
    alreadyCopiedSources,
    alreadyReconciledNodeKeys,
    alreadyReconciledGlossaryKeys,
    alreadyReconciledTaxKeys,
    reconciledNodeVersionMap,
    reconciledGlossaryVersionMap,
  };
}

export function previewImportSession(
  session: ImportSession,
  current: Vault,
  resolutions?: ConflictResolutionMap,
): ImportPreview {
  const currentDiagnostics = validateVault(current);
  if (currentDiagnostics.some(item => item.severity === 'error')) {
    throw new VaultValidationError(currentDiagnostics, 'merge into an invalid workspace');
  }

  const { incoming, migrated, sessionId } = session;
  const preReconciled = buildPreReconciledIndex(current, incoming);

  // Detect primary collection conflicts (excluding already-reconciled records).
  const nodeConflicts = detectVersionedConflicts({
    current: current.nodes,
    incoming: incoming.nodes,
    entityType: 'node',
    keyPrefix: 'node',
    label: 'node',
    resolutions,
    alreadyReconciledKeys: preReconciled.alreadyReconciledNodeKeys,
    getTitle: n => n.title || 'Untitled node',
    getDisplayName: (e, inc) => `${e.id} · ${e.title || inc.title || 'Untitled node'} (v${inc.version})`,
    getMeta: n => ({ author: n.author, createdAt: n.createdAt, changeNote: n.changeNote, version: n.version, state: n.archived ? 'archived' : 'active' }),
    getDiffs: diffNodes,
    getTargetNodeId: e => e.id,
  });

  const collidingNodeRevs = new Set(nodeConflicts.map(c => c.incomingRevisionId).filter((id): id is string => Boolean(id)));

  const glossaryConflicts = detectVersionedConflicts({
    current: current.glossary,
    incoming: incoming.glossary,
    entityType: 'glossary',
    keyPrefix: 'glossary',
    label: 'glossary term',
    resolutions,
    alreadyReconciledKeys: preReconciled.alreadyReconciledGlossaryKeys,
    getTitle: g => g.name || 'Unnamed term',
    getDisplayName: (e, inc) => `${e.id} · ${e.name || inc.name || 'Unnamed term'} (v${inc.version})`,
    getMeta: g => ({ author: g.reviewedBy || g.definition.contributor, createdAt: g.createdAt, changeNote: g.changeNote, version: g.version, state: g.archived ? `${g.state} · archived` : g.state }),
    getDiffs: diffGlossary,
  });

  const sourceConflicts: ImportConflict[] = [];
  const existingSources = new Map(current.sources.map(s => [s.id, s]));
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src) || preReconciled.alreadyCopiedSources.has(src.id)) continue;
    sourceConflicts.push({
      key: `source:${src.id}`,
      kind: 'source',
      entityType: 'source',
      entityId: src.id,
      title: existing.title || src.title || src.id,
      displayName: `${src.id} · ${existing.title || src.title || 'Untitled source'}`,
      reason: `Source identifier "${src.id}" already exists in this workspace with different bibliographic fields. Existing claims remain bound to the existing source record.`,
      existingMeta: { author: existing.authors, createdAt: existing.accessedAt, changeNote: existing.locator, state: existing.rights },
      incomingMeta: { author: src.authors, createdAt: src.accessedAt, changeNote: src.locator, state: src.rights },
      diffs: diffSources(existing, src),
      allowedResolutions: ['keep-existing', 'import-as-copy'],
    });
  }

  const nodeIdByRev = new Map<string, string>();
  for (const n of [...incoming.nodes, ...current.nodes]) nodeIdByRev.set(n.revisionId, n.id);

  const reviewConflicts: ImportConflict[] = [];
  const existingReviews = new Map(current.reviews.map(r => [r.id, r]));
  for (const rev of incoming.reviews) {
    const existing = existingReviews.get(rev.id);
    if (!existing || sameRecord(existing, rev)) continue;
    const targetCollided = collidingNodeRevs.has(rev.revisionId);
    const targetNodeId = nodeIdByRev.get(rev.revisionId);
    reviewConflicts.push({
      key: `review:${rev.id}`,
      kind: 'review',
      entityType: 'review',
      entityId: rev.id,
      title: `${rev.kind} review (${rev.reviewer || rev.id})`,
      displayName: `${rev.id} · ${rev.reviewer || 'Reviewer'} (${rev.outcome})${targetNodeId ? ` on ${targetNodeId}` : ''}`,
      targetNodeId,
      incomingRevisionId: rev.revisionId,
      reason: targetCollided
        ? `Review "${rev.id}" collides with an existing review record and targets a conflicting node revision, so only keeping the existing record is safe.`
        : `Review identifier "${rev.id}" already exists in this workspace with different attestation fields.`,
      existingMeta: { author: existing.reviewer, createdAt: existing.createdAt, changeNote: existing.notes, state: `${existing.kind} · ${existing.outcome}` },
      incomingMeta: { author: rev.reviewer, createdAt: rev.createdAt, changeNote: rev.notes, state: `${rev.kind} · ${rev.outcome}` },
      diffs: diffReviews(existing, rev),
      allowedResolutions: targetCollided ? ['keep-existing'] : ['keep-existing', 'import-as-copy'],
    });
  }

  const taxonomyConflicts = detectVersionedConflicts({
    current: current.taxonomyProposals ?? [],
    incoming: incoming.taxonomyProposals ?? [],
    entityType: 'taxonomy-proposal',
    keyPrefix: 'taxonomy-proposal',
    label: 'taxonomy proposal',
    resolutions,
    alreadyReconciledKeys: preReconciled.alreadyReconciledTaxKeys,
    getTitle: t => t.value || t.id,
    getDisplayName: (e, inc) => `${e.id} · ${e.value || inc.value} (v${inc.version})`,
    getMeta: t => ({ author: t.proposer, createdAt: t.createdAt, changeNote: t.reviewNote || t.rationale, version: t.version, state: t.state }),
    getDiffs: diffTaxonomyProposals,
  });

  // Check alias conflicts (both timestamp diffs on identical mapping and ambiguous legacyId -> multiple canonicalIds).
  const aliasConflicts: ImportConflict[] = [];
  const aliasKey = (a: LegacyAlias) => `${a.kind}:${a.legacyId}->${a.canonicalId}`;
  const existingAliasesByKey = new Map((current.legacyAliases ?? []).map(a => [aliasKey(a), a]));
  const existingCanonicalByLegacy = new Map<string, LegacyAlias[]>();
  for (const a of current.legacyAliases ?? []) {
    const lk = `${a.kind}:${a.legacyId}`;
    const list = existingCanonicalByLegacy.get(lk) ?? [];
    list.push(a);
    existingCanonicalByLegacy.set(lk, list);
  }
  const incomingCanonicalByLegacy = new Map<string, LegacyAlias[]>();
  for (const a of incoming.legacyAliases ?? []) {
    const lk = `${a.kind}:${a.legacyId}`;
    const list = incomingCanonicalByLegacy.get(lk) ?? [];
    list.push(a);
    incomingCanonicalByLegacy.set(lk, list);
  }

  for (const alias of incoming.legacyAliases ?? []) {
    const k = aliasKey(alias);
    const existing = existingAliasesByKey.get(k);
    if (existing && !sameRecord(existing, alias)) {
      aliasConflicts.push({
        key: `legacy-alias:${k}`,
        kind: 'legacy-alias',
        entityType: 'legacy-alias',
        entityId: k,
        title: k,
        displayName: `Legacy alias ${k}`,
        reason: `Legacy migration mapping "${k}" exists with a different timestamp.`,
        existingMeta: { createdAt: existing.migratedAt },
        incomingMeta: { createdAt: alias.migratedAt },
        diffs: diffLegacyAliases(existing, alias),
        allowedResolutions: ['keep-existing'],
      });
      continue;
    }
    const lk = `${alias.kind}:${alias.legacyId}`;
    const existingForLegacy = existingCanonicalByLegacy.get(lk) ?? [];
    const incomingForLegacy = incomingCanonicalByLegacy.get(lk) ?? [];
    const distinctCanonicals = new Set([
      ...existingForLegacy.map(a => a.canonicalId),
      ...incomingForLegacy.map(a => a.canonicalId),
    ]);
    if (distinctCanonicals.size > 1) {
      const existingCanon = existingForLegacy[0]?.canonicalId ?? incomingForLegacy[0].canonicalId;
      if (alias.canonicalId !== existingCanon || incomingForLegacy.length > 1) {
        aliasConflicts.push({
          key: `legacy-alias-ambig:${k}`,
          kind: 'legacy-alias',
          entityType: 'legacy-alias',
          entityId: k,
          title: `${alias.kind}:${alias.legacyId} → ${alias.canonicalId}`,
          displayName: `Ambiguous legacy alias ${alias.kind}:${alias.legacyId} → ${alias.canonicalId}`,
          reason: `Legacy identifier "${alias.legacyId}" (${alias.kind}) maps ambiguously to multiple canonical IDs (${[...distinctCanonicals].join(', ')}). Choose whether to keep the existing mapping or skip this alias.`,
          existingMeta: { createdAt: existingForLegacy[0]?.migratedAt },
          incomingMeta: { createdAt: alias.migratedAt },
          diffs: [{ field: 'Canonical target', existingValue: existingCanon, incomingValue: alias.canonicalId }],
          allowedResolutions: existingForLegacy.length ? ['keep-existing', 'accept-incoming'] : ['skip-record', 'accept-incoming'],
        });
      }
    }
  }

  // Known divergence signature from historical 65-node pack c44c06c -> 51e83fe.
  const knownPackDivergence =
    nodeConflicts.length === 20 && glossaryConflicts.length === 7 && sourceConflicts.length === 4 && taxonomyConflicts.length === 1
      ? {
          title: 'Known historical 65-node reference pack divergence detected',
          description: 'This matches the 32 historical differences between the earlier 65-node pack and the reconciled release. Review carefully; keeping existing records preserves your workspace, and adopting appends new immutable versions without duplicating on retry.',
        }
      : undefined;

  const baseConflicts: ImportConflict[] = [
    ...nodeConflicts,
    ...glossaryConflicts,
    ...sourceConflicts,
    ...reviewConflicts,
    ...taxonomyConflicts,
    ...aliasConflicts,
  ];

  const baseConflictByKey = new Map(baseConflicts.map(c => [c.key, c]));
  const unresolvedBase = baseConflicts.filter(c => {
    const legacyKey = c.kind.endsWith('-branch') ? `${c.kind === 'node-branch' ? 'node' : c.kind === 'glossary-branch' ? 'glossary' : 'taxonomy-proposal'}-branch:${c.entityId}@${c.version}` : undefined;
    const revFallbackKey = c.kind.endsWith('-branch') && c.incomingRevisionId
      ? `${c.kind === 'node-branch' ? 'node' : c.kind === 'glossary-branch' ? 'glossary' : 'taxonomy-proposal'}-rev:${c.incomingRevisionId}`
      : undefined;
    const chosen = resolveAction(resolutions, c.key, legacyKey) ?? (revFallbackKey ? resolutions?.[revFallbackKey] : undefined);
    return !chosen || !c.allowedResolutions.includes(chosen);
  });

  if (unresolvedBase.length > 0) {
    throw new ImportConflictError(formatConflictErrorMessage(unresolvedBase), baseConflicts, incoming, migrated, knownPackDivergence);
  }

  const resolvedMap: ConflictResolutionMap = resolutions ?? {};
  const appliedResolutions: AppliedConflictResolution[] = [];

  // Pass 1: Merge Sources (allocating deterministic copy IDs if copied, or reusing already-copied sources).
  const sourceIdRemap = new Map<string, string>(preReconciled.alreadyCopiedSources);
  const keptCollidingSourceIds = new Map<string, { existing: SourceRecord; incoming: SourceRecord }>();
  const mergedSources: SourceRecord[] = [...current.sources];
  const usedSourceIds = new Set([...current.sources.map(s => s.id), ...incoming.sources.map(s => s.id)]);

  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing) {
      mergedSources.push(structuredClone(src));
      continue;
    }
    if (sameRecord(existing, src) || preReconciled.alreadyCopiedSources.has(src.id)) continue;
    const key = `source:${src.id}`;
    const conflict = baseConflictByKey.get(key)!;
    const action = resolvedMap[key];
    if (action === 'keep-existing') {
      keptCollidingSourceIds.set(src.id, { existing, incoming: src });
      appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing source "${src.id}"` });
      continue;
    }
    let counter = 1;
    let copyId = `${src.id}-import-${counter}`;
    while (usedSourceIds.has(copyId)) {
      counter += 1;
      copyId = `${src.id}-import-${counter}`;
    }
    usedSourceIds.add(copyId);
    mergedSources.push({ ...structuredClone(src), id: copyId });
    sourceIdRemap.set(src.id, copyId);
    appliedResolutions.push({ conflict, action, resultingLabel: `Imported copy as "${copyId}"` });
  }

  // Pass 2A: Determine incoming node mapping & skipped node revisions before finalizing pin rewrites.
  type IncomingNodeAction =
    | { status: 'identical'; destVersion: number; destRevisionId: string; rec: VaultNode }
    | { status: 'skipped'; conflict?: ImportConflict; existingVersion: number; existingRevisionId: string; rec: VaultNode }
    | { status: 'import'; destVersion: number; destRevisionId: string; conflict?: ImportConflict; conflictAction?: ConflictResolutionAction; rec: VaultNode; renumbered: boolean; remappedSource: boolean };

  const curNodeByRev = new Map(current.nodes.map(n => [n.revisionId, n]));
  const curNodeByIdVer = new Map(current.nodes.map(n => [`${n.id}@${n.version}`, n]));
  const curNodesById = new Map<string, VaultNode[]>();
  for (const n of current.nodes) {
    const list = curNodesById.get(n.id) ?? [];
    list.push(n);
    curNodesById.set(n.id, list);
  }
  const incNodesById = new Map<string, VaultNode[]>();
  for (const n of incoming.nodes) {
    const list = incNodesById.get(n.id) ?? [];
    list.push(n);
    incNodesById.set(n.id, list);
  }

  const nodePlanByIncRev = new Map<string, IncomingNodeAction>();
  const nodePlanByIdVer = new Map<string, IncomingNodeAction>();

  for (const [id, incList] of incNodesById) {
    const curList = (curNodesById.get(id) ?? []).slice().sort((a, b) => a.version - b.version);
    let maxVersion = curList.length ? curList[curList.length - 1].version : 0;
    const sortedInc = [...incList].sort((a, b) => a.version - b.version);

    for (const rec of sortedInc) {
      const revMatch = curNodeByRev.get(rec.revisionId);
      const idVerKey = `${rec.id}@${rec.version}`;
      if (revMatch) {
        if (sameRecord(revMatch, rec)) {
          const plan: IncomingNodeAction = { status: 'identical', destVersion: revMatch.version, destRevisionId: revMatch.revisionId, rec };
          nodePlanByIncRev.set(rec.revisionId, plan);
          nodePlanByIdVer.set(idVerKey, plan);
          continue;
        }
        if (preReconciled.alreadyReconciledNodeKeys.has(`rev:${rec.revisionId}`)) {
          const adoptedVer = preReconciled.reconciledNodeVersionMap.get(idVerKey)!;
          const adoptedRec = curNodeByIdVer.get(`${rec.id}@${adoptedVer}`)!;
          const plan: IncomingNodeAction = { status: 'identical', destVersion: adoptedVer, destRevisionId: adoptedRec.revisionId, rec };
          nodePlanByIncRev.set(rec.revisionId, plan);
          nodePlanByIdVer.set(idVerKey, plan);
          continue;
        }
        const key = `node-rev:${rec.revisionId}`;
        const conflict = baseConflictByKey.get(key)!;
        const action = resolvedMap[key];
        if (action === 'keep-existing') {
          const plan: IncomingNodeAction = { status: 'skipped', conflict, existingVersion: revMatch.version, existingRevisionId: revMatch.revisionId, rec };
          nodePlanByIncRev.set(rec.revisionId, plan);
          nodePlanByIdVer.set(idVerKey, plan);
          continue;
        }
        const destVersion = ++maxVersion;
        const destRevisionId = detSessionUuid(sessionId, `node:${rec.id}:rev:${rec.revisionId}:v${destVersion}`);
        const plan: IncomingNodeAction = { status: 'import', destVersion, destRevisionId, conflict, conflictAction: action, rec, renumbered: true, remappedSource: false };
        nodePlanByIncRev.set(rec.revisionId, plan);
        nodePlanByIdVer.set(idVerKey, plan);
        continue;
      }

      const branchMatch = curNodeByIdVer.get(idVerKey);
      if (branchMatch) {
        if (preReconciled.alreadyReconciledNodeKeys.has(`branch:${idVerKey}:${rec.revisionId}`)) {
          const adoptedVer = preReconciled.reconciledNodeVersionMap.get(idVerKey)!;
          const adoptedRec = curNodeByIdVer.get(`${rec.id}@${adoptedVer}`)!;
          const plan: IncomingNodeAction = { status: 'identical', destVersion: adoptedVer, destRevisionId: adoptedRec.revisionId, rec };
          nodePlanByIncRev.set(rec.revisionId, plan);
          nodePlanByIdVer.set(idVerKey, plan);
          continue;
        }
        const stableKey = `node-branch:${idVerKey}`;
        const legacyKey = `node-branch:${idVerKey}:${rec.revisionId}`;
        const revFallbackKey = `node-rev:${rec.revisionId}`;
        const conflict = baseConflictByKey.get(legacyKey)!;
        const action = (resolveAction(resolvedMap, legacyKey, stableKey) ?? resolvedMap[revFallbackKey])!;
        if (action === 'keep-existing') {
          const plan: IncomingNodeAction = { status: 'skipped', conflict, existingVersion: branchMatch.version, existingRevisionId: branchMatch.revisionId, rec };
          nodePlanByIncRev.set(rec.revisionId, plan);
          nodePlanByIdVer.set(idVerKey, plan);
          continue;
        }
        const destVersion = ++maxVersion;
        const destRevisionId = detSessionUuid(sessionId, `node:${rec.id}:branch:${rec.revisionId}:v${destVersion}`);
        const plan: IncomingNodeAction = { status: 'import', destVersion, destRevisionId, conflict, conflictAction: action, rec, renumbered: true, remappedSource: false };
        nodePlanByIncRev.set(rec.revisionId, plan);
        nodePlanByIdVer.set(idVerKey, plan);
        continue;
      }

      const needsRenumber = rec.version !== maxVersion + 1;
      const destVersion = needsRenumber ? ++maxVersion : (maxVersion = rec.version);
      const destRevisionId = needsRenumber ? detSessionUuid(sessionId, `node:${rec.id}:new:${rec.revisionId}:v${destVersion}`) : rec.revisionId;
      const plan: IncomingNodeAction = { status: 'import', destVersion, destRevisionId, rec, renumbered: needsRenumber, remappedSource: false };
      nodePlanByIncRev.set(rec.revisionId, plan);
      nodePlanByIdVer.set(idVerKey, plan);
    }
  }

  // Pass 2B: Detect secondary reference / citation ambiguities caused by keep-existing decisions, iteratively until fixed point!
  const secondaryConflicts: ImportConflict[] = [];
  const addedSecondaryKeys = new Set<string>();
  const contextWarnings: string[] = [];

  const curLatestNodes = new Map(latestNodes(current, true).map(n => [n.id, n]));
  const incLatestNodes = new Map(latestNodes(incoming, true).map(n => [n.id, n]));

  // Check citation context conflicts on imported nodes & glossary entries when a conflicting source was kept existing.
  const incomingImportedGlossaryForCiteCheck = incoming.glossary.filter(g => {
    const revMatch = current.glossary.find(cg => cg.revisionId === g.revisionId);
    if (revMatch && sameRecord(revMatch, g)) return false;
    if (preReconciled.alreadyReconciledGlossaryKeys.has(`rev:${g.revisionId}`)) return false;
    if (revMatch) return resolvedMap[`glossary-rev:${g.revisionId}`] !== 'keep-existing';
    const bm = current.glossary.find(cg => cg.id === g.id && cg.version === g.version);
    if (preReconciled.alreadyReconciledGlossaryKeys.has(`branch:${g.id}@${g.version}:${g.revisionId}`)) return false;
    if (bm) return resolveAction(resolvedMap, `glossary-branch:${g.id}@${g.version}:${g.revisionId}`, `glossary-branch:${g.id}@${g.version}`) !== 'keep-existing';
    return true;
  });

  const skippedGlossaryRevs = new Set<string>();
  for (const g of incomingImportedGlossaryForCiteCheck) {
    for (const sid of glossaryCitedSources(g)) {
      const kept = keptCollidingSourceIds.get(sid);
      if (!kept) continue;
      const key = `cite-context:glossary:${g.id}@${g.version}:${g.revisionId}->${sid}`;
      if (!addedSecondaryKeys.has(key)) {
        addedSecondaryKeys.add(key);
        secondaryConflicts.push({
          key,
          kind: 'citation-context',
          entityType: 'glossary',
          entityId: g.id,
          title: `${g.name || g.id} cites modified source ${sid}`,
          displayName: `${g.id} v${g.version} cites kept source ${sid}`,
          existingRevisionId: g.revisionId,
          incomingRevisionId: g.revisionId,
          version: g.version,
          reason: `You chose to keep the existing local source "${sid}", which differs from the source cited by incoming glossary term ${g.id} v${g.version}. Rebinding changes the citation meaning; choose whether to rebind to the local source or skip importing this glossary revision.`,
          existingMeta: { author: kept.existing.authors, createdAt: kept.existing.accessedAt, changeNote: kept.existing.locator, state: kept.existing.rights },
          incomingMeta: { author: kept.incoming.authors, createdAt: kept.incoming.accessedAt, changeNote: kept.incoming.locator, state: kept.incoming.rights },
          diffs: diffSources(kept.existing, kept.incoming),
          allowedResolutions: ['rebind-to-existing', 'skip-record'],
        });
      }
      if (resolvedMap[key] === 'skip-record') skippedGlossaryRevs.add(g.revisionId);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const [incRev, plan] of nodePlanByIncRev) {
      if (plan.status !== 'import') continue;
      const node = plan.rec;

      for (const sid of nodeCitedSources(node)) {
        const kept = keptCollidingSourceIds.get(sid);
        if (!kept) continue;
        const key = `cite-context:node:${node.id}@${node.version}:${incRev}->${sid}`;
        if (!addedSecondaryKeys.has(key)) {
          addedSecondaryKeys.add(key);
          secondaryConflicts.push({
            key,
            kind: 'citation-context',
            entityType: 'node',
            entityId: node.id,
            targetNodeId: node.id,
            title: `${node.title || node.id} cites modified source ${sid}`,
            displayName: `${node.id} · ${node.title || 'Untitled'} (v${node.version}) cites kept source ${sid}`,
            existingRevisionId: incRev,
            incomingRevisionId: incRev,
            version: node.version,
            reason: `You chose to keep existing source "${sid}", which differs from the incoming source cited by ${node.id} v${node.version}. Choose whether to bind this node's citations to the existing source or skip importing this revision.`,
            existingMeta: { author: kept.existing.authors, createdAt: kept.existing.accessedAt, changeNote: kept.existing.locator, state: kept.existing.rights },
            incomingMeta: { author: kept.incoming.authors, createdAt: kept.incoming.accessedAt, changeNote: kept.incoming.locator, state: kept.incoming.rights },
            diffs: diffSources(kept.existing, kept.incoming),
            allowedResolutions: ['rebind-to-existing', 'skip-record'],
          });
        }
        if (resolvedMap[key] === 'skip-record') {
          nodePlanByIncRev.set(incRev, { status: 'skipped', existingVersion: node.version, existingRevisionId: '', rec: node });
          nodePlanByIdVer.set(`${node.id}@${node.version}`, { status: 'skipped', existingVersion: node.version, existingRevisionId: '', rec: node });
          changed = true;
          break;
        }
      }
      if (nodePlanByIncRev.get(incRev)?.status !== 'import') continue;

      for (const dep of node.dependencies) {
        if (dep.version === null) continue;
        const targetKey = `${dep.nodeId}@${dep.version}`;
        const targetPlan = nodePlanByIdVer.get(targetKey);
        if (!targetPlan || targetPlan.status !== 'skipped') continue;
        const depConflictKey = `dep-ref:${node.id}@${node.version}:${incRev}->${targetKey}`;
        if (!addedSecondaryKeys.has(depConflictKey)) {
          addedSecondaryKeys.add(depConflictKey);
          const localTarget = curNodeByIdVer.get(targetKey);
          const canRebind = Boolean(localTarget);
          secondaryConflicts.push({
            key: depConflictKey,
            kind: 'dependent-reference',
            entityType: 'node',
            entityId: node.id,
            targetNodeId: node.id,
            title: `${node.title || node.id} pins skipped ${dep.nodeId} v${dep.version}`,
            displayName: `${node.id} · ${node.title || 'Untitled'} (v${node.version}) pins ${dep.nodeId} v${dep.version}`,
            existingRevisionId: targetPlan.existingRevisionId || undefined,
            incomingRevisionId: incRev,
            version: node.version,
            reason: canRebind
              ? `Incoming ${node.id} v${node.version} pins ${dep.nodeId} v${dep.version} (${dep.type}), but the incoming ${dep.nodeId} v${dep.version} was skipped in favor of the different local v${dep.version}. Choose whether to skip ${node.id} or explicitly bind its pin to local ${dep.nodeId} v${dep.version}.`
              : `Incoming ${node.id} v${node.version} pins ${dep.nodeId} v${dep.version} (${dep.type}), which was skipped and has no local v${dep.version} target. This dependent revision must be skipped.`,
            existingMeta: localTarget ? { author: localTarget.author, createdAt: localTarget.createdAt, changeNote: localTarget.changeNote, version: localTarget.version } : {},
            incomingMeta: { author: targetPlan.rec.author, createdAt: targetPlan.rec.createdAt, changeNote: targetPlan.rec.changeNote, version: targetPlan.rec.version },
            diffs: localTarget ? diffNodes(localTarget, targetPlan.rec) : [],
            allowedResolutions: canRebind ? ['skip-record', 'rebind-to-existing'] : ['skip-record'],
          });
        }
        if (resolvedMap[depConflictKey] === 'skip-record') {
          nodePlanByIncRev.set(incRev, { status: 'skipped', existingVersion: node.version, existingRevisionId: '', rec: node });
          nodePlanByIdVer.set(`${node.id}@${node.version}`, { status: 'skipped', existingVersion: node.version, existingRevisionId: '', rec: node });
          changed = true;
          break;
        }
      }
    }
  }

  const allConflicts = [...baseConflicts, ...secondaryConflicts];
  const unresolvedAll = allConflicts.filter(c => {
    const legacyKey = c.kind.endsWith('-branch') ? `${c.kind === 'node-branch' ? 'node' : c.kind === 'glossary-branch' ? 'glossary' : 'taxonomy-proposal'}-branch:${c.entityId}@${c.version}` : undefined;
    const revFallbackKey = c.kind.endsWith('-branch') && c.incomingRevisionId
      ? `${c.kind === 'node-branch' ? 'node' : c.kind === 'glossary-branch' ? 'glossary' : 'taxonomy-proposal'}-rev:${c.incomingRevisionId}`
      : undefined;
    const chosen = resolveAction(resolvedMap, c.key, legacyKey) ?? (revFallbackKey ? resolvedMap[revFallbackKey] : undefined);
    return !chosen || !c.allowedResolutions.includes(chosen);
  });

  if (unresolvedAll.length > 0) {
    throw new ImportConflictError(formatConflictErrorMessage(unresolvedAll), allConflicts, incoming, migrated, knownPackDivergence);
  }

  // Re-compact allocated destVersions for nodes whose earlier incoming revisions were skipped due to secondary conflicts.
  const finalNodePlanByIncRev = new Map<string, IncomingNodeAction>();
  const finalNodePlanByIdVer = new Map<string, IncomingNodeAction>();
  for (const [id, incList] of incNodesById) {
    const curList = (curNodesById.get(id) ?? []).slice().sort((a, b) => a.version - b.version);
    let maxVersion = curList.length ? curList[curList.length - 1].version : 0;
    const sortedInc = [...incList].sort((a, b) => a.version - b.version);
    for (const rec of sortedInc) {
      const priorPlan = nodePlanByIncRev.get(rec.revisionId)!;
      if (priorPlan.status !== 'import') {
        finalNodePlanByIncRev.set(rec.revisionId, priorPlan);
        finalNodePlanByIdVer.set(`${rec.id}@${rec.version}`, priorPlan);
        continue;
      }
      const nextVersion = ++maxVersion;
      const renumbered = nextVersion !== rec.version;
      const destRevisionId = renumbered
        ? detSessionUuid(sessionId, `node:${rec.id}:final:${rec.revisionId}:v${nextVersion}`)
        : rec.revisionId;
      const updatedPlan: IncomingNodeAction = {
        ...priorPlan,
        destVersion: nextVersion,
        destRevisionId,
        renumbered,
      };
      finalNodePlanByIncRev.set(rec.revisionId, updatedPlan);
      finalNodePlanByIdVer.set(`${rec.id}@${rec.version}`, updatedPlan);
    }
  }

  // Merge Glossary (Pass 3A)
  const conflictByKey = new Map(allConflicts.map(c => [c.key, c]));
  const mergedGlossary: GlossaryEntry[] = [...current.glossary];
  const curGlossaryByRev = new Map(current.glossary.map(g => [g.revisionId, g]));
  const curGlossaryByIdVer = new Map(current.glossary.map(g => [`${g.id}@${g.version}`, g]));
  const curGlossaryById = new Map<string, GlossaryEntry[]>();
  for (const g of current.glossary) {
    const list = curGlossaryById.get(g.id) ?? [];
    list.push(g);
    curGlossaryById.set(g.id, list);
  }
  const incGlossaryById = new Map<string, GlossaryEntry[]>();
  for (const g of incoming.glossary) {
    const list = incGlossaryById.get(g.id) ?? [];
    list.push(g);
    incGlossaryById.set(g.id, list);
  }

  for (const [id, incList] of incGlossaryById) {
    const curList = (curGlossaryById.get(id) ?? []).slice().sort((a, b) => a.version - b.version);
    let maxVersion = curList.length ? curList[curList.length - 1].version : 0;
    let maxTimeMs = curList.length ? Date.parse(curList[curList.length - 1].createdAt) : 0;
    const sortedInc = [...incList].sort((a, b) => a.version - b.version);

    for (const rec of sortedInc) {
      if (skippedGlossaryRevs.has(rec.revisionId)) {
        for (const sid of glossaryCitedSources(rec)) {
          const ck = `cite-context:glossary:${rec.id}@${rec.version}:${rec.revisionId}->${sid}`;
          const c = conflictByKey.get(ck);
          if (c && resolvedMap[ck] === 'skip-record') {
            appliedResolutions.push({ conflict: c, action: 'skip-record', resultingLabel: `Skipped glossary ${rec.id} v${rec.version}` });
          }
        }
        continue;
      }

      const revMatch = curGlossaryByRev.get(rec.revisionId);
      const idVerKey = `${rec.id}@${rec.version}`;
      const branchMatch = curGlossaryByIdVer.get(idVerKey);

      if (revMatch && (sameRecord(revMatch, rec) || preReconciled.alreadyReconciledGlossaryKeys.has(`rev:${rec.revisionId}`))) continue;
      if (!revMatch && branchMatch && preReconciled.alreadyReconciledGlossaryKeys.has(`branch:${idVerKey}:${rec.revisionId}`)) continue;

      let conflict: ImportConflict | undefined;
      let action: ConflictResolutionAction | undefined;
      if (revMatch) {
        const key = `glossary-rev:${rec.revisionId}`;
        conflict = conflictByKey.get(key)!;
        action = resolvedMap[key];
      } else if (branchMatch) {
        const legacyKey = `glossary-branch:${idVerKey}:${rec.revisionId}`;
        const stableKey = `glossary-branch:${idVerKey}`;
        conflict = conflictByKey.get(legacyKey)!;
        action = resolveAction(resolvedMap, legacyKey, stableKey)!;
      }

      if (action === 'keep-existing' && conflict) {
        appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${id} v${(revMatch ?? branchMatch)!.version}` });
        continue;
      }

      const remapped = remapGlossarySources(structuredClone(rec), sourceIdRemap);
      let reboundSource = false;
      for (const sid of glossaryCitedSources(rec)) {
        const ck = `cite-context:glossary:${rec.id}@${rec.version}:${rec.revisionId}->${sid}`;
        const citeC = conflictByKey.get(ck);
        if (citeC && resolvedMap[ck] === 'rebind-to-existing') {
          reboundSource = true;
          appliedResolutions.push({ conflict: citeC, action: 'rebind-to-existing', resultingLabel: `Bound ${rec.id} citations to existing source "${sid}"` });
        }
      }

      const reconciled = (remapped.changed || reboundSource) ? reconcileGlossaryAiAcceptance(rec, remapped.record) : remapped.record;
      const recTimeMs = Date.parse(reconciled.createdAt);
      const needsReversion = Boolean(conflict) || reconciled.version !== maxVersion + 1 || recTimeMs < maxTimeMs || remapped.changed || reboundSource;
      if (!needsReversion) {
        maxVersion = reconciled.version;
        maxTimeMs = Number.isFinite(recTimeMs) ? recTimeMs : maxTimeMs;
        mergedGlossary.push(reconciled);
      } else {
        const nextVer = ++maxVersion;
        const createdAt = nextTimestampIso(reconciled.createdAt, maxTimeMs);
        maxTimeMs = Date.parse(createdAt);
        let note = reconciled.changeNote;
        if (conflict) note = appendConflictNote(note, rec.version, nextVer);
        if (reboundSource) note = appendRebindNote(note, 'Bound citations to existing local source');
        const newRevId = detSessionUuid(sessionId, `glossary:${id}:${rec.revisionId}:v${nextVer}`);
        mergedGlossary.push({ ...reconciled, revisionId: newRevId, version: nextVer, createdAt, changeNote: note });
        if (conflict && action) {
          appliedResolutions.push({ conflict, action, resultingLabel: `Adopted proposed ${id} as v${nextVer}` });
        }
      }
    }
  }

  // Merge Nodes with pin rewrites & freshness of revisionId on rewritten nodes (Pass 3B)
  const mergedNodes: VaultNode[] = [...current.nodes];
  const skippedOrRewrittenIncomingRevs = new Set<string>();
  const sourceChangedOnIncomingRevs = new Set<string>();

  for (const [id, incList] of incNodesById) {
    const curList = (curNodesById.get(id) ?? []).slice().sort((a, b) => a.version - b.version);
    let maxTimeMs = curList.length ? Date.parse(curList[curList.length - 1].createdAt) : 0;
    const sortedInc = [...incList].sort((a, b) => a.version - b.version);

    for (const rec of sortedInc) {
      const plan = finalNodePlanByIncRev.get(rec.revisionId)!;
      if (plan.status === 'identical') continue;
      if (plan.status === 'skipped') {
        skippedOrRewrittenIncomingRevs.add(rec.revisionId);
        if (plan.conflict && resolvedMap[plan.conflict.key] === 'keep-existing') {
          appliedResolutions.push({ conflict: plan.conflict, action: 'keep-existing', resultingLabel: `Kept existing ${id} v${plan.existingVersion}` });
        } else if (plan.conflict) {
          const legacyKey = `node-branch:${rec.id}@${rec.version}`;
          const act = resolveAction(resolvedMap, plan.conflict.key, legacyKey);
          if (act === 'keep-existing') appliedResolutions.push({ conflict: plan.conflict, action: act, resultingLabel: `Kept existing ${id} v${plan.existingVersion}` });
        }
        // Record any secondary skip resolution labels.
        for (const dep of rec.dependencies) {
          if (dep.version !== null) {
            const dk = `dep-ref:${rec.id}@${rec.version}:${rec.revisionId}->${dep.nodeId}@${dep.version}`;
            const dc = conflictByKey.get(dk);
            if (dc && resolvedMap[dk] === 'skip-record') appliedResolutions.push({ conflict: dc, action: 'skip-record', resultingLabel: `Skipped dependent ${rec.id} v${rec.version}` });
          }
        }
        for (const sid of nodeCitedSources(rec)) {
          const ck = `cite-context:node:${rec.id}@${rec.version}:${rec.revisionId}->${sid}`;
          const cc = conflictByKey.get(ck);
          if (cc && resolvedMap[ck] === 'skip-record') appliedResolutions.push({ conflict: cc, action: 'skip-record', resultingLabel: `Skipped node ${rec.id} v${rec.version}` });
        }
        continue;
      }

      const remappedSources = remapNodeSources(structuredClone(rec), sourceIdRemap);
      let pinRewritten = false;
      let reboundPin = false;
      let reboundSource = false;
      const rebindDetails: string[] = [];

      for (const sid of nodeCitedSources(rec)) {
        const ck = `cite-context:node:${rec.id}@${rec.version}:${rec.revisionId}->${sid}`;
        const cc = conflictByKey.get(ck);
        if (cc && resolvedMap[ck] === 'rebind-to-existing') {
          reboundSource = true;
          sourceChangedOnIncomingRevs.add(rec.revisionId);
          rebindDetails.push(`Bound citation to existing source ${sid}`);
          appliedResolutions.push({ conflict: cc, action: 'rebind-to-existing', resultingLabel: `Bound ${rec.id} citations to existing source "${sid}"` });
        }
      }

      const updatedDeps = remappedSources.record.dependencies.map(dep => {
        if (dep.version === null) {
          const curTarget = curLatestNodes.get(dep.nodeId);
          const incTarget = incLatestNodes.get(dep.nodeId);
          if (curTarget && incTarget && !sameRecord({ ...curTarget, revisionId: '', version: 0, createdAt: '' }, { ...incTarget, revisionId: '', version: 0, createdAt: '' })) {
            contextWarnings.push(`Floating (${dep.type} latest) dependency from ${rec.id} v${plan.destVersion} to ${dep.nodeId} resolves against updated workspace latest v${curTarget.version}.`);
          }
          return dep;
        }

        const targetKey = `${dep.nodeId}@${dep.version}`;
        const targetPlan = finalNodePlanByIdVer.get(targetKey);
        if (!targetPlan) return dep;
        if (targetPlan.status === 'identical' || targetPlan.status === 'import') {
          if (targetPlan.destVersion !== dep.version) {
            pinRewritten = true;
            return { ...dep, version: targetPlan.destVersion };
          }
          return dep;
        }
        // Skipped target with explicit rebind-to-existing decision.
        const dk = `dep-ref:${rec.id}@${rec.version}:${rec.revisionId}->${targetKey}`;
        const dc = conflictByKey.get(dk);
        if (dc && resolvedMap[dk] === 'rebind-to-existing') {
          reboundPin = true;
          rebindDetails.push(`Bound pinned dependency ${dep.nodeId} v${dep.version} to existing workspace revision`);
          appliedResolutions.push({ conflict: dc, action: 'rebind-to-existing', resultingLabel: `Bound ${rec.id} pin to existing ${dep.nodeId} v${dep.version}` });
        }
        return dep;
      });

      const candidateWithDeps: VaultNode = { ...remappedSources.record, dependencies: updatedDeps };
      const reconciledNode = (remappedSources.changed || reboundSource) ? reconcileNodeAiAcceptance(rec, candidateWithDeps) : candidateWithDeps;

      const recTimeMs = Date.parse(reconciledNode.createdAt);
      const contentMutated = remappedSources.changed || pinRewritten || reboundPin || reboundSource;
      const needsNewIdentity = Boolean(plan.conflict) || plan.renumbered || recTimeMs < maxTimeMs || contentMutated;

      if (needsNewIdentity) {
        skippedOrRewrittenIncomingRevs.add(rec.revisionId);
      }

      const finalRevId = needsNewIdentity
        ? (plan.renumbered || plan.conflict ? plan.destRevisionId : detSessionUuid(sessionId, `node:${id}:rewritten:${rec.revisionId}:v${plan.destVersion}`))
        : reconciledNode.revisionId;

      const createdAt = needsNewIdentity ? nextTimestampIso(reconciledNode.createdAt, maxTimeMs) : reconciledNode.createdAt;
      maxTimeMs = Number.isFinite(Date.parse(createdAt)) ? Date.parse(createdAt) : maxTimeMs;

      let changeNote = reconciledNode.changeNote;
      if (plan.conflict) changeNote = appendConflictNote(changeNote, rec.version, plan.destVersion);
      if (rebindDetails.length) changeNote = appendRebindNote(changeNote, rebindDetails.join('; '));

      mergedNodes.push({
        ...reconciledNode,
        revisionId: finalRevId,
        version: plan.destVersion,
        createdAt,
        changeNote,
      });

      if (plan.conflict && plan.conflictAction) {
        appliedResolutions.push({
          conflict: plan.conflict,
          action: plan.conflictAction,
          resultingLabel: `Adopted proposed ${id} as v${plan.destVersion}`,
        });
      }
    }
  }

  // Flag logical glossary context shifts on imported nodes.
  const mergedGlossaryMap = new Map(latestGlossary({ ...current, glossary: mergedGlossary }, true).map(g => [g.id, g]));
  const incGlossaryMap = new Map(latestGlossary(incoming, true).map(g => [g.id, g]));
  for (const [incRev, plan] of finalNodePlanByIncRev) {
    if (plan.status !== 'import') continue;
    const node = plan.rec;
    const gIds = new Set([...node.inputs.map(r => r.glossaryId), ...node.outputs.map(r => r.glossaryId), ...node.tools]);
    for (const gid of gIds) {
      const mTerm = mergedGlossaryMap.get(gid);
      const iTerm = incGlossaryMap.get(gid);
      if (mTerm && iTerm && !sameRecord({ ...mTerm, revisionId: '', version: 0, createdAt: '' }, { ...iTerm, revisionId: '', version: 0, createdAt: '' })) {
        contextWarnings.push(`Glossary context for ${node.id} (${gid} ${mTerm.name}) differs from incoming archive definition.`);
      }
    }
    void incRev;
  }

  // Pass 3C: Merge Reviews strictly against unchanged exact target node revisions.
  const mergedNodeRevs = new Set(mergedNodes.map(n => n.revisionId));
  const mergedReviews: ReviewRecord[] = [...current.reviews];
  const usedReviewIds = new Set([...current.reviews.map(r => r.id), ...incoming.reviews.map(r => r.id)]);
  const extraWarnings: Diagnostic[] = [];
  const skippedReviews: SkippedReviewReport[] = [];

  for (const rev of incoming.reviews) {
    const existing = existingReviews.get(rev.id);
    const targetNodeId = nodeIdByRev.get(rev.revisionId);
    const targetDisqualified = skippedOrRewrittenIncomingRevs.has(rev.revisionId) || sourceChangedOnIncomingRevs.has(rev.revisionId) || !mergedNodeRevs.has(rev.revisionId);

    if (!existing) {
      if (targetDisqualified) {
        const reason = `Target node revision ${rev.revisionId} was kept from the local workspace, re-versioned, or rewritten during merge.`;
        skippedReviews.push({ reviewId: rev.id, reviewer: rev.reviewer || 'unnamed reviewer', kind: rev.kind, outcome: rev.outcome, targetNodeId, targetRevisionId: rev.revisionId, reason });
        extraWarnings.push({
          severity: 'warning',
          path: 'reviews',
          message: `Skipped incoming review "${rev.id}" (${rev.reviewer || 'unnamed reviewer'}) because the targeted node revision changed version or was kept from the local workspace.`,
        });
        continue;
      }
      mergedReviews.push(structuredClone(rev));
      continue;
    }
    if (sameRecord(existing, rev)) continue;
    const key = `review:${rev.id}`;
    const conflict = conflictByKey.get(key)!;
    const action = resolvedMap[key];
    if (action === 'keep-existing') {
      appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing review "${rev.id}"` });
      continue;
    }
    if (targetDisqualified) {
      const reason = `Target node revision ${rev.revisionId} was kept unchanged, re-versioned, or rewritten.`;
      skippedReviews.push({ reviewId: rev.id, reviewer: rev.reviewer || 'unnamed reviewer', kind: rev.kind, outcome: rev.outcome, targetNodeId, targetRevisionId: rev.revisionId, reason });
      extraWarnings.push({
        severity: 'warning',
        path: 'reviews',
        message: `Skipped review "${rev.id}" copy because the target node revision was kept unchanged or re-versioned.`,
      });
      appliedResolutions.push({ conflict, action: 'keep-existing', resultingLabel: 'Skipped copy (target revision changed)' });
      continue;
    }
    let copyCounter = 1;
    let copyId = `review-${detSessionUuid(sessionId, `review-copy:${rev.id}:${copyCounter}`)}`;
    while (usedReviewIds.has(copyId)) {
      copyCounter += 1;
      copyId = `review-${detSessionUuid(sessionId, `review-copy:${rev.id}:${copyCounter}`)}`;
    }
    usedReviewIds.add(copyId);
    mergedReviews.push({ ...structuredClone(rev), id: copyId });
    appliedResolutions.push({ conflict, action, resultingLabel: `Imported review copy "${copyId}"` });
  }

  for (const cw of contextWarnings) {
    extraWarnings.push({ severity: 'warning', path: 'dependencies', message: cw });
  }

  const merged: Vault = {
    ...current,
    nodes: mergedNodes,
    glossary: mergedGlossary,
    sources: mergedSources,
    reviews: mergedReviews,
    // Local layout wins where both backups contain the same node.
    positions: { ...incoming.positions, ...current.positions },
  };

  if (current.taxonomyProposals !== undefined || incoming.taxonomyProposals?.length) {
    const curTax = current.taxonomyProposals ?? [];
    const mergedTax = [...curTax];
    const curTaxByRev = new Map(curTax.map(t => [t.revisionId, t]));
    const curTaxByIdVer = new Map(curTax.map(t => [`${t.id}@${t.version}`, t]));
    const curTaxById = new Map<string, TaxonomyProposal[]>();
    for (const t of curTax) {
      const list = curTaxById.get(t.id) ?? [];
      list.push(t);
      curTaxById.set(t.id, list);
    }
    const incTaxById = new Map<string, TaxonomyProposal[]>();
    for (const t of incoming.taxonomyProposals ?? []) {
      const list = incTaxById.get(t.id) ?? [];
      list.push(t);
      incTaxById.set(t.id, list);
    }
    for (const [tid, incList] of incTaxById) {
      const curList = (curTaxById.get(tid) ?? []).slice().sort((a, b) => a.version - b.version);
      let maxVersion = curList.length ? curList[curList.length - 1].version : 0;
      let maxTimeMs = curList.length ? Date.parse(curList[curList.length - 1].createdAt) : 0;
      const sortedInc = [...incList].sort((a, b) => a.version - b.version);
      for (const rec of sortedInc) {
        const revMatch = curTaxByRev.get(rec.revisionId);
        const idVerKey = `${rec.id}@${rec.version}`;
        const branchMatch = curTaxByIdVer.get(idVerKey);
        if (revMatch && (sameRecord(revMatch, rec) || preReconciled.alreadyReconciledTaxKeys.has(`rev:${rec.revisionId}`))) continue;
        if (!revMatch && branchMatch && preReconciled.alreadyReconciledTaxKeys.has(`branch:${idVerKey}:${rec.revisionId}`)) continue;
        let conflict: ImportConflict | undefined;
        let action: ConflictResolutionAction | undefined;
        if (revMatch) {
          const key = `taxonomy-proposal-rev:${rec.revisionId}`;
          conflict = conflictByKey.get(key)!;
          action = resolvedMap[key];
        } else if (branchMatch) {
          const legacyKey = `taxonomy-proposal-branch:${idVerKey}:${rec.revisionId}`;
          const stableKey = `taxonomy-proposal-branch:${idVerKey}`;
          conflict = conflictByKey.get(legacyKey)!;
          action = resolveAction(resolvedMap, legacyKey, stableKey)!;
        }
        if (action === 'keep-existing' && conflict) {
          appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${tid} v${(revMatch ?? branchMatch)!.version}` });
          continue;
        }
        const recTimeMs = Date.parse(rec.createdAt);
        const needsRev = Boolean(conflict) || rec.version !== maxVersion + 1 || recTimeMs < maxTimeMs;
        if (!needsRev) {
          maxVersion = rec.version;
          maxTimeMs = Number.isFinite(recTimeMs) ? recTimeMs : maxTimeMs;
          mergedTax.push(structuredClone(rec));
        } else {
          const nextVer = ++maxVersion;
          const createdAt = nextTimestampIso(rec.createdAt, maxTimeMs);
          maxTimeMs = Date.parse(createdAt);
          const newRevId = detSessionUuid(sessionId, `tax:${tid}:${rec.revisionId}:v${nextVer}`);
          mergedTax.push({
            ...structuredClone(rec),
            revisionId: newRevId,
            version: nextVer,
            createdAt,
            reviewNote: conflict ? appendConflictNote(rec.reviewNote, rec.version, nextVer) : rec.reviewNote,
          });
          if (conflict && action) {
            appliedResolutions.push({ conflict, action, resultingLabel: `Adopted proposed ${tid} as v${nextVer}` });
          }
        }
      }
    }
    merged.taxonomyProposals = mergedTax;
  }

  // Pass 3D: Merge Legacy Aliases and validate targets & kinds strictly.
  const aliasErrors: Diagnostic[] = [];
  if (current.legacyAliases !== undefined || incoming.legacyAliases?.length) {
    const mergedAliases = [...(current.legacyAliases ?? [])];
    const existingAliasMap = new Map(mergedAliases.map(a => [aliasKey(a), a]));
    const allMergedNodes = new Set(mergedNodes.map(n => n.id));
    const allMergedGlossary = new Set(mergedGlossary.map(g => g.id));

    for (const alias of incoming.legacyAliases ?? []) {
      const k = aliasKey(alias);
      const existing = existingAliasMap.get(k);
      if (existing) {
        if (!sameRecord(existing, alias)) {
          const c = conflictByKey.get(`legacy-alias:${k}`)!;
          appliedResolutions.push({ conflict: c, action: 'keep-existing', resultingLabel: `Kept existing alias "${k}"` });
        }
        continue;
      }

      const ambigKey = `legacy-alias-ambig:${k}`;
      const ambigConflict = conflictByKey.get(ambigKey);
      if (ambigConflict) {
        const chosen = resolvedMap[ambigKey];
        if (chosen === 'keep-existing' || chosen === 'skip-record') {
          appliedResolutions.push({ conflict: ambigConflict, action: chosen, resultingLabel: `Skipped ambiguous alias "${k}"` });
          continue;
        }
        appliedResolutions.push({ conflict: ambigConflict, action: 'accept-incoming', resultingLabel: `Accepted alias "${k}"` });
      }

      if (alias.kind === 'node') {
        if (!allMergedNodes.has(alias.canonicalId)) {
          const wrongKind = allMergedGlossary.has(alias.canonicalId);
          aliasErrors.push({
            severity: 'error',
            path: 'legacyAliases',
            message: wrongKind
              ? `Legacy alias "${k}" targets ${alias.canonicalId}, which is a glossary term rather than a node.`
              : `Legacy alias "${k}" points to missing node "${alias.canonicalId}".`,
          });
          continue;
        }
      } else {
        if (!allMergedGlossary.has(alias.canonicalId)) {
          const wrongKind = allMergedNodes.has(alias.canonicalId);
          aliasErrors.push({
            severity: 'error',
            path: 'legacyAliases',
            message: wrongKind
              ? `Legacy alias "${k}" targets ${alias.canonicalId}, which is a node rather than a glossary term.`
              : `Legacy alias "${k}" points to missing glossary term "${alias.canonicalId}".`,
          });
          continue;
        }
      }
      mergedAliases.push(structuredClone(alias));
      existingAliasMap.set(k, alias);
    }
    merged.legacyAliases = mergedAliases;
  }

  const diagnostics = [...validateVault(merged), ...aliasErrors, ...extraWarnings];
  if (!resolutions && diagnostics.some(item => item.severity === 'error')) {
    throw new VaultValidationError(diagnostics, 'merge this backup (it may contain a conflicting revision branch)');
  }

  const additionCounts: AdditionCounts = {
    nodes: merged.nodes.length - current.nodes.length,
    glossary: merged.glossary.length - current.glossary.length,
    sources: merged.sources.length - current.sources.length,
    reviews: merged.reviews.length - current.reviews.length,
    taxonomyProposals: (merged.taxonomyProposals?.length ?? 0) - (current.taxonomyProposals?.length ?? 0),
    legacyAliases: (merged.legacyAliases?.length ?? 0) - (current.legacyAliases?.length ?? 0),
    positions: Object.keys(merged.positions).length - Object.keys(current.positions).length,
  };

  const noChanges = vaultsSemanticallyEqual(current, merged);
  const additions = [
    `${additionCounts.nodes} node revisions`,
    `${additionCounts.glossary} glossary revisions`,
    `${additionCounts.sources} sources`,
    `${additionCounts.reviews} reviews`,
  ];
  if (additionCounts.taxonomyProposals > 0) additions.push(`${additionCounts.taxonomyProposals} taxonomy proposals`);
  if (additionCounts.legacyAliases > 0) additions.push(`${additionCounts.legacyAliases} legacy aliases`);
  if (additionCounts.positions > 0) additions.push(`${additionCounts.positions} graph positions`);

  const conflictNote = appliedResolutions.length
    ? ` Resolved ${appliedResolutions.length} conflict${appliedResolutions.length === 1 ? '' : 's'}.`
    : '';
  const noOpPrefix = noChanges ? 'Already up to date. ' : '';
  return {
    vault: structuredClone(merged),
    diagnostics,
    migrated,
    noChanges,
    additionCounts,
    skippedReviews: skippedReviews.length ? skippedReviews : undefined,
    contextWarnings: contextWarnings.length ? contextWarnings : undefined,
    knownPackDivergence,
    appliedResolutions: appliedResolutions.length ? appliedResolutions : undefined,
    summary: `${noOpPrefix}${migrated ? 'Legacy export migrated. Download a version 2 backup after importing to retain its new revision identities for future imports. ' : ''}Adds ${additions.join(', ')}.${conflictNote} Existing history and workspace identity are preserved.`,
  };
}

/** Pure preview: validates and merges without writing or changing the current vault. */
export function prepareImport(text: string, current: Vault, resolutions?: ConflictResolutionMap): ImportPreview {
  const session = createImportSession(text, { maxBytes: MAX_IMPORT_BYTES });
  return previewImportSession(session, current, resolutions);
}

/** Bounded large-archive / multipart recovery route (accepts assembled multipart files or an oversized v2 JSON file <= 128 MiB). */
export function createLargeArchiveSession(input: string | string[]): ImportSession {
  const fullText = Array.isArray(input) ? assembleMultipartBackup(input, { maxArchiveBytes: MAX_LARGE_ARCHIVE_BYTES }) : input;
  return createImportSession(fullText, { maxBytes: MAX_LARGE_ARCHIVE_BYTES });
}

export function prepareLargeArchiveImport(
  input: string | string[],
  current: Vault,
  resolutions?: ConflictResolutionMap,
): ImportPreview {
  const session = createLargeArchiveSession(input);
  return previewImportSession(session, current, resolutions);
}

// Re-export controlled vocabulary constants so schema/publication callers can inspect them consistently.
export { EPOCHS, MAJORS, SENSES, TAGS };
