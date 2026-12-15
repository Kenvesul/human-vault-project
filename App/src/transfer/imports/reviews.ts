import type { Diagnostic, ReviewRecord } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import { detSessionUuid } from '../encoding.ts';
import type { ImportConflict, SkippedReviewReport } from './types.ts';
import { diffReviews } from './diffs.ts';
import type { MergeContext } from './resolutions.ts';
import type { NodeMerge } from './nodes.ts';

export function detectReviewConflicts({ incoming, comparison }: MergeContext): ImportConflict[] {
  const { existingReviews, nodeIdByRev, nodes } = comparison;
  const reviewConflicts: ImportConflict[] = [];
  for (const rev of incoming.reviews) {
    const existing = existingReviews.get(rev.id);
    if (!existing || sameRecord(existing, rev)) continue;
    const targetCollided = nodes.collisionByRev.has(rev.revisionId);
    const targetNodeId = nodeIdByRev.get(rev.revisionId);
    reviewConflicts.push({
      key: `review:${rev.id}`,
      kind: 'review',
      entityType: 'review',
      entityId: rev.id,
      title: `${rev.kind} review (${rev.reviewer || rev.id})`,
      displayName: `${rev.id} · ${rev.reviewer || 'Reviewer'} (${rev.outcome})${targetNodeId ? ` on ${targetNodeId}` : ''}`,
      targetNodeId,
      incomingRevisionId: rev.revisionId,
      reason: targetCollided
        ? `Review "${rev.id}" collides with an existing review record and targets a conflicting node revision, so only keeping the existing record is safe.`
        : `Review identifier "${rev.id}" already exists in this workspace with different attestation fields.`,
      existingMeta: { author: existing.reviewer, createdAt: existing.createdAt, changeNote: existing.notes, state: `${existing.kind} · ${existing.outcome}` },
      incomingMeta: { author: rev.reviewer, createdAt: rev.createdAt, changeNote: rev.notes, state: `${rev.kind} · ${rev.outcome}` },
      diffs: diffReviews(existing, rev),
      allowedResolutions: targetCollided ? ['keep-existing'] : ['keep-existing', 'import-as-copy'],
    });
  }
  return reviewConflicts;
}

/** Only carry reviews across when their exact target revision survives unchanged. */
export function mergeReviews(context: MergeContext, nodes: NodeMerge) {
  const { current, incoming, sessionId, resolvedMap, conflictByKey, appliedResolutions } = context;
  const { existingReviews, nodeIdByRev } = context.comparison;
  const { mergedNodes, skippedOrRewrittenIncomingRevs } = nodes;
  const mergedNodeRevs = new Set(mergedNodes.map(n => n.revisionId));
  const mergedReviews: ReviewRecord[] = [...current.reviews];
  const usedReviewIds = new Set([...current.reviews.map(r => r.id), ...incoming.reviews.map(r => r.id)]);
  const extraWarnings: Diagnostic[] = [];
  const skippedReviews: SkippedReviewReport[] = [];

  for (const rev of incoming.reviews) {
    const existing = existingReviews.get(rev.id);
    const targetNodeId = nodeIdByRev.get(rev.revisionId);
    const targetDisqualified = skippedOrRewrittenIncomingRevs.has(rev.revisionId) || !mergedNodeRevs.has(rev.revisionId);

    if (!existing) {
      if (targetDisqualified) {
        const reason = `Target node revision ${rev.revisionId} was kept from the local workspace, re-versioned, or rewritten during merge.`;
        skippedReviews.push({ reviewId: rev.id, reviewer: rev.reviewer || 'unnamed reviewer', kind: rev.kind, outcome: rev.outcome, targetNodeId, targetRevisionId: rev.revisionId, reason });
        extraWarnings.push({
          severity: 'warning',
          path: 'reviews',
          message: `Skipped incoming review "${rev.id}" (${rev.reviewer || 'unnamed reviewer'}) because the targeted node revision changed version or was kept from the local workspace.`,
        });
        continue;
      }
      mergedReviews.push(structuredClone(rev));
      continue;
    }
    if (sameRecord(existing, rev)) continue;
    const key = `review:${rev.id}`;
    const conflict = conflictByKey.get(key)!;
    const action = resolvedMap[key];
    if (action === 'keep-existing') {
      appliedResolutions.push({ conflict, action, resultingLabel: `Kept existing review "${rev.id}"` });
      continue;
    }
    if (targetDisqualified) {
      const reason = `Target node revision ${rev.revisionId} was kept unchanged, re-versioned, or rewritten.`;
      skippedReviews.push({ reviewId: rev.id, reviewer: rev.reviewer || 'unnamed reviewer', kind: rev.kind, outcome: rev.outcome, targetNodeId, targetRevisionId: rev.revisionId, reason });
      extraWarnings.push({
        severity: 'warning',
        path: 'reviews',
        message: `Skipped review "${rev.id}" copy because the target node revision was kept unchanged or re-versioned.`,
      });
      appliedResolutions.push({ conflict, action: 'keep-existing', resultingLabel: 'Skipped copy (target revision changed)' });
      continue;
    }
    let copyCounter = 1;
    let copyId = `review-${detSessionUuid(sessionId, `review-copy:${rev.id}:${copyCounter}`)}`;
    while (usedReviewIds.has(copyId)) {
      copyCounter += 1;
      copyId = `review-${detSessionUuid(sessionId, `review-copy:${rev.id}:${copyCounter}`)}`;
    }
    usedReviewIds.add(copyId);
    mergedReviews.push({ ...structuredClone(rev), id: copyId });
    appliedResolutions.push({ conflict, action, resultingLabel: `Imported review copy "${copyId}"` });
  }
  return { mergedReviews, extraWarnings, skippedReviews };
}
