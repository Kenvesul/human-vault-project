import type { VaultNode } from '../../model.ts';
import type { ImportConflict } from './types.ts';
import type { VersionHistory } from './history.ts';
import type { MergeContext } from './resolutions.ts';

export type NodeDecision =
  | { status: 'identical'; rec: VaultNode; destVersion: number }
  | { status: 'skipped'; rec: VaultNode; conflict?: ImportConflict; existingVersion: number; existingRevisionId?: string }
  | { status: 'import'; rec: VaultNode; conflict?: ImportConflict };

type PlannedNode =
  | Exclude<NodeDecision, { status: 'import' }>
  | { status: 'import'; rec: VaultNode; conflict?: ImportConflict; destVersion: number; renumbered: boolean };

export type NodeDecisions = Map<string, NodeDecision>;
export type NodePlan = Map<string, PlannedNode>;

/** Key decisions by the incoming pin so a skipped revision has a single source of truth. */
export function decideNodes(context: MergeContext): NodeDecisions {
  const { incomingById, identicalByRev, collisionByRev } = context.comparison.nodes;
  const decisions: NodeDecisions = new Map();
  for (const records of incomingById.values()) {
    for (const rec of records) {
      const key = `${rec.id}@${rec.version}`;
      const identical = identicalByRev.get(rec.revisionId);
      if (identical) {
        decisions.set(key, { status: 'identical', rec, destVersion: identical.version });
        continue;
      }
      const collision = collisionByRev.get(rec.revisionId);
      const conflict = collision && context.conflictByKey.get(collision.key);
      if (collision && context.resolvedMap[collision.key] === 'keep-existing') {
        decisions.set(key, {
          status: 'skipped',
          rec,
          conflict,
          existingVersion: collision.local.version,
          existingRevisionId: collision.local.revisionId,
        });
      } else {
        decisions.set(key, { status: 'import', rec, conflict });
      }
    }
  }
  return decisions;
}

/** Assign consecutive versions only after all citation and dependency skips have propagated. */
export function assignNodeVersions(decisions: NodeDecisions, history: VersionHistory<VaultNode>): NodePlan {
  const plan: NodePlan = new Map();
  const assigned = new Map<string, number>();
  for (const [key, decision] of decisions) {
    if (decision.status !== 'import') {
      plan.set(key, decision);
      continue;
    }
    const { id, version } = decision.rec;
    const destVersion = (assigned.get(id) ?? history.latestById.get(id)?.version ?? 0) + 1;
    assigned.set(id, destVersion);
    plan.set(key, { ...decision, destVersion, renumbered: destVersion !== version });
  }
  return plan;
}
