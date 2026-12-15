import type { Diagnostic, ReviewRecord, VaultNode } from '../../model.ts';
import { safeUrl } from './fields.ts';

export function reviewComplete(review: ReviewRecord): boolean {
  return !!(
    review.reviewer.trim() &&
    review.qualification.trim() &&
    review.notes.trim() &&
    review.independent &&
    (review.kind !== 'replication' ||
      (review.conditions.trim() &&
        review.measurements.trim() &&
        review.deviations.trim() &&
        safeUrl(review.evidenceUrl)))
  );
}

export function checkReviews(
  reviews: ReviewRecord[],
  nodeRevisionMap: Map<string, VaultNode>,
  diagnostics: Diagnostic[],
) {
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const warning = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  const firstApproval = new Map<string, number>();
  for (const review of reviews) {
    if (review.kind !== 'expert' || review.outcome !== 'approved' || !reviewComplete(review)) continue;
    const prior = firstApproval.get(review.revisionId) ?? Infinity;
    firstApproval.set(review.revisionId, Math.min(prior, Date.parse(review.createdAt)));
  }
  reviews.forEach((review, index) => {
    const target = nodeRevisionMap.get(review.revisionId);
    if (!target) error(`reviews[${index}].revisionId`, 'The reviewed node revision does not exist.');
    else if (Date.parse(review.createdAt) < Date.parse(target.createdAt))
      error(`reviews[${index}].createdAt`, 'Review timestamp cannot precede the reviewed revision.');
    if (review.kind === 'expert' && !['approved', 'changes-requested'].includes(review.outcome))
      error(`reviews[${index}].outcome`, 'Expert review outcome must be approved or changes-requested.');
    if (review.kind === 'replication') {
      if (!['successful', 'unsuccessful'].includes(review.outcome))
        error(`reviews[${index}].outcome`, 'Replication outcome must be successful or unsuccessful.');
      if ((firstApproval.get(review.revisionId) ?? Infinity) > Date.parse(review.createdAt))
        error(
          `reviews[${index}]`,
          'Physical replication requires a complete independent expert approval of this exact revision recorded first.',
        );
    }
    if (!reviewComplete(review))
      warning(`reviews[${index}]`, 'Incomplete or non-independent evidence cannot raise an evidence tier.');
  });
}
