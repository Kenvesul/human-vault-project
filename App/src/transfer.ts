import type {
  Claim,
  Dependency,
  Diagnostic,
  EvidenceTier,
  FailureMode,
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
import { SCHEMA_VERSION } from './model.ts';
import { formatCitation, getRecordedTiers, latestGlossary, latestNodes, migrateLegacy, validateVault } from './domain.ts';
import { sameRecord, VaultValidationError } from './repository.ts';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export type ImportConflictKind =
  | 'node-revision'
  | 'node-branch'
  | 'glossary-revision'
  | 'glossary-branch'
  | 'source'
  | 'review'
  | 'taxonomy-proposal-revision'
  | 'taxonomy-proposal-branch'
  | 'legacy-alias';

export type ImportConflictEntityType = 'node' | 'glossary' | 'source' | 'review' | 'taxonomy-proposal' | 'legacy-alias';
export type ConflictResolutionAction = 'keep-existing' | 'accept-as-new-version' | 'import-as-copy';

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

export interface ImportPreview {
  vault: Vault;
  diagnostics: Diagnostic[];
  migrated: boolean;
  summary: string;
  appliedResolutions?: AppliedConflictResolution[];
}

export class ImportConflictError extends Error {
  readonly conflicts: ImportConflict[];
  readonly incoming: Vault;
  readonly migrated: boolean;

  constructor(message: string, conflicts: ImportConflict[], incoming: Vault, migrated: boolean) {
    super(message);
    this.name = 'ImportConflictError';
    this.conflicts = conflicts;
    this.incoming = incoming;
    this.migrated = migrated;
  }
}

export interface PublicationOptions {
  minTier?: EvidenceTier;
  includeArchived?: boolean;
  excludeUnacceptedAi?: boolean;
}

export interface PublicationNodeManifest {
  nodeId: string;
  version: number;
  revisionId: string;
  title: string;
  tier: EvidenceTier;
  citation: string;
  dependencyContext: { nodeId: string; type: 'prerequisite' | 'improves'; pinnedVersion: number | null; resolvedVersion: number | null; resolvedRevisionId: string | null }[];
  glossaryContext: { glossaryId: string; resolvedVersion: number | null; resolvedRevisionId: string | null; state: string | null }[];
}

const TIER_RANK: Record<EvidenceTier, number> = {
  Draft: 0,
  'Internally consistent': 1,
  'Expert reviewed': 2,
  'Physically replicated': 3,
};

function hasUnacceptedAiClaim(node: VaultNode): boolean {
  const claims = [
    node.summary,
    node.outputSpecification,
    ...node.inputs.map(r => r.specification),
    ...node.outputs.map(r => r.specification),
    ...node.safety,
    ...node.successCriteria,
    ...node.steps.flatMap(s => [s.instructions, ...Object.values(s.cues), ...s.failures.flatMap(f => [f.description, f.cause, f.resolution])]),
  ];
  return claims.some(c => c && c.origin === 'ai-inferred' && c.text?.trim() && !c.acceptedBy.trim());
}

function collectSourceIds(nodes: VaultNode[], glossary: GlossaryEntry[]): Set<string> {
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

/** Separate FAIR publication package with reproducible context manifest and license metadata. */
export function serializePublicationExport(vault: Vault, options: PublicationOptions = {}): string {
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export a publication package from an invalid workspace');
  const minRank = TIER_RANK[options.minTier ?? 'Draft'];
  const tiers = getRecordedTiers(vault);
  const candidates = latestNodes(vault, Boolean(options.includeArchived));
  const includedNodes = candidates.filter(node => {
    const rank = TIER_RANK[tiers.get(node.revisionId) ?? 'Draft'];
    if (rank < minRank) return false;
    if (options.excludeUnacceptedAi && hasUnacceptedAiClaim(node)) return false;
    return true;
  });

  const latestNodeMap = new Map(latestNodes(vault, true).map(n => [n.id, n]));
  const pinnedNodeMap = new Map(vault.nodes.map(n => [`${n.id}@${n.version}`, n]));
  const glossaryMap = new Map(latestGlossary(vault, true).map(g => [g.id, g]));
  const referencedGlossaryIds = new Set<string>();

  const manifests: PublicationNodeManifest[] = includedNodes.map(node => {
    const nodeGlossaryIds = new Set([...node.inputs.map(r => r.glossaryId), ...node.outputs.map(r => r.glossaryId), ...node.tools]);
    for (const id of nodeGlossaryIds) referencedGlossaryIds.add(id);
    return {
      nodeId: node.id,
      version: node.version,
      revisionId: node.revisionId,
      title: node.title,
      tier: tiers.get(node.revisionId) ?? 'Draft',
      citation: formatCitation(node),
      dependencyContext: node.dependencies.map(dep => {
        const target = dep.version === null ? latestNodeMap.get(dep.nodeId) : pinnedNodeMap.get(`${dep.nodeId}@${dep.version}`);
        return { nodeId: dep.nodeId, type: dep.type, pinnedVersion: dep.version, resolvedVersion: target?.version ?? null, resolvedRevisionId: target?.revisionId ?? null };
      }),
      glossaryContext: [...nodeGlossaryIds].map(glossaryId => {
        const term = glossaryMap.get(glossaryId);
        return { glossaryId, resolvedVersion: term?.version ?? null, resolvedRevisionId: term?.revisionId ?? null, state: term?.state ?? null };
      }),
    };
  });

  const includedGlossary = [...referencedGlossaryIds].map(id => glossaryMap.get(id)).filter((g): g is GlossaryEntry => Boolean(g));
  const includedSourceIds = collectSourceIds(includedNodes, includedGlossary);
  const includedSources: SourceRecord[] = vault.sources.filter(s => includedSourceIds.has(s.id));
  const includedRevisionIds = new Set(includedNodes.map(n => n.revisionId));
  const includedReviews: ReviewRecord[] = vault.reviews.filter(r => includedRevisionIds.has(r.revisionId));

  return JSON.stringify({
    format: 'human-vault-publication',
    publicationVersion: 1,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    license: {
      contentLicense: 'CC-BY-NC 4.0',
      spdx: 'CC-BY-NC-4.0',
      commercialNotice: 'Non-commercial educational, personal, museum, and NGO use under CC-BY-NC 4.0. Commercial use, including commercial AI dataset training, requires a separate Commercial Use License per FOUNDATION.md §8.',
    },
    filter: {
      minTier: options.minTier ?? 'Draft',
      includeArchived: Boolean(options.includeArchived),
      excludeUnacceptedAi: Boolean(options.excludeUnacceptedAi),
    },
    validation: {
      scope: 'Snapshot of selected latest revisions with exact dependency and glossary revision manifests. Local evidence attestations are unauthenticated and do not certify safety or universal validity.',
      includedNodeCount: includedNodes.length,
      includedGlossaryCount: includedGlossary.length,
      includedSourceCount: includedSources.length,
      includedReviewCount: includedReviews.length,
      workspaceWarningCount: diagnostics.filter(d => d.severity === 'warning').length,
    },
    manifest: manifests,
    nodes: includedNodes,
    glossary: includedGlossary,
    sources: includedSources,
    reviews: includedReviews,
  }, null, 2);
}

/** Export recorded sources in BibTeX format for academic citation managers. */
export function exportBibTeX(vault: Vault): string {
  const escape = (value: string) => value.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  const typeMap: Record<SourceRecord['kind'], string> = {
    paper: 'article',
    book: 'book',
    video: 'misc',
    'field-report': 'techreport',
    'expert-testimony': 'misc',
    standard: 'manual',
    other: 'misc',
  };
  return vault.sources.map((source, index) => {
    const key = source.id.replace(/[^a-zA-Z0-9_-]/g, '') || `source${index + 1}`;
    const entryType = typeMap[source.kind] ?? 'misc';
    const yearMatch = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(`${source.locator} ${source.notes} ${source.title}`);
    const fields = [
      `  title = {${escape(source.title)}}`,
      source.authors ? `  author = {${escape(source.authors)}}` : '',
      yearMatch ? `  year = {${yearMatch[1]}}` : '',
      source.url ? `  url = {${source.url.trim()}}` : '',
      source.locator ? `  note = {Locator: ${escape(source.locator)}${source.license ? `; License: ${escape(source.license)}` : ''}; Rights: ${source.rights}}` : '',
      source.accessedAt ? `  urldate = {${source.accessedAt.slice(0, 10)}}` : '',
    ].filter(Boolean);
    return `@${entryType}{${key},\n${fields.join(',\n')}\n}`;
  }).join('\n\n');
}

export function serializeBackup(vault: Vault): string {
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export an invalid workspace');
  return JSON.stringify({
    format: 'human-vault-backup',
    backupVersion: 2,
    exportedAt: new Date().toISOString(),
    validation: {
      scope: 'Schema, references and dependency integrity only. This does not establish factual accuracy, safety, expert review or physical replication.',
      errorCount: diagnostics.filter(item => item.severity === 'error').length,
      warningCount: diagnostics.filter(item => item.severity === 'warning').length,
      diagnostics,
    },
    vault,
  }, null, 2);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function truncateText(text: string, limit = 360): string {
  const normalized = text.trim();
  return normalized.length > limit ? `${normalized.slice(0, limit - 1)}…` : normalized;
}

function formatClaim(claim: Claim | undefined): string {
  if (!claim) return '(none)';
  const base = claim.text?.trim() ? truncateText(claim.text) : `Unknown (${claim.unknownReason || 'no reason'})`;
  const parts = [`origin: ${claim.origin}`, `confidence: ${claim.confidence}`];
  if (claim.sourceIds.length) parts.push(`sources: ${claim.sourceIds.join(', ')}`);
  if (claim.acceptedBy) parts.push(`accepted by: ${claim.acceptedBy}`);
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

function formatFailures(failures: FailureMode[]): string {
  if (!failures.length) return 'no failure modes';
  return failures.map(f => `[${f.severity}] ${f.description.text ?? `Unknown (${f.description.unknownReason})`}`).join('; ');
}

function formatStep(step: ProcedureStep): string {
  const cues = Object.entries(step.cues).map(([k, v]) => `${k}: ${v?.text?.trim() || `Unknown (${v?.unknownReason || ''})`}`).join('; ');
  return [
    `Title: ${step.title || '(untitled)'}`,
    `Instructions: ${formatClaim(step.instructions)}`,
    cues ? `Cues: ${truncateText(cues, 220)}` : '',
    `Failures: ${truncateText(formatFailures(step.failures), 220)}`,
    step.media.length ? `Media: ${step.media.map(m => `${m.type}:${m.ref}`).join(', ')}` : '',
  ].filter(Boolean).join('\n');
}

function formatDependencies(deps: Dependency[]): string {
  if (!deps.length) return '(none)';
  return deps.map(d => `${d.type} -> ${d.nodeId}${d.version === null ? ' (latest)' : ` (v${d.version})`}`).join('\n');
}

function formatMedia(media: MediaRef[]): string {
  if (!media.length) return '(none)';
  return media.map(m => `${m.type}: ${m.ref}${m.timestampSeconds ? ` @${m.timestampSeconds}s` : ''}`).join('\n');
}

function pushTextDiff(diffs: ConflictFieldDiff[], field: string, existing: string, incoming: string): void {
  if (existing !== incoming) diffs.push({ field, existingValue: existing || '(empty)', incomingValue: incoming || '(empty)' });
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
    const count = Math.max(existing.steps.length, incoming.steps.length);
    for (let i = 0; i < count; i += 1) {
      const left = existing.steps[i];
      const right = incoming.steps[i];
      if (!sameRecord(left, right)) {
        diffs.push({
          field: `Step ${i + 1}`,
          existingValue: left ? formatStep(left) : '(not present)',
          incomingValue: right ? formatStep(right) : '(not present)',
        });
      }
    }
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
  return diffs;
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
  return diffs;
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
  pushTextDiff(diffs, 'Notes', truncateText(existing.notes), truncateText(incoming.notes));
  return diffs;
}

function diffReviews(existing: ReviewRecord, incoming: ReviewRecord): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Outcome', existing.outcome, incoming.outcome);
  pushTextDiff(diffs, 'Reviewer', existing.reviewer, incoming.reviewer);
  pushTextDiff(diffs, 'Qualification', existing.qualification, incoming.qualification);
  if (existing.independent !== incoming.independent) {
    diffs.push({ field: 'Independent', existingValue: existing.independent ? 'Yes' : 'No', incomingValue: incoming.independent ? 'Yes' : 'No' });
  }
  pushTextDiff(diffs, 'Notes', truncateText(existing.notes), truncateText(incoming.notes));
  pushTextDiff(diffs, 'Conditions', existing.conditions, incoming.conditions);
  pushTextDiff(diffs, 'Measurements', existing.measurements, incoming.measurements);
  pushTextDiff(diffs, 'Deviations', existing.deviations, incoming.deviations);
  pushTextDiff(diffs, 'Evidence URL', existing.evidenceUrl, incoming.evidenceUrl);
  pushTextDiff(diffs, 'ORCID', existing.orcid ?? '', incoming.orcid ?? '');
  pushTextDiff(diffs, 'Observed date', existing.observedAt ?? '', incoming.observedAt ?? '');
  pushTextDiff(diffs, 'Uncertainty', existing.uncertainty ?? '', incoming.uncertainty ?? '');
  return diffs;
}

function diffTaxonomyProposals(existing: TaxonomyProposal, incoming: TaxonomyProposal): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Branch', existing.branch ?? '', incoming.branch ?? '');
  pushTextDiff(diffs, 'Value', existing.value, incoming.value);
  pushTextDiff(diffs, 'Proposer', existing.proposer, incoming.proposer);
  pushTextDiff(diffs, 'Rationale', truncateText(existing.rationale), truncateText(incoming.rationale));
  pushTextDiff(diffs, 'State', existing.state, incoming.state);
  pushTextDiff(diffs, 'Reviewer', existing.reviewedBy, incoming.reviewedBy);
  pushTextDiff(diffs, 'Review note', existing.reviewNote, incoming.reviewNote);
  return diffs;
}

function diffLegacyAliases(existing: LegacyAlias, incoming: LegacyAlias): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Migrated timestamp', existing.migratedAt, incoming.migratedAt);
  return diffs;
}

function maxVersionById<T extends { id: string; version: number }>(records: T[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of records) map.set(r.id, Math.max(map.get(r.id) ?? 0, r.version));
  return map;
}

function detectVersionedConflicts<T extends { id: string; revisionId: string; version: number; createdAt: string }>(options: {
  current: T[];
  incoming: T[];
  entityType: 'node' | 'glossary' | 'taxonomy-proposal';
  keyPrefix: string;
  label: string;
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
      if (sameRecord(revMatch, rec)) continue;
      const nextVer = (nextVersions.get(rec.id) ?? rec.version) + 1;
      nextVersions.set(rec.id, nextVer);
      conflicts.push({
        key: `${options.keyPrefix}-rev:${rec.revisionId}`,
        kind: `${options.keyPrefix}-revision` as ImportConflictKind,
        entityType: options.entityType,
        entityId: rec.id,
        title: options.getTitle(revMatch) || options.getTitle(rec),
        displayName: options.getDisplayName(revMatch, rec),
        targetNodeId: options.getTargetNodeId?.(revMatch),
        existingRevisionId: revMatch.revisionId,
        incomingRevisionId: rec.revisionId,
        version: rec.version,
        proposedNextVersion: nextVer,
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
      const nextVer = (nextVersions.get(rec.id) ?? rec.version) + 1;
      nextVersions.set(rec.id, nextVer);
      conflicts.push({
        key: `${options.keyPrefix}-branch:${rec.id}@${rec.version}:${rec.revisionId}`,
        kind: `${options.keyPrefix}-branch` as ImportConflictKind,
        entityType: options.entityType,
        entityId: rec.id,
        title: options.getTitle(branchMatch) || options.getTitle(rec),
        displayName: options.getDisplayName(branchMatch, rec),
        targetNodeId: options.getTargetNodeId?.(branchMatch),
        existingRevisionId: branchMatch.revisionId,
        incomingRevisionId: rec.revisionId,
        version: rec.version,
        proposedNextVersion: nextVer,
        reason: `Both this workspace and the incoming archive contain distinct ${options.label} branches for ${rec.id} version ${rec.version}. Adopting the incoming proposal requires appending it as version ${nextVer}.`,
        existingMeta: options.getMeta(branchMatch),
        incomingMeta: options.getMeta(rec),
        diffs: options.getDiffs(branchMatch, rec),
        allowedResolutions: ['keep-existing', 'accept-as-new-version'],
      });
    }
  }
  return conflicts;
}

function detectAllConflicts(current: Vault, incoming: Vault): ImportConflict[] {
  const nodeConflicts = detectVersionedConflicts({
    current: current.nodes,
    incoming: incoming.nodes,
    entityType: 'node',
    keyPrefix: 'node',
    label: 'node',
    getTitle: n => n.title || 'Untitled node',
    getDisplayName: (e, inc) => `${e.id} · ${e.title || inc.title || 'Untitled node'} (v${inc.version})`,
    getMeta: n => ({ author: n.author, createdAt: n.createdAt, changeNote: n.changeNote, version: n.version, state: n.archived ? 'archived' : 'active' }),
    getDiffs: diffNodes,
    getTargetNodeId: e => e.id,
  });

  const collidingNodeRevs = new Set(
    nodeConflicts.map(c => c.incomingRevisionId).filter((id): id is string => Boolean(id)),
  );

  const glossaryConflicts = detectVersionedConflicts({
    current: current.glossary,
    incoming: incoming.glossary,
    entityType: 'glossary',
    keyPrefix: 'glossary',
    label: 'glossary term',
    getTitle: g => g.name || 'Unnamed term',
    getDisplayName: (e, inc) => `${e.id} · ${e.name || inc.name || 'Unnamed term'} (v${inc.version})`,
    getMeta: g => ({ author: g.reviewedBy || g.definition.contributor, createdAt: g.createdAt, changeNote: g.changeNote, version: g.version, state: g.archived ? `${g.state} · archived` : g.state }),
    getDiffs: diffGlossary,
  });

  const sourceConflicts: ImportConflict[] = [];
  const existingSources = new Map(current.sources.map(s => [s.id, s]));
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src)) continue;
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
    getTitle: t => t.value || t.id,
    getDisplayName: (e, inc) => `${e.id} · ${e.value || inc.value} (v${inc.version})`,
    getMeta: t => ({ author: t.proposer, createdAt: t.createdAt, changeNote: t.reviewNote || t.rationale, version: t.version, state: t.state }),
    getDiffs: diffTaxonomyProposals,
  });

  const aliasConflicts: ImportConflict[] = [];
  const aliasKey = (a: LegacyAlias) => `${a.kind}:${a.legacyId}->${a.canonicalId}`;
  const existingAliases = new Map((current.legacyAliases ?? []).map(a => [aliasKey(a), a]));
  for (const alias of incoming.legacyAliases ?? []) {
    const k = aliasKey(alias);
    const existing = existingAliases.get(k);
    if (!existing || sameRecord(existing, alias)) continue;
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
  }

  return [
    ...nodeConflicts,
    ...glossaryConflicts,
    ...sourceConflicts,
    ...reviewConflicts,
    ...taxonomyConflicts,
    ...aliasConflicts,
  ];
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
  };
  const shortId = first.incomingRevisionId ?? first.entityId;
  return `Import conflict: ${labelMap[first.kind]} ${first.displayName} (${shortId}) has different content in this workspace${extra}. No records were changed. Compare existing and proposed records to resolve.`;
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

