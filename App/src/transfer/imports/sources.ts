import type { SourceRecord } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import type { ImportConflict } from './types.ts';
import { diffSources } from './diffs.ts';
import type { MergeContext } from './resolutions.ts';

export function detectSourceConflicts({ incoming, comparison }: MergeContext): ImportConflict[] {
  const { existingSources, alreadyCopiedSources } = comparison;
  const sourceConflicts: ImportConflict[] = [];
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src) || alreadyCopiedSources.has(src.id)) continue;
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
  return sourceConflicts;
}

/** Allocate copy IDs before rewriting citations, reusing any copy adopted on an earlier import. */
export function mergeSources(context: MergeContext) {
  const { current, incoming, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { existingSources, alreadyCopiedSources } = context.comparison;
  const sourceIdRemap = new Map<string, string>(alreadyCopiedSources);
  const keptCollidingSourceIds = new Map<string, { existing: SourceRecord; incoming: SourceRecord }>();
  const mergedSources: SourceRecord[] = [...current.sources];
  const usedSourceIds = new Set([...current.sources.map(s => s.id), ...incoming.sources.map(s => s.id)]);

  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing) {
      mergedSources.push(structuredClone(src));
      continue;
    }
    if (sameRecord(existing, src) || alreadyCopiedSources.has(src.id)) continue;
    const key = `source:${src.id}`;
    const conflict = conflictByKey.get(key)!;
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
  return { mergedSources, sourceIdRemap, keptCollidingSourceIds };
}

export type SourceMerge = ReturnType<typeof mergeSources>;
