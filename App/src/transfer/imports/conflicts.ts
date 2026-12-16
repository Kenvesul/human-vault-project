import type {
  ConflictFieldDiff,
  ConflictRecordMeta,
  ImportConflict,
  ConflictResolutionMap,
} from './types.ts';
import { diffNodes, diffGlossary, diffTaxonomyProposals } from './diffs.ts';
import type { VersionedRecord, VersionedKind, VersionHistory } from './history.ts';
import type { MergeContext } from './resolutions.ts';
import { resolutionFor } from './resolutions.ts';
import { detectSourceConflicts } from './sources.ts';
import { detectReviewConflicts } from './reviews.ts';
import { detectAliasConflicts } from './aliases.ts';
import { REFERENCE_WORKSPACE_ID } from '../../model.ts';

function detectVersionedConflicts<T extends VersionedRecord>(options: {
  history: VersionHistory<T>;
  entityType: VersionedKind;
  label: string;
  resolutions: ConflictResolutionMap;
  getTitle: (r: T) => string;
  getDisplayName: (existing: T, incoming: T) => string;
  getMeta: (r: T) => ConflictRecordMeta;
  getDiffs: (existing: T, incoming: T) => ConflictFieldDiff[];
  getTargetNodeId?: (existing: T) => string | undefined;
}): ImportConflict[] {
  const conflicts: ImportConflict[] = [];
  const { history, entityType, resolutions } = options;
  const ids = new Set([...history.collisionByRev.values()].map(c => c.incoming.id));
  for (const id of [...ids].sort((a, b) => a.localeCompare(b))) {
    let nextVersion = (history.latestById.get(id)?.version ?? 0) + 1;
    for (const rec of history.incomingById.get(id)!) {
      if (history.identicalByRev.has(rec.revisionId)) continue;
      const collision = history.collisionByRev.get(rec.revisionId);
      if (!collision) {
        nextVersion++;
        continue;
      }
      const { local, key, branch } = collision;
      const conflict: ImportConflict = {
        key,
        kind: branch ? `${entityType}-branch` : `${entityType}-revision`,
        entityType,
        entityId: rec.id,
        title: options.getTitle(local) || options.getTitle(rec),
        displayName: options.getDisplayName(local, rec),
        targetNodeId: options.getTargetNodeId?.(local),
        existingRevisionId: local.revisionId,
        incomingRevisionId: rec.revisionId,
        version: rec.version,
        proposedNextVersion: nextVersion,
        reason: branch
          ? `Both this workspace and the incoming archive contain distinct ${options.label} branches for ${rec.id} version ${rec.version}. Adopting the incoming proposal requires appending it as version ${nextVersion}.`
          : `Revision ${rec.revisionId.slice(0, 8)}… already exists in this workspace for ${local.id} v${local.version} with different content. Immutable revision identifiers cannot point to two different snapshots.`,
        existingMeta: options.getMeta(local),
        incomingMeta: options.getMeta(rec),
        diffs: options.getDiffs(local, rec),
        allowedResolutions: ['keep-existing', 'accept-as-new-version'],
      };
      const chosen = resolutionFor(resolutions, conflict);
      if (!chosen || chosen === 'accept-as-new-version') nextVersion++;
      conflicts.push(conflict);
    }
  }
  return conflicts;
}

export function detectPrimaryConflicts(context: MergeContext) {
  const { comparison, resolvedMap: resolutions, current, incoming } = context;
  const nodeConflicts = detectVersionedConflicts({
    history: comparison.nodes,
    entityType: 'node',
    label: 'node',
    resolutions,
    getTitle: n => n.title || 'Untitled node',
    getDisplayName: (e, inc) => `${e.id} · ${e.title || inc.title || 'Untitled node'} (v${inc.version})`,
    getMeta: n => ({ author: n.author, createdAt: n.createdAt, changeNote: n.changeNote, version: n.version, state: n.archived ? 'archived' : 'active' }),
    getDiffs: diffNodes,
    getTargetNodeId: e => e.id,
  });

  const glossaryConflicts = detectVersionedConflicts({
    history: comparison.glossary,
    entityType: 'glossary',
    label: 'glossary term',
    resolutions,
    getTitle: g => g.name || 'Unnamed term',
    getDisplayName: (e, inc) => `${e.id} · ${e.name || inc.name || 'Unnamed term'} (v${inc.version})`,
    getMeta: g => ({ author: g.reviewedBy || g.definition.contributor, createdAt: g.createdAt, changeNote: g.changeNote, version: g.version, state: g.archived ? `${g.state} · archived` : g.state }),
    getDiffs: diffGlossary,
  });

  const sourceConflicts = detectSourceConflicts(context);
  const reviewConflicts = detectReviewConflicts(context);
  const taxonomyConflicts = detectVersionedConflicts({
    history: comparison.taxonomy,
    entityType: 'taxonomy-proposal',
    label: 'taxonomy proposal',
    resolutions,
    getTitle: t => t.value || t.id,
    getDisplayName: (e, inc) => `${e.id} · ${e.value || inc.value} (v${inc.version})`,
    getMeta: t => ({ author: t.proposer, createdAt: t.createdAt, changeNote: t.reviewNote || t.rationale, version: t.version, state: t.state }),
    getDiffs: diffTaxonomyProposals,
  });
  const aliasConflicts = detectAliasConflicts(current, incoming);

  // Every release of the bundled collection carries the same workspace ID, so a conflict
  // with it means this workspace holds records from an earlier release.
  const versionedConflicts = nodeConflicts.length + glossaryConflicts.length + sourceConflicts.length + taxonomyConflicts.length;
  const knownPackDivergence =
    incoming.workspaceId === REFERENCE_WORKSPACE_ID && current.workspaceId !== REFERENCE_WORKSPACE_ID && versionedConflicts > 0
      ? {
          title: 'Newer release of the reference collection',
          description: `${versionedConflicts} records in this workspace come from an earlier release and were corrected since (for example source details or AI provenance labels). Keep existing records to leave your workspace unchanged. Accept all to append the corrected records as new immutable versions: sources that differ only in their access date are kept, corrected sources are added as copies, and retrying later does not duplicate anything.`,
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
  return { baseConflicts, knownPackDivergence };
}