function mergeVersionedCollection<T extends { id: string; revisionId: string; version: number; createdAt: string }>(options: {
  current: T[];
  incoming: T[];
  keyPrefix: string;
  resolutions: ConflictResolutionMap;
  conflictByKey: Map<string, ImportConflict>;
  appliedResolutions: AppliedConflictResolution[];
  remapSources: (record: T) => { record: T; changed: boolean };
  withConflictNote: (record: T, originalVersion: number, nextVersion: number) => T;
  onSkippedOrReplacedIncomingRev?: (revisionId: string) => void;
}): T[] {
  const result = [...options.current];
  const existingByRev = new Map(options.current.map(r => [r.revisionId, r]));
  const existingByIdVer = new Map(options.current.map(r => [`${r.id}@${r.version}`, r]));

  const currentById = new Map<string, T[]>();
  for (const r of options.current) {
    const list = currentById.get(r.id) ?? [];
    list.push(r);
    currentById.set(r.id, list);
  }

  const incomingById = new Map<string, T[]>();
  for (const r of options.incoming) {
    const list = incomingById.get(r.id) ?? [];
    list.push(r);
    incomingById.set(r.id, list);
  }

  for (const [id, incList] of incomingById) {
    const curList = (currentById.get(id) ?? []).slice().sort((a, b) => a.version - b.version);
    let maxVersion = curList.length ? curList[curList.length - 1].version : 0;
    let maxTimeMs = curList.length ? Date.parse(curList[curList.length - 1].createdAt) : 0;
    const sortedInc = [...incList].sort((a, b) => a.version - b.version);

    for (const rec of sortedInc) {
      const revMatch = existingByRev.get(rec.revisionId);
      if (revMatch) {
        if (sameRecord(revMatch, rec)) continue;
        const key = `${options.keyPrefix}-rev:${rec.revisionId}`;
        const conflict = options.conflictByKey.get(key)!;
        const action = options.resolutions[key];
        if (action === 'keep-existing') {
          options.onSkippedOrReplacedIncomingRev?.(rec.revisionId);
          options.appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${id} v${revMatch.version}` });
          continue;
        }
        options.onSkippedOrReplacedIncomingRev?.(rec.revisionId);
        const remapped = options.remapSources(structuredClone(rec));
        const nextVer = ++maxVersion;
        const createdAt = nextTimestampIso(remapped.record.createdAt, maxTimeMs);
        maxTimeMs = Date.parse(createdAt);
        const adopted = options.withConflictNote(
          { ...remapped.record, revisionId: crypto.randomUUID(), version: nextVer, createdAt },
          rec.version,
          nextVer,
        );
        result.push(adopted);
        options.appliedResolutions.push({ conflict, action, resultingLabel: `Adopted proposed ${id} as v${nextVer}` });
        continue;
      }

      const branchMatch = existingByIdVer.get(`${rec.id}@${rec.version}`);
      if (branchMatch) {
        const key = `${options.keyPrefix}-branch:${rec.id}@${rec.version}:${rec.revisionId}`;
        const conflict = options.conflictByKey.get(key)!;
        const action = options.resolutions[key];
        if (action === 'keep-existing') {
          options.onSkippedOrReplacedIncomingRev?.(rec.revisionId);
          options.appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${id} v${branchMatch.version}` });
          continue;
        }
        options.onSkippedOrReplacedIncomingRev?.(rec.revisionId);
        const remapped = options.remapSources(structuredClone(rec));
        const nextVer = ++maxVersion;
        const createdAt = nextTimestampIso(remapped.record.createdAt, maxTimeMs);
        maxTimeMs = Date.parse(createdAt);
        const adopted = options.withConflictNote(
          { ...remapped.record, revisionId: crypto.randomUUID(), version: nextVer, createdAt },
          rec.version,
          nextVer,
        );
        result.push(adopted);
        options.appliedResolutions.push({ conflict, action, resultingLabel: `Adopted branch ${id} as v${nextVer}` });
        continue;
      }

      const remapped = options.remapSources(structuredClone(rec));
      const recTimeMs = Date.parse(rec.createdAt);
      const needsReversion = rec.version !== maxVersion + 1 || recTimeMs < maxTimeMs || remapped.changed;
      if (!needsReversion) {
        maxVersion = rec.version;
        maxTimeMs = Number.isFinite(recTimeMs) ? recTimeMs : maxTimeMs;
        result.push(remapped.record);
      } else {
        options.onSkippedOrReplacedIncomingRev?.(rec.revisionId);
        const nextVer = ++maxVersion;
        const createdAt = nextTimestampIso(remapped.record.createdAt, maxTimeMs);
        maxTimeMs = Date.parse(createdAt);
        result.push({ ...remapped.record, revisionId: crypto.randomUUID(), version: nextVer, createdAt });
      }
    }
  }
  return result;
}

