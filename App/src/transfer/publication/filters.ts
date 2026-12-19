import type { GlossaryEntry, ReviewRecord, SourceRecord, VaultNode } from '../../model.ts';
import { claimsOf } from '../../domain/claims.ts';
import type { PublicationOptions } from './types.ts';

export function hasUnacceptedAiClaim(record: VaultNode | GlossaryEntry, staleSet: ReadonlySet<string>): boolean {
  return claimsOf(record).some(([path, claim]) =>
    claim.origin === 'ai-inferred' && claim.text?.trim() &&
    (!claim.acceptedBy.trim() || staleSet.has(`${record.revisionId}:${path}`)));
}

/** A snapshot has no earlier revisions to reconstruct a superseded acceptance from. */
function sanitizeClaims(record: VaultNode | GlossaryEntry, options: PublicationOptions, staleSet: ReadonlySet<string>) {
  if (!options.includePrivateNotes) record.changeNote = '';
  for (const [path, claim] of claimsOf(record)) {
    delete claim.acceptanceId;
    if (staleSet.has(`${record.revisionId}:${path}`)) claim.acceptedBy = '';
    if (options.redactPersonalIdentifiers) {
      claim.contributor = claim.contributor.trim() ? '[Redacted contributor]' : '';
      claim.acceptedBy = claim.acceptedBy.trim() ? '[Redacted human reviewer]' : '';
    }
  }
}

export function sanitizeNodeForPublication(node: VaultNode, options: PublicationOptions, staleSet: ReadonlySet<string>): VaultNode {
  const copy = structuredClone(node);
  sanitizeClaims(copy, options, staleSet);
  if (options.redactPersonalIdentifiers && copy.author.trim()) copy.author = '[Redacted author]';
  return copy;
}

export function sanitizeGlossaryForPublication(term: GlossaryEntry, options: PublicationOptions, staleSet: ReadonlySet<string>): GlossaryEntry {
  const copy = structuredClone(term);
  sanitizeClaims(copy, options, staleSet);
  if (options.redactPersonalIdentifiers && copy.reviewedBy.trim()) copy.reviewedBy = '[Redacted maintainer]';
  return copy;
}

export function sanitizeSourceForPublication(source: SourceRecord, options: PublicationOptions): SourceRecord {
  const copy = structuredClone(source);
  if (!options.includePrivateNotes) copy.notes = '';
  if (options.redactPersonalIdentifiers && copy.verifiedBy?.trim()) copy.verifiedBy = '[Redacted verifier]';
  return copy;
}

export function sanitizeReviewForPublication(review: ReviewRecord, options: PublicationOptions): ReviewRecord {
  const copy = structuredClone(review);
  if (!options.includeEvidenceUrls) copy.evidenceUrl = '';
  if (options.redactPersonalIdentifiers) {
    if (copy.reviewer.trim()) copy.reviewer = '[Redacted reviewer]';
    delete copy.orcid;
    // Free text about the reviewer or the setting can identify a person as surely as a name.
    // Placeholders show that the original record had an entry. Measurements stay: they are the evidence.
    for (const field of ['qualification', 'notes', 'conditions', 'deviations'] as const) {
      if (copy[field].trim()) copy[field] = `[Redacted ${field}]`;
    }
  }
  return copy;
}
