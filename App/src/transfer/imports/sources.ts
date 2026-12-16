import type { SourceRecord } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import type { ImportConflict } from './types.ts';
import { diffSources } from './diffs.ts';
import type { MergeContext } from './resolutions.ts';

/** Fields that record when or whether someone checked a source, not what the source is. */
const RECORD_KEEPING_FIELDS = new Set(['Accessed date', 'Checked by', 'Checked on']);

/** True when two versions of a source cite the same work and differ only in when or whether it was checked. */
export function sourceDiffersOnlyInRecordKeeping(existing: SourceRecord, incoming: SourceRecord): boolean {
  return diffSources(existing, incoming).every(diff => RECORD_KEEPING_FIELDS.has(diff.field));
}

/**
 * Same work, and the only difference is the access date. The workspace keeps its own record
 * silently: nothing about the citation changes and asking on every import would be noise.
 */
export function sourceDiffersOnlyInAccessDate(existing: SourceRecord, incoming: SourceRecord): boolean {
  const diffs = diffSources(existing, incoming);
  return diffs.length > 0 && diffs.every(diff => diff.field === 'Accessed date');
}

function incomingAddsVerification(existing: SourceRecord, incoming: SourceRecord): boolean {
  return Boolean(incoming.verifiedBy?.trim()) && !existing.verifiedBy?.trim();
}

export function detectSourceConflicts({ incoming, comparison }: MergeContext): ImportConflict[] {
  const { existingSources, alreadyCopiedSources } = comparison;
  const sourceConflicts: ImportConflict[] = [];
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src) || alreadyCopiedSources.has(src.id)) continue;
    if (sourceDiffersOnlyInAccessDate(existing, src)) continue;
    const diffs = diffSources(existing, src);
    const sameWork = sourceDiffersOnlyInRecordKeeping(existing, src);
    sourceConflicts.push({
      key: `source:${src.id}`,
      kind: 'source',
      entityType: 'source',
      entityId: src.id,
      title: existing.title || src.title || src.id,
      displayName: `${src.id} · ${existing.title || src.title || 'Untitled source'}`,
      reason: !sameWork
        ? `Source identifier "${src.id}" already exists in this workspace with different bibliographic fields. Existing claims remain bound to the existing source record.`
        : incomingAddsVerification(existing, src)
          ? `The incoming record of "${src.id}" says a named person checked this source. Importing it as a copy keeps that verification; the bibliographic details are unchanged.`
          : `Source "${src.id}" differs only in its verification record. The bibliographic details are the same, so keeping the existing record is recommended.`,
      existingMeta: { author: existing.authors, createdAt: existing.accessedAt, changeNote: existing.locator, state: existing.rights },
      incomingMeta: { author: src.authors, createdAt: src.accessedAt, changeNote: src.locator, state: src.rights },
      diffs,
      allowedResolutions: ['keep-existing', 'import-as-copy'],
      ...(sameWork
        ? { recommendedResolution: incomingAddsVerification(existing, src) ? ('import-as-copy' as const) : ('keep-existing' as const) }
        : {}),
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
    if (sameRecord(existing, src) || alreadyCopiedSources.has(src.id) || sourceDiffersOnlyInAccessDate(existing, src)) continue;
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
