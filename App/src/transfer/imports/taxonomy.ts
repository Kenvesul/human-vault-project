import type { TaxonomyProposal } from '../../model.ts';
import { detSessionUuid } from '../encoding.ts';
import { nextTimestampIso, appendConflictNote } from './history.ts';
import type { MergeContext } from './resolutions.ts';

export function mergeTaxonomy(context: MergeContext): TaxonomyProposal[] {
  const { current, sessionId, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { incomingById, latestById, identicalByRev, collisionByRev } = context.comparison.taxonomy;
  const mergedTax = [...(current.taxonomyProposals ?? [])];
  for (const [tid, records] of incomingById) {
    const latest = latestById.get(tid);
    let maxVersion = latest?.version ?? 0;
    let maxTimeMs = latest ? Date.parse(latest.createdAt) : 0;
    for (const rec of records) {
      if (identicalByRev.has(rec.revisionId)) continue;
      const collision = collisionByRev.get(rec.revisionId);
      const conflict = collision && conflictByKey.get(collision.key);
      const action = conflict && resolvedMap[conflict.key];
      if (collision && conflict && action === 'keep-existing') {
        appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${tid} v${collision.local.version}` });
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
  return mergedTax;
}
