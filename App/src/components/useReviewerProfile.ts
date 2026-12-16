import { useState } from 'react';
import { isValidOrcid, loadReviewerProfile, saveReviewerProfile } from '../reviewerProfile';
import type { ReviewerProfile } from '../reviewerProfile';

const empty = { name: '', orcid: '' };

/** A profile being edited must never submit a decision under the previous name. */
export function useReviewerProfile(readOnly: boolean) {
  const [saved, setSaved] = useState(() => readOnly ? null : loadReviewerProfile());
  const [draft, setDraft] = useState<ReviewerProfile | null>(null);
  const fields = draft ?? saved ?? empty;
  const dirty = fields.name !== (saved?.name ?? '') || fields.orcid !== (saved?.orcid ?? '');
  const orcidOk = isValidOrcid(fields.orcid);
  const canSave = !readOnly && !!fields.name.trim() && orcidOk;

  function save() {
    if (!canSave) return;
    const next = { name: fields.name.trim(), orcid: fields.orcid.trim() };
    saveReviewerProfile(next);
    setSaved(next);
    setDraft(null);
  }

  return { active: draft ? null : saved, fields, dirty, orcidOk, canSave, canCancel: !!saved, setDraft, save };
}
