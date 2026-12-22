import type { Claim } from './model.ts';

/** A reviewer identity kept in this browser, so acceptance is not just a name typed into a box each time. */
export interface ReviewerProfile {
  name: string;
  /** Optional ORCID iD. It gives researcher context; it does not verify identity or competence (FOUNDATION §6). */
  orcid: string;
}

const KEY = 'human-vault-reviewer-profile';
const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
/** Shortest note that can say what was checked, e.g. "Rye 1981, p. 42". */
export const MIN_CHECK_NOTE = 10;

export function isValidOrcid(value: string): boolean {
  return !value.trim() || ORCID.test(value.trim());
}

export function loadReviewerProfile(): ReviewerProfile | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ReviewerProfile> | null;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) return null;
    return { name: parsed.name.trim(), orcid: typeof parsed.orcid === 'string' && isValidOrcid(parsed.orcid) ? parsed.orcid.trim() : '' };
  } catch {
    return null;
  }
}

export function saveReviewerProfile(profile: ReviewerProfile | null): void {
  try {
    if (profile) localStorage.setItem(KEY, JSON.stringify({ name: profile.name.trim(), orcid: profile.orcid.trim() }));
    else localStorage.removeItem(KEY);
  } catch {
    /* Storage may be unavailable; the profile then lasts for this page only. */
  }
}

export function reviewerLabel(profile: ReviewerProfile): string {
  return profile.orcid ? `${profile.name} (ORCID ${profile.orcid})` : profile.name;
}

/** A reviewer may only give an accepted claim one of these. "Unknown" stays for unknowns. */
export const REVIEW_CONFIDENCES = ['low', 'medium', 'high'] as const;
export type ReviewConfidence = (typeof REVIEW_CONFIDENCES)[number];

/** Start from what is stored, but never above low unless a person has accepted this claim before: the AI may have set it. */
export function startingConfidence(claim: Claim, acceptedBefore = Boolean(claim.acceptedBy.trim())): ReviewConfidence {
  return acceptedBefore && (claim.confidence === 'medium' || claim.confidence === 'high') ? claim.confidence : 'low';
}

/** One revision records every claim accepted in a session, each with what the reviewer checked. */
export function acceptanceChangeNote(profile: ReviewerProfile, decisions: { label: string; note: string; confidence?: ReviewConfidence }[]): string {
  return `Human acceptance by ${reviewerLabel(profile)} · ${decisions.map(d =>
    `${d.label}${d.confidence ? ` (${d.confidence} confidence)` : ''}: checked ${d.note.trim()}`).join(' · ')}`;
}

/** The note on what was checked is also the reason for the confidence (FOUNDATION §3.3). */
export function acceptedRatings(decisions: { path: string; note: string; confidence?: ReviewConfidence }[]) {
  return new Map(decisions.flatMap(d => d.confidence ? [[d.path, { confidence: d.confidence, rationale: d.note }] as const] : []));
}