/** Pure preview: validates and merges without writing or changing the current vault. */
export function prepareImport(text: string, current: Vault, resolutions?: ConflictResolutionMap): ImportPreview {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Choose a non-empty Human Vault JSON backup.');
  if (text.length > MAX_IMPORT_BYTES || new TextEncoder().encode(text).byteLength > MAX_IMPORT_BYTES) throw new Error('This backup exceeds the 20 MiB import limit. Use a smaller JSON backup; media files should be stored separately.');
  const currentDiagnostics = validateVault(current);
  if (currentDiagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(currentDiagnostics, 'merge into an invalid workspace');

  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { throw new Error('The selected file is not valid JSON. Choose an unmodified .json backup exported by Human Vault.'); }
  if (!isObject(parsed)) throw new Error('Expected a Human Vault backup object with nodes and glossary records.');

  let candidate: unknown = parsed;
  let migrated = false;
  if ('format' in parsed) {
    if (parsed.format !== 'human-vault-backup' || parsed.backupVersion !== 2) throw new Error('Unsupported backup format or version. Use a Human Vault version 2 backup or a supported legacy export.');
    candidate = parsed.vault;
    if (!isObject(candidate) || candidate.schemaVersion !== SCHEMA_VERSION) throw new Error('The backup does not contain a supported version 2 workspace.');
  } else if ('schemaVersion' in parsed) {
    if (parsed.schemaVersion !== SCHEMA_VERSION) throw new Error(`Unsupported workspace schema version ${String(parsed.schemaVersion)}. This application supports version ${SCHEMA_VERSION}.`);
  } else {
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.glossary)) throw new Error('This file is not a supported backup: nodes and glossary arrays are required.');
    try { candidate = migrateLegacy(parsed); }
    catch (error) { throw new Error(`Legacy import failed: ${error instanceof Error ? error.message : 'invalid legacy records'}`, { cause: error }); }
    migrated = true;
  }

  const incomingDiagnostics = validateVault(candidate);
  if (incomingDiagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(incomingDiagnostics, 'import this backup');
  const incoming = candidate as Vault;

  const conflicts = detectAllConflicts(current, incoming);
  const unresolved = conflicts.filter(c => {
    const chosen = resolutions?.[c.key];
    return !chosen || !c.allowedResolutions.includes(chosen);
  });
  if (unresolved.length > 0) {
    throw new ImportConflictError(formatConflictErrorMessage(unresolved), conflicts, incoming, migrated);
  }

  const resolvedMap: ConflictResolutionMap = resolutions ?? {};
  const conflictByKey = new Map(conflicts.map(c => [c.key, c]));
  const appliedResolutions: AppliedConflictResolution[] = [];

  // 1. Merge sources (allocating non-colliding IDs if copied and tracking claim remaps).
  const sourceIdRemap = new Map<string, string>();
  const mergedSources: SourceRecord[] = [...current.sources];
  const existingSources = new Map(current.sources.map(s => [s.id, s]));
  const usedSourceIds = new Set([...current.sources.map(s => s.id), ...incoming.sources.map(s => s.id)]);
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing) {
      mergedSources.push(structuredClone(src));
      continue;
    }
    if (sameRecord(existing, src)) continue;
    const key = `source:${src.id}`;
    const conflict = conflictByKey.get(key)!;
    const action = resolvedMap[key];
    if (action === 'keep-existing') {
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

  // 2. Merge versioned collections: glossary, nodes, taxonomyProposals.
  const mergedGlossary = mergeVersionedCollection({
    current: current.glossary,
    incoming: incoming.glossary,
    keyPrefix: 'glossary',
    resolutions: resolvedMap,
    conflictByKey,
    appliedResolutions,
    remapSources: g => remapGlossarySources(g, sourceIdRemap),
    withConflictNote: (g, origVer, nextVer) => ({ ...g, changeNote: appendConflictNote(g.changeNote, origVer, nextVer) }),
  });

  const skippedIncomingNodeRevs = new Set<string>();
  const mergedNodes = mergeVersionedCollection({
    current: current.nodes,
    incoming: incoming.nodes,
    keyPrefix: 'node',
    resolutions: resolvedMap,
    conflictByKey,
    appliedResolutions,
    remapSources: n => remapNodeSources(n, sourceIdRemap),
    withConflictNote: (n, origVer, nextVer) => ({ ...n, changeNote: appendConflictNote(n.changeNote, origVer, nextVer) }),
    onSkippedOrReplacedIncomingRev: revId => skippedIncomingNodeRevs.add(revId),
  });

  // 3. Merge reviews, skipping any pointing to a kept/re-versioned node revision so evidence stays honest.
  const mergedNodeRevs = new Set(mergedNodes.map(n => n.revisionId));
  const mergedReviews: ReviewRecord[] = [...current.reviews];
  const existingReviews = new Map(current.reviews.map(r => [r.id, r]));
  const usedReviewIds = new Set([...current.reviews.map(r => r.id), ...incoming.reviews.map(r => r.id)]);
  const extraWarnings: Diagnostic[] = [];

  for (const rev of incoming.reviews) {
    const existing = existingReviews.get(rev.id);
    if (!existing) {
      if (skippedIncomingNodeRevs.has(rev.revisionId) || !mergedNodeRevs.has(rev.revisionId)) {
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
    if (skippedIncomingNodeRevs.has(rev.revisionId) || !mergedNodeRevs.has(rev.revisionId)) {
      extraWarnings.push({
        severity: 'warning',
        path: 'reviews',
        message: `Skipped review "${rev.id}" copy because the target node revision was kept unchanged or re-versioned.`,
      });
      appliedResolutions.push({ conflict, action: 'keep-existing', resultingLabel: 'Skipped copy (target revision changed)' });
      continue;
    }
    let copyId = `review-${crypto.randomUUID()}`;
    while (usedReviewIds.has(copyId)) copyId = `review-${crypto.randomUUID()}`;
    usedReviewIds.add(copyId);
    mergedReviews.push({ ...structuredClone(rev), id: copyId });
    appliedResolutions.push({ conflict, action, resultingLabel: `Imported review copy "${copyId}"` });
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
    merged.taxonomyProposals = mergeVersionedCollection({
      current: current.taxonomyProposals ?? [],
      incoming: incoming.taxonomyProposals ?? [],
      keyPrefix: 'taxonomy-proposal',
      resolutions: resolvedMap,
      conflictByKey,
      appliedResolutions,
      remapSources: t => ({ record: t, changed: false }),
      withConflictNote: (t, origVer, nextVer) => ({ ...t, reviewNote: appendConflictNote(t.reviewNote, origVer, nextVer) }),
    });
  }

  if (current.legacyAliases !== undefined || incoming.legacyAliases?.length) {
    const aliasKey = (a: LegacyAlias) => `${a.kind}:${a.legacyId}->${a.canonicalId}`;
    const mergedAliases = [...(current.legacyAliases ?? [])];
    const existingAliasMap = new Map(mergedAliases.map(a => [aliasKey(a), a]));
    for (const alias of incoming.legacyAliases ?? []) {
      const k = aliasKey(alias);
      const existing = existingAliasMap.get(k);
      if (!existing) {
        mergedAliases.push(structuredClone(alias));
      } else if (!sameRecord(existing, alias)) {
        const conflict = conflictByKey.get(`legacy-alias:${k}`)!;
        appliedResolutions.push({ conflict, action: 'keep-existing', resultingLabel: `Kept existing alias "${k}"` });
      }
    }
    merged.legacyAliases = mergedAliases;
  }

  const diagnostics = [...validateVault(merged), ...extraWarnings];
  if (!resolutions && diagnostics.some(item => item.severity === 'error')) {
    throw new VaultValidationError(diagnostics, 'merge this backup (it may contain a conflicting revision branch)');
  }

  const additions = [
    `${merged.nodes.length - current.nodes.length} node revisions`,
    `${merged.glossary.length - current.glossary.length} glossary revisions`,
    `${merged.sources.length - current.sources.length} sources`,
    `${merged.reviews.length - current.reviews.length} reviews`,
  ];
  const conflictNote = appliedResolutions.length
    ? ` Resolved ${appliedResolutions.length} conflict${appliedResolutions.length === 1 ? '' : 's'}.`
    : '';
  return {
    vault: structuredClone(merged),
    diagnostics,
    migrated,
    appliedResolutions: appliedResolutions.length ? appliedResolutions : undefined,
    summary: `${migrated ? 'Legacy export migrated. Download a version 2 backup after importing to retain its new revision identities for future imports. ' : ''}Adds ${additions.join(', ')}.${conflictNote} Existing history and workspace identity are preserved.`,
  };
}
