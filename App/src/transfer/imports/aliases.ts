import type { Diagnostic, LegacyAlias, Vault } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import type { ImportConflict } from './types.ts';
import { diffLegacyAliases } from './diffs.ts';
import type { MergeContext } from './resolutions.ts';

const aliasKey = (a: LegacyAlias) => `${a.kind}:${a.legacyId}->${a.canonicalId}`;

export function detectAliasConflicts(current: Vault, incoming: Vault): ImportConflict[] {
  const aliasConflicts: ImportConflict[] = [];
  const existingAliasesByKey = new Map((current.legacyAliases ?? []).map(a => [aliasKey(a), a]));
  const existingCanonicalByLegacy = new Map<string, LegacyAlias[]>();
  for (const a of current.legacyAliases ?? []) {
    const lk = `${a.kind}:${a.legacyId}`;
    const list = existingCanonicalByLegacy.get(lk) ?? [];
    list.push(a);
    existingCanonicalByLegacy.set(lk, list);
  }
  const incomingCanonicalByLegacy = new Map<string, LegacyAlias[]>();
  for (const a of incoming.legacyAliases ?? []) {
    const lk = `${a.kind}:${a.legacyId}`;
    const list = incomingCanonicalByLegacy.get(lk) ?? [];
    list.push(a);
    incomingCanonicalByLegacy.set(lk, list);
  }

  for (const alias of incoming.legacyAliases ?? []) {
    const k = aliasKey(alias);
    const existing = existingAliasesByKey.get(k);
    if (existing && !sameRecord(existing, alias)) {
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
      continue;
    }
    const lk = `${alias.kind}:${alias.legacyId}`;
    const existingForLegacy = existingCanonicalByLegacy.get(lk) ?? [];
    const incomingForLegacy = incomingCanonicalByLegacy.get(lk) ?? [];
    const distinctCanonicals = new Set([
      ...existingForLegacy.map(a => a.canonicalId),
      ...incomingForLegacy.map(a => a.canonicalId),
    ]);
    if (distinctCanonicals.size > 1) {
      const existingCanon = existingForLegacy[0]?.canonicalId ?? incomingForLegacy[0].canonicalId;
      if (alias.canonicalId !== existingCanon || incomingForLegacy.length > 1) {
        aliasConflicts.push({
          key: `legacy-alias-ambig:${k}`,
          kind: 'legacy-alias',
          entityType: 'legacy-alias',
          entityId: k,
          title: `${alias.kind}:${alias.legacyId} → ${alias.canonicalId}`,
          displayName: `Ambiguous legacy alias ${alias.kind}:${alias.legacyId} → ${alias.canonicalId}`,
          reason: `Legacy identifier "${alias.legacyId}" (${alias.kind}) maps ambiguously to multiple canonical IDs (${[...distinctCanonicals].join(', ')}). Choose whether to keep the existing mapping or skip this alias.`,
          existingMeta: { createdAt: existingForLegacy[0]?.migratedAt },
          incomingMeta: { createdAt: alias.migratedAt },
          diffs: [{ field: 'Canonical target', existingValue: existingCanon, incomingValue: alias.canonicalId }],
          allowedResolutions: existingForLegacy.length ? ['keep-existing', 'accept-incoming'] : ['skip-record', 'accept-incoming'],
        });
      }
    }
  }
  return aliasConflicts;
}

/** Validate alias targets against the final node and glossary collections. */
export function mergeAliases(context: MergeContext, merged: Vault): Diagnostic[] {
  const { current, incoming, resolvedMap, conflictByKey, appliedResolutions } = context;
  const aliasErrors: Diagnostic[] = [];
  if (current.legacyAliases !== undefined || incoming.legacyAliases?.length) {
    const mergedAliases = [...(current.legacyAliases ?? [])];
    const existingAliasMap = new Map(mergedAliases.map(a => [aliasKey(a), a]));
    const allMergedNodes = new Set(merged.nodes.map(n => n.id));
    const allMergedGlossary = new Set(merged.glossary.map(g => g.id));

    for (const alias of incoming.legacyAliases ?? []) {
      const k = aliasKey(alias);
      const existing = existingAliasMap.get(k);
      if (existing) {
        if (!sameRecord(existing, alias)) {
          const c = conflictByKey.get(`legacy-alias:${k}`)!;
          appliedResolutions.push({ conflict: c, action: 'keep-existing', resultingLabel: `Kept existing alias "${k}"` });
        }
        continue;
      }

      const ambigKey = `legacy-alias-ambig:${k}`;
      const ambigConflict = conflictByKey.get(ambigKey);
      if (ambigConflict) {
        const chosen = resolvedMap[ambigKey];
        if (chosen === 'keep-existing' || chosen === 'skip-record') {
          appliedResolutions.push({ conflict: ambigConflict, action: chosen, resultingLabel: `Skipped ambiguous alias "${k}"` });
          continue;
        }
        appliedResolutions.push({ conflict: ambigConflict, action: 'accept-incoming', resultingLabel: `Accepted alias "${k}"` });
      }

      if (alias.kind === 'node') {
        if (!allMergedNodes.has(alias.canonicalId)) {
          const wrongKind = allMergedGlossary.has(alias.canonicalId);
          aliasErrors.push({
            severity: 'error',
            path: 'legacyAliases',
            message: wrongKind
              ? `Legacy alias "${k}" targets ${alias.canonicalId}, which is a glossary term rather than a node.`
              : `Legacy alias "${k}" points to missing node "${alias.canonicalId}".`,
          });
          continue;
        }
      } else {
        if (!allMergedGlossary.has(alias.canonicalId)) {
          const wrongKind = allMergedNodes.has(alias.canonicalId);
          aliasErrors.push({
            severity: 'error',
            path: 'legacyAliases',
            message: wrongKind
              ? `Legacy alias "${k}" targets ${alias.canonicalId}, which is a node rather than a glossary term.`
              : `Legacy alias "${k}" points to missing glossary term "${alias.canonicalId}".`,
          });
          continue;
        }
      }
      mergedAliases.push(structuredClone(alias));
      existingAliasMap.set(k, alias);
    }
    merged.legacyAliases = mergedAliases;
  }
  return aliasErrors;
}
