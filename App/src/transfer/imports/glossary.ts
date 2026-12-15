import type { GlossaryEntry } from '../../model.ts';
import { reconcileGlossaryAiAcceptance } from '../../domain.ts';
import { detSessionUuid } from '../encoding.ts';
import { collectSourceIds } from '../citations.ts';
import { remapGlossarySources } from './remapSources.ts';
import { nextTimestampIso, appendConflictNote, appendRebindNote } from './history.ts';
import type { MergeContext } from './resolutions.ts';
import type { SourceMerge } from './sources.ts';
import { citationKey } from './references.ts';

export function mergeGlossary(
  context: MergeContext,
  { sourceIdRemap }: SourceMerge,
  skippedGlossaryRevs: Set<string>,
): GlossaryEntry[] {
  const { current, sessionId, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { incomingById, latestById, identicalByRev, collisionByRev } = context.comparison.glossary;
  const mergedGlossary: GlossaryEntry[] = [...current.glossary];
  for (const [id, records] of incomingById) {
    const latest = latestById.get(id);
    let maxVersion = latest?.version ?? 0;
    let maxTimeMs = latest ? Date.parse(latest.createdAt) : 0;
    for (const rec of records) {
      if (identicalByRev.has(rec.revisionId)) continue;
      if (skippedGlossaryRevs.has(rec.revisionId)) {
        for (const sid of collectSourceIds([], [rec])) {
          const ck = citationKey('glossary', rec, sid);
          const c = conflictByKey.get(ck);
          if (c && resolvedMap[ck] === 'skip-record') {
            appliedResolutions.push({ conflict: c, action: 'skip-record', resultingLabel: `Skipped glossary ${rec.id} v${rec.version}` });
          }
        }
        continue;
      }

      const collision = collisionByRev.get(rec.revisionId);
      const conflict = collision && conflictByKey.get(collision.key);
      const action = conflict && resolvedMap[conflict.key];
      if (collision && conflict && action === 'keep-existing') {
        appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing ${id} v${collision.local.version}` });
        continue;
      }

      const remapped = remapGlossarySources(structuredClone(rec), sourceIdRemap);
      let reboundSource = false;
      for (const sid of collectSourceIds([], [rec])) {
        const ck = citationKey('glossary', rec, sid);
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
  return mergedGlossary;
}
