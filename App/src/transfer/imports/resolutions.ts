import type { Vault } from '../../model.ts';
import type {
  ImportConflictKind,
  ConflictResolutionAction,
  ImportConflict,
  ConflictResolutionMap,
  AppliedConflictResolution,
  ImportPreview,
} from './types.ts';
import { ImportConflictError } from './types.ts';
import type { Comparison } from './history.ts';

export interface MergeContext {
  comparison: Comparison;
  current: Vault;
  incoming: Vault;
  sessionId: string;
  resolvedMap: ConflictResolutionMap;
  conflictByKey: Map<string, ImportConflict>;
  appliedResolutions: AppliedConflictResolution[];
}

/** Use the same decision for version prediction, validation and the merge itself. */
export function resolutionFor(
  resolutions: ConflictResolutionMap,
  conflict: ImportConflict,
): ConflictResolutionAction | undefined {
  const direct = resolutions[conflict.key];
  if (direct || !conflict.kind.endsWith('-branch')) return direct;
  const { entityType, entityId, version, incomingRevisionId } = conflict;
  return resolutions[`${entityType}-branch:${entityId}@${version}`]
    ?? resolutions[`${entityType}-rev:${incomingRevisionId}`];
}

function formatConflictErrorMessage(conflicts: ImportConflict[]): string {
  const first = conflicts[0];
  const extra = conflicts.length > 1 ? ` (${conflicts.length - 1} more conflict${conflicts.length === 2 ? '' : 's'} detected)` : '';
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
  if (first.kind.endsWith('-branch')) {
    return `Cannot merge this backup — Import conflict: ${labelMap[first.kind]} ${first.displayName} has a different revision for version ${first.version} in this workspace${extra}. No records were changed. Compare existing and proposed records to resolve.`;
  }
  const shortId = first.incomingRevisionId ?? first.entityId;
  return `Import conflict: ${labelMap[first.kind]} ${first.displayName} (${shortId}) has different content in this workspace${extra}. No records were changed. Compare existing and proposed records to resolve.`;
}

/** Check each stage before using its decisions. Preserve all conflicts for the dialog on retry. */
export function requireResolutions(
  context: MergeContext,
  conflicts: ImportConflict[],
  migrated: boolean,
  knownPackDivergence: ImportPreview['knownPackDivergence'],
): void {
  const unresolved: ImportConflict[] = [];
  for (const conflict of conflicts) {
    context.conflictByKey.set(conflict.key, conflict);
    const choice = resolutionFor(context.resolvedMap, conflict);
    if (!choice || !conflict.allowedResolutions.includes(choice)) unresolved.push(conflict);
    else context.resolvedMap[conflict.key] = choice;
  }

  if (unresolved.length) {
    throw new ImportConflictError(
      formatConflictErrorMessage(unresolved),
      [...context.conflictByKey.values()],
      context.incoming,
      migrated,
      knownPackDivergence,
    );
  }
}
