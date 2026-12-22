import type { Vault } from '../../model.ts';
import { validateVault } from '../../domain.ts';
import { VaultValidationError, vaultsSemanticallyEqual } from '../../repository.ts';
import { MAX_IMPORT_BYTES, createImportSession } from '../backup.ts';
import { MAX_LARGE_ARCHIVE_BYTES, assembleMultipartBackup } from '../multipart.ts';
import type { ConflictResolutionMap, AdditionCounts, ImportPreview, ImportSession } from './types.ts';
import { compareVaults } from './history.ts';
import type { MergeContext } from './resolutions.ts';
import { requireResolutions } from './resolutions.ts';
import { detectPrimaryConflicts } from './conflicts.ts';
import { mergeSourceChecks, mergeSources } from './sources.ts';
import { mergeReviews } from './reviews.ts';
import { mergeAliases } from './aliases.ts';
import { decideNodes, assignNodeVersions } from './nodePlan.ts';
import { detectReferenceConflicts } from './references.ts';
import { mergeGlossary } from './glossary.ts';
import { mergeTaxonomy } from './taxonomy.ts';
import { mergeNodes } from './nodes.ts';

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
  const context: MergeContext = {
    current,
    incoming,
    sessionId,
    comparison: compareVaults(current, incoming, resolutions),
    resolvedMap: { ...resolutions },
    conflictByKey: new Map(),
    appliedResolutions: [],
  };

  const { baseConflicts, knownPackDivergence } = detectPrimaryConflicts(context);
  requireResolutions(context, baseConflicts, migrated, knownPackDivergence);

  const sources = mergeSources(context);
  const decisions = decideNodes(context);
  const { secondaryConflicts, skippedGlossaryRevs } = detectReferenceConflicts(context, sources, decisions);
  requireResolutions(context, secondaryConflicts, migrated, knownPackDivergence);

  const plan = assignNodeVersions(decisions, context.comparison.nodes);
  const mergedGlossary = mergeGlossary(context, sources, skippedGlossaryRevs);
  const nodes = mergeNodes(context, sources, plan, mergedGlossary);
  const { mergedReviews, extraWarnings, skippedReviews } = mergeReviews(context, nodes);
  const { contextWarnings } = nodes;
  const { appliedResolutions } = context;
  for (const cw of contextWarnings) {
    extraWarnings.push({ severity: 'warning', path: 'dependencies', message: cw });
  }

  const merged: Vault = {
    ...current,
    nodes: nodes.mergedNodes,
    glossary: mergedGlossary,
    sources: sources.mergedSources,
    reviews: mergedReviews,
    // Local layout wins where both backups contain the same node.
    positions: { ...incoming.positions, ...current.positions },
  };

  const checks = mergeSourceChecks(context, sources);
  if (checks.records.length) merged.sourceChecks = checks.records;
  for (const message of checks.warnings) {
    contextWarnings.push(message);
    extraWarnings.push({ severity: 'warning', path: 'sourceChecks', message });
  }
  if (current.taxonomyProposals !== undefined || incoming.taxonomyProposals?.length) {
    merged.taxonomyProposals = mergeTaxonomy(context);
  }
  const aliasErrors = mergeAliases(context, merged);

  const diagnostics = [...validateVault(merged), ...aliasErrors, ...extraWarnings];
  if (!resolutions && diagnostics.some(item => item.severity === 'error')) {
    throw new VaultValidationError(diagnostics, 'merge this backup (it may contain a conflicting revision branch)');
  }

  const additionCounts: AdditionCounts = {
    nodes: merged.nodes.length - current.nodes.length,
    glossary: merged.glossary.length - current.glossary.length,
    sources: merged.sources.length - current.sources.length,
    sourceChecks: checks.records.length - (current.sourceChecks?.length ?? 0),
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
  if (additionCounts.sourceChecks > 0)
    additions.push(`${additionCounts.sourceChecks} source check${additionCounts.sourceChecks === 1 ? '' : 's'}`);
  if (additionCounts.taxonomyProposals > 0) additions.push(`${additionCounts.taxonomyProposals} taxonomy proposals`);
  if (additionCounts.legacyAliases > 0) additions.push(`${additionCounts.legacyAliases} legacy aliases`);
  if (additionCounts.positions > 0) additions.push(`${additionCounts.positions} graph positions`);

  const conflictNote = appliedResolutions.length
    ? ` Resolved ${appliedResolutions.length} conflict${appliedResolutions.length === 1 ? '' : 's'}.`
    : '';
  const noOpPrefix = noChanges ? 'Already up to date. ' : '';
  const checkNote = checks.warnings.length
    ? ` Skipped ${checks.warnings.length} incoming source check${checks.warnings.length === 1 ? '' : 's'}. See validation notes.`
    : '';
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
    summary: `${noOpPrefix}${migrated ? 'Legacy export migrated. Download a version 2 backup after importing to retain its new revision identities for future imports. ' : ''}Adds ${additions.join(', ')}.${conflictNote}${checkNote} Existing history and workspace identity are preserved.`,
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
