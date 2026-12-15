import type { GlossaryEntry, VaultNode } from '../../model.ts';
import { latestGlossary, latestNodes, reconcileNodeAiAcceptance } from '../../domain.ts';
import { sameRecord } from '../../repository.ts';
import { detSessionUuid } from '../encoding.ts';
import { collectSourceIds } from '../citations.ts';
import { remapNodeSources } from './remapSources.ts';
import { nextTimestampIso, appendConflictNote, appendRebindNote } from './history.ts';
import type { MergeContext } from './resolutions.ts';
import type { SourceMerge } from './sources.ts';
import type { NodeDecision, NodePlan } from './nodePlan.ts';
import { citationKey, dependencyKey } from './references.ts';

function recordSkippedNode(
  context: MergeContext,
  plan: Extract<NodeDecision, { status: 'skipped' }>,
) {
  const { resolvedMap, conflictByKey, appliedResolutions } = context;
  const { rec } = plan;
  if (plan.conflict) {
    appliedResolutions.push({
      conflict: plan.conflict,
      action: 'keep-existing',
      resultingLabel: `Kept existing ${rec.id} v${plan.existingVersion}`,
    });
  }
  for (const dep of rec.dependencies) {
    if (dep.version !== null) {
      const dk = dependencyKey(rec, `${dep.nodeId}@${dep.version}`);
      const dc = conflictByKey.get(dk);
      if (dc && resolvedMap[dk] === 'skip-record') appliedResolutions.push({ conflict: dc, action: 'skip-record', resultingLabel: `Skipped dependent ${rec.id} v${rec.version}` });
    }
  }
  for (const sid of collectSourceIds([rec], [])) {
    const ck = citationKey('node', rec, sid);
    const cc = conflictByKey.get(ck);
    if (cc && resolvedMap[ck] === 'skip-record') appliedResolutions.push({ conflict: cc, action: 'skip-record', resultingLabel: `Skipped node ${rec.id} v${rec.version}` });
  }
}

