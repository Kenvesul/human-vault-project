import type { Diagnostic, EvidenceTier, GlossaryEntry, LegacyAlias, ReviewRecord, SourceRecord, TaxonomyProposal, Vault, VaultNode } from './model.ts';
import { SCHEMA_VERSION } from './model.ts';
import { formatCitation, getRecordedTiers, latestGlossary, latestNodes, migrateLegacy, validateVault } from './domain.ts';
import { sameRecord, VaultValidationError } from './repository.ts';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export interface ImportPreview {
  vault: Vault;
  diagnostics: Diagnostic[];
  migrated: boolean;
  summary: string;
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

function mergeRecords<T>(current: T[], incoming: T[], key: (record: T) => string, label: string): T[] {
  const result = [...current];
  const existing = new Map(current.map(record => [key(record), record]));
  for (const record of incoming) {
    const id = key(record);
    if (existing.has(id)) {
      if (!sameRecord(existing.get(id), record)) throw new Error(`Import conflict: ${label} ${id} has different content in this workspace. No records were changed. Resolve the conflicting record in the source workspace and export again.`);
    } else {
      existing.set(id, record);
      result.push(record);
    }
  }
  return result;
}

/** Pure preview: validates and merges without writing or changing the current vault. */
export function prepareImport(text: string, current: Vault): ImportPreview {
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
  const merged: Vault = {
    ...current,
    nodes: mergeRecords(current.nodes, incoming.nodes, record => record.revisionId, 'node revision'),
    glossary: mergeRecords(current.glossary, incoming.glossary, record => record.revisionId, 'glossary revision'),
    sources: mergeRecords(current.sources, incoming.sources, record => record.id, 'source'),
    reviews: mergeRecords(current.reviews, incoming.reviews, record => record.id, 'review'),
    // Local layout wins where both backups contain the same node.
    positions: { ...incoming.positions, ...current.positions },
  };
  if (current.taxonomyProposals !== undefined || incoming.taxonomyProposals?.length) {
    merged.taxonomyProposals = mergeRecords<TaxonomyProposal>(current.taxonomyProposals ?? [], incoming.taxonomyProposals ?? [], record => record.revisionId, 'taxonomy proposal revision');
  }
  if (current.legacyAliases !== undefined || incoming.legacyAliases?.length) {
    merged.legacyAliases = mergeRecords<LegacyAlias>(current.legacyAliases ?? [], incoming.legacyAliases ?? [], record => `${record.kind}:${record.legacyId}->${record.canonicalId}`, 'legacy alias');
  }
  const diagnostics = validateVault(merged);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'merge this backup (it may contain a conflicting revision branch)');
  const additions = [
    `${merged.nodes.length - current.nodes.length} node revisions`,
    `${merged.glossary.length - current.glossary.length} glossary revisions`,
    `${merged.sources.length - current.sources.length} sources`,
    `${merged.reviews.length - current.reviews.length} reviews`,
  ];
  return {
    vault: structuredClone(merged),
    diagnostics,
    migrated,
    summary: `${migrated ? 'Legacy export migrated. Download a version 2 backup after importing to retain its new revision identities for future imports. ' : ''}Adds ${additions.join(', ')}. Existing history and workspace identity are preserved.`,
  };
}
