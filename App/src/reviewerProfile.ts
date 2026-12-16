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

/** One revision records every claim accepted in a session, each with what the reviewer checked. */
export function acceptanceChangeNote(profile: ReviewerProfile, decisions: { label: string; note: string }[]): string {
  return `Human acceptance by ${reviewerLabel(profile)} · ${decisions.map(d => `${d.label}: checked ${d.note.trim()}`).join(' · ')}`;
}
