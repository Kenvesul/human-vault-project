import type { SourceRecord } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import type { ConflictResolutionMap, ImportConflict } from './types.ts';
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

function targetsFirst(incoming: SourceRecord[]): SourceRecord[] {
  // Resolve targets before comparing a standard with an earlier copy. Otherwise a
  // stale copy pointing to the uncorrected work can look identical by file order.
  const referring = new Map<string, SourceRecord[]>();
  const remaining = new Map<SourceRecord, number>();
  const ordered: SourceRecord[] = [];
  for (const source of incoming) {
    if (source.counterpartOf) remaining.set(source, source.counterpartOf.length);
    else ordered.push(source);
    for (const id of source.counterpartOf ?? []) {
      const links = referring.get(id) ?? [];
      links.push(source);
      referring.set(id, links);
    }
  }
  for (const source of ordered) {
    for (const linked of referring.get(source.id) ?? []) {
      const count = remaining.get(linked)! - 1;
      if (count > 0) remaining.set(linked, count);
      else {
        remaining.delete(linked);
        ordered.push(linked);
      }
    }
  }
  // Reciprocal links have no topological order. Allocate all their IDs before rewriting links.
  for (const source of remaining.keys()) ordered.push(source);
  return ordered;
}

/** Resolve source IDs once for both the conflict preview and the merge, regardless of file order. */
export function planSources(current: SourceRecord[], incoming: SourceRecord[], resolutions: ConflictResolutionMap) {
  const existingSources = new Map(current.map(source => [source.id, source]));
  const used = new Set([...existingSources.keys(), ...incoming.map(source => source.id)]);
  const alreadyCopiedSources = new Map<string, string>();
  const sourceIdRemap = new Map<string, string>();

  function remapLinks(source: SourceRecord) {
    if (!source.counterpartOf?.some(id => sourceIdRemap.has(id))) return source;
    const targets = source.counterpartOf.map(id => sourceIdRemap.get(id) ?? id);
    return { ...source, counterpartOf: [...new Set(targets)] };
  }

  for (const source of targetsFirst(incoming)) {
    const existing = existingSources.get(source.id);
    if (!existing) continue;
    const src = remapLinks(source);
    if (sameRecord(existing, src)) continue;
    const previous = current.find(other => other.id !== src.id && sameRecord(other, { ...src, id: other.id }));
    if (previous) {
      alreadyCopiedSources.set(src.id, previous.id);
      sourceIdRemap.set(src.id, previous.id);
    } else if (resolutions[`source:${src.id}`] === 'import-as-copy' && !sourceDiffersOnlyInAccessDate(existing, src)) {
      let counter = 1;
      while (used.has(`${src.id}-import-${counter}`)) counter++;
      const copyId = `${src.id}-import-${counter}`;
      used.add(copyId);
      sourceIdRemap.set(src.id, copyId);
    }
  }
  return { existingSources, alreadyCopiedSources, sourceIdRemap, incomingSources: incoming.map(remapLinks) };
}

export function detectSourceConflicts({ comparison }: MergeContext): ImportConflict[] {
  const { existingSources, alreadyCopiedSources, incomingSources } = comparison;
  const sourceConflicts: ImportConflict[] = [];
  for (const src of incomingSources) {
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

/** Append planned copies without changing existing source records or their links. */
export function mergeSources(context: MergeContext) {
  const { current, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { existingSources, alreadyCopiedSources, incomingSources, sourceIdRemap } = context.comparison;
  const keptCollidingSourceIds = new Map<string, { existing: SourceRecord; incoming: SourceRecord }>();
  const mergedSources: SourceRecord[] = [...current.sources];
  for (const src of incomingSources) {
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
    const copyId = sourceIdRemap.get(src.id);
    if (!copyId) throw new Error(`No copy ID allocated for source "${src.id}".`);
    mergedSources.push({ ...structuredClone(src), id: copyId });
    appliedResolutions.push({ conflict, action, resultingLabel: `Imported copy as "${copyId}"` });
  }
  return { mergedSources, sourceIdRemap, keptCollidingSourceIds };
}

export type SourceMerge = ReturnType<typeof mergeSources>;

/** Keep a check bound to the citation the reviewer actually saw, including on repeat imports. */
export function mergeSourceChecks({ current, incoming }: MergeContext, sources: SourceMerge) {
  const checks = new Map((current.sourceChecks ?? []).map(check => [check.id, check]));
  const warnings: string[] = [];
  for (const check of incoming.sourceChecks ?? []) {
    const kept = sources.keptCollidingSourceIds.get(check.sourceId);
    if (kept && !sourceDiffersOnlyInRecordKeeping(kept.existing, kept.incoming)) {
      warnings.push(`Skipped check ${check.id} because the retained source ${check.sourceId} cites a different work.`);
      continue;
    }
    const candidate = { ...check, sourceId: sources.sourceIdRemap.get(check.sourceId) ?? check.sourceId };
    const previous = checks.get(check.id);
    if (!previous) checks.set(check.id, candidate);
    else if (!sameRecord(previous, candidate))
      warnings.push(`Skipped check ${check.id} because a different local check already uses that ID.`);
  }
  return { records: [...checks.values()], warnings };
}