export function mergeNodes(
  context: MergeContext,
  { sourceIdRemap }: SourceMerge,
  nodePlan: NodePlan,
  mergedGlossary: GlossaryEntry[],
) {
  const { current, incoming, sessionId, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { incomingById, latestById } = context.comparison.nodes;
  const contextWarnings: string[] = [];
  const incLatestNodes = new Map(latestNodes(incoming, true).map(n => [n.id, n]));
  const mergedNodes: VaultNode[] = [...current.nodes];
  const skippedOrRewrittenIncomingRevs = new Set<string>();

  for (const [id, records] of incomingById) {
    const latest = latestById.get(id);
    let maxTimeMs = latest ? Date.parse(latest.createdAt) : 0;
    for (const rec of records) {
      const plan = nodePlan.get(`${rec.id}@${rec.version}`)!;
      if (plan.status === 'identical') continue;
      if (plan.status === 'skipped') {
        skippedOrRewrittenIncomingRevs.add(rec.revisionId);
        recordSkippedNode(context, plan);
        continue;
      }

      const remappedSources = remapNodeSources(structuredClone(rec), sourceIdRemap);
      let pinRewritten = false;
      let reboundPin = false;
      let reboundSource = false;
      const rebindDetails: string[] = [];

      for (const sid of collectSourceIds([rec], [])) {
        const ck = citationKey('node', rec, sid);
        const cc = conflictByKey.get(ck);
        if (cc && resolvedMap[ck] === 'rebind-to-existing') {
          reboundSource = true;
          rebindDetails.push(`Bound citation to existing source ${sid}`);
          appliedResolutions.push({ conflict: cc, action: 'rebind-to-existing', resultingLabel: `Bound ${rec.id} citations to existing source "${sid}"` });
        }
      }

      const updatedDeps = remappedSources.record.dependencies.map(dep => {
        if (dep.version === null) {
          const curTarget = latestById.get(dep.nodeId);
          const incTarget = incLatestNodes.get(dep.nodeId);
          if (curTarget && incTarget && !sameRecord({ ...curTarget, revisionId: '', version: 0, createdAt: '' }, { ...incTarget, revisionId: '', version: 0, createdAt: '' })) {
            contextWarnings.push(`Floating (${dep.type} latest) dependency from ${rec.id} v${plan.destVersion} to ${dep.nodeId} resolves against updated workspace latest v${curTarget.version}.`);
          }
          return dep;
        }

        const targetKey = `${dep.nodeId}@${dep.version}`;
        const targetPlan = nodePlan.get(targetKey);
        if (!targetPlan) return dep;
        if (targetPlan.status === 'identical' || targetPlan.status === 'import') {
          if (targetPlan.destVersion !== dep.version) {
            pinRewritten = true;
            return { ...dep, version: targetPlan.destVersion };
          }
          return dep;
        }
        // Skipped target with explicit rebind-to-existing decision.
        const dk = dependencyKey(rec, targetKey);
        const dc = conflictByKey.get(dk);
        if (dc && resolvedMap[dk] === 'rebind-to-existing') {
          reboundPin = true;
          rebindDetails.push(`Bound pinned dependency ${dep.nodeId} v${dep.version} to existing workspace revision`);
          appliedResolutions.push({ conflict: dc, action: 'rebind-to-existing', resultingLabel: `Bound ${rec.id} pin to existing ${dep.nodeId} v${dep.version}` });
        }
        return dep;
      });

      const candidateWithDeps: VaultNode = { ...remappedSources.record, dependencies: updatedDeps };
      const reconciledNode = (remappedSources.changed || reboundSource) ? reconcileNodeAiAcceptance(rec, candidateWithDeps) : candidateWithDeps;

      const recTimeMs = Date.parse(reconciledNode.createdAt);
      const contentMutated = remappedSources.changed || pinRewritten || reboundPin || reboundSource;
      const needsNewIdentity = Boolean(plan.conflict) || plan.renumbered || recTimeMs < maxTimeMs || contentMutated;

      if (needsNewIdentity) {
        skippedOrRewrittenIncomingRevs.add(rec.revisionId);
      }

      let finalRevId = reconciledNode.revisionId;
      if (plan.renumbered) {
        finalRevId = detSessionUuid(sessionId, `node:${id}:final:${rec.revisionId}:v${plan.destVersion}`);
      } else if (needsNewIdentity) {
        finalRevId = detSessionUuid(sessionId, `node:${id}:rewritten:${rec.revisionId}:v${plan.destVersion}`);
      }

      const createdAt = needsNewIdentity ? nextTimestampIso(reconciledNode.createdAt, maxTimeMs) : reconciledNode.createdAt;
      maxTimeMs = Number.isFinite(Date.parse(createdAt)) ? Date.parse(createdAt) : maxTimeMs;

      let changeNote = reconciledNode.changeNote;
      if (plan.conflict) changeNote = appendConflictNote(changeNote, rec.version, plan.destVersion);
      if (rebindDetails.length) changeNote = appendRebindNote(changeNote, rebindDetails.join('; '));

      mergedNodes.push({
        ...reconciledNode,
        revisionId: finalRevId,
        version: plan.destVersion,
        createdAt,
        changeNote,
      });

      if (plan.conflict) {
        appliedResolutions.push({
          conflict: plan.conflict,
          action: resolvedMap[plan.conflict.key],
          resultingLabel: `Adopted proposed ${id} as v${plan.destVersion}`,
        });
      }
    }
  }

  // Flag logical glossary context shifts on imported nodes.
  const mergedGlossaryMap = new Map(latestGlossary({ ...current, glossary: mergedGlossary }, true).map(g => [g.id, g]));
  const incGlossaryMap = new Map(latestGlossary(incoming, true).map(g => [g.id, g]));
  for (const plan of nodePlan.values()) {
    if (plan.status !== 'import') continue;
    const node = plan.rec;
    const gIds = new Set([...node.inputs.map(r => r.glossaryId), ...node.outputs.map(r => r.glossaryId), ...node.tools]);
    for (const gid of gIds) {
      const mTerm = mergedGlossaryMap.get(gid);
      const iTerm = incGlossaryMap.get(gid);
      if (mTerm && iTerm && !sameRecord({ ...mTerm, revisionId: '', version: 0, createdAt: '' }, { ...iTerm, revisionId: '', version: 0, createdAt: '' })) {
        contextWarnings.push(`Glossary context for ${node.id} (${gid} ${mTerm.name}) differs from incoming archive definition.`);
      }
    }
  }
  return { mergedNodes, skippedOrRewrittenIncomingRevs, contextWarnings };
}

export type NodeMerge = ReturnType<typeof mergeNodes>;
