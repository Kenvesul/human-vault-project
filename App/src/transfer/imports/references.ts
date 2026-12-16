import type { GlossaryEntry, VaultNode } from '../../model.ts';
import { collectSourceIds } from '../citations.ts';
import type { ImportConflict } from './types.ts';
import { diffNodes, diffSources } from './diffs.ts';
import type { MergeContext } from './resolutions.ts';
import type { SourceMerge } from './sources.ts';
import { sourceDiffersOnlyInRecordKeeping } from './sources.ts';
import type { NodeDecisions } from './nodePlan.ts';

export function citationKey(kind: 'node' | 'glossary', record: VaultNode | GlossaryEntry, sourceId: string) {
  return `cite-context:${kind}:${record.id}@${record.version}:${record.revisionId}->${sourceId}`;
}

export function dependencyKey(node: VaultNode, targetKey: string) {
  return `dep-ref:${node.id}@${node.version}:${node.revisionId}->${targetKey}`;
}

/** A kept local source can change citation meaning. A skipped node can invalidate downstream pins. */
export function detectReferenceConflicts(
  context: MergeContext,
  { keptCollidingSourceIds }: SourceMerge,
  decisions: NodeDecisions,
) {
  const { incoming, resolvedMap } = context;
  const { glossary, nodes } = context.comparison;
  const secondaryConflicts: ImportConflict[] = [];
  const addedSecondaryKeys = new Set<string>();
  const skippedGlossaryRevs = new Set<string>();

  for (const g of incoming.glossary) {
    if (glossary.identicalByRev.has(g.revisionId)) continue;
    const collision = glossary.collisionByRev.get(g.revisionId);
    if (collision && resolvedMap[collision.key] === 'keep-existing') continue;
    for (const sid of collectSourceIds([], [g])) {
      const kept = keptCollidingSourceIds.get(sid);
      // Same work, different access or verification record: the citation keeps its meaning.
      if (!kept || sourceDiffersOnlyInRecordKeeping(kept.existing, kept.incoming)) continue;
      const key = citationKey('glossary', g, sid);
      if (!addedSecondaryKeys.has(key)) {
        addedSecondaryKeys.add(key);
        secondaryConflicts.push({
          key,
          kind: 'citation-context',
          entityType: 'glossary',
          entityId: g.id,
          title: `${g.name || g.id} cites modified source ${sid}`,
          displayName: `${g.id} v${g.version} cites kept source ${sid}`,
          existingRevisionId: g.revisionId,
          incomingRevisionId: g.revisionId,
          version: g.version,
          reason: `You chose to keep the existing local source "${sid}", which differs from the source cited by incoming glossary term ${g.id} v${g.version}. Rebinding changes the citation meaning; choose whether to rebind to the local source or skip importing this glossary revision.`,
          existingMeta: { author: kept.existing.authors, createdAt: kept.existing.accessedAt, changeNote: kept.existing.locator, state: kept.existing.rights },
          incomingMeta: { author: kept.incoming.authors, createdAt: kept.incoming.accessedAt, changeNote: kept.incoming.locator, state: kept.incoming.rights },
          diffs: diffSources(kept.existing, kept.incoming),
          allowedResolutions: ['rebind-to-existing', 'skip-record'],
        });
      }
      if (resolvedMap[key] === 'skip-record') skippedGlossaryRevs.add(g.revisionId);
    }
  }

  // A dependent may precede its target in the file. Revisit the remaining imports after a skip.
  let changed = true;
  while (changed) {
    changed = false;
    for (const [pin, plan] of decisions) {
      if (plan.status !== 'import') continue;
      const node = plan.rec;
      const incRev = node.revisionId;
      for (const sid of collectSourceIds([node], [])) {
        const kept = keptCollidingSourceIds.get(sid);
        if (!kept || sourceDiffersOnlyInRecordKeeping(kept.existing, kept.incoming)) continue;
        const key = citationKey('node', node, sid);
        if (!addedSecondaryKeys.has(key)) {
          addedSecondaryKeys.add(key);
          secondaryConflicts.push({
            key,
            kind: 'citation-context',
            entityType: 'node',
            entityId: node.id,
            targetNodeId: node.id,
            title: `${node.title || node.id} cites modified source ${sid}`,
            displayName: `${node.id} · ${node.title || 'Untitled'} (v${node.version}) cites kept source ${sid}`,
            existingRevisionId: incRev,
            incomingRevisionId: incRev,
            version: node.version,
            reason: `You chose to keep existing source "${sid}", which differs from the incoming source cited by ${node.id} v${node.version}. Choose whether to bind this node's citations to the existing source or skip importing this revision.`,
            existingMeta: { author: kept.existing.authors, createdAt: kept.existing.accessedAt, changeNote: kept.existing.locator, state: kept.existing.rights },
            incomingMeta: { author: kept.incoming.authors, createdAt: kept.incoming.accessedAt, changeNote: kept.incoming.locator, state: kept.incoming.rights },
            diffs: diffSources(kept.existing, kept.incoming),
            allowedResolutions: ['rebind-to-existing', 'skip-record'],
          });
        }
        if (resolvedMap[key] === 'skip-record') {
          decisions.set(pin, { status: 'skipped', existingVersion: node.version, rec: node });
          changed = true;
          break;
        }
      }
      if (decisions.get(pin)?.status !== 'import') continue;

      for (const dep of node.dependencies) {
        if (dep.version === null) continue;
        const targetKey = `${dep.nodeId}@${dep.version}`;
        const targetPlan = decisions.get(targetKey);
        if (!targetPlan || targetPlan.status !== 'skipped') continue;
        const depConflictKey = dependencyKey(node, targetKey);
        if (!addedSecondaryKeys.has(depConflictKey)) {
          addedSecondaryKeys.add(depConflictKey);
          const localTarget = nodes.localByVersion.get(targetKey);
          const canRebind = Boolean(localTarget);
          secondaryConflicts.push({
            key: depConflictKey,
            kind: 'dependent-reference',
            entityType: 'node',
            entityId: node.id,
            targetNodeId: node.id,
            title: `${node.title || node.id} pins skipped ${dep.nodeId} v${dep.version}`,
            displayName: `${node.id} · ${node.title || 'Untitled'} (v${node.version}) pins ${dep.nodeId} v${dep.version}`,
            existingRevisionId: targetPlan.existingRevisionId || undefined,
            incomingRevisionId: incRev,
            version: node.version,
            reason: canRebind
              ? `Incoming ${node.id} v${node.version} pins ${dep.nodeId} v${dep.version} (${dep.type}), but the incoming ${dep.nodeId} v${dep.version} was skipped in favor of the different local v${dep.version}. Choose whether to skip ${node.id} or explicitly bind its pin to local ${dep.nodeId} v${dep.version}.`
              : `Incoming ${node.id} v${node.version} pins ${dep.nodeId} v${dep.version} (${dep.type}), which was skipped and has no local v${dep.version} target. This dependent revision must be skipped.`,
            existingMeta: localTarget ? { author: localTarget.author, createdAt: localTarget.createdAt, changeNote: localTarget.changeNote, version: localTarget.version } : {},
            incomingMeta: { author: targetPlan.rec.author, createdAt: targetPlan.rec.createdAt, changeNote: targetPlan.rec.changeNote, version: targetPlan.rec.version },
            diffs: localTarget ? diffNodes(localTarget, targetPlan.rec) : [],
            allowedResolutions: canRebind ? ['skip-record', 'rebind-to-existing'] : ['skip-record'],
          });
        }
        if (resolvedMap[depConflictKey] === 'skip-record') {
          decisions.set(pin, { status: 'skipped', existingVersion: node.version, rec: node });
          changed = true;
          break;
        }
      }
    }
  }

  return { secondaryConflicts, skippedGlossaryRevs };
}
