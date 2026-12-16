import { useState } from 'react';
import type { ReviewerProfile } from '../reviewerProfile';
import { isValidOrcid, reviewerLabel, saveReviewerProfile } from '../reviewerProfile';

interface Props {
  profile: ReviewerProfile | null;
  onChange: (profile: ReviewerProfile | null) => void;
}

/** Set once per browser; every acceptance records this identity. */
export default function ReviewerProfileForm({ profile, onChange }: Props) {
  const [editing, setEditing] = useState(!profile);
  const [name, setName] = useState(profile?.name ?? '');
  const [orcid, setOrcid] = useState(profile?.orcid ?? '');
  const orcidOk = isValidOrcid(orcid);

  if (profile && !editing) {
    return (
      <div className="row reviewer-profile">
        <span>Reviewing as <strong>{reviewerLabel(profile)}</strong></span>
        <button type="button" className="button secondary compact" onClick={() => setEditing(true)}>Change reviewer</button>
      </div>
    );
  }

  return (
    <form
      className="stack reviewer-profile"
      onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || !orcidOk) return;
        const next = { name: name.trim(), orcid: orcid.trim() };
        saveReviewerProfile(next);
        onChange(next);
        setEditing(false);
      }}
    >
      <p className="muted">Set up your reviewer profile once. Every claim you accept records it. It is stored in this browser only.</p>
      <div className="field-grid">
        <label className="field">Reviewer name<input required value={name} onChange={event => setName(event.target.value)} autoComplete="name" /></label>
        <label className="field">
          ORCID iD (optional)
          <input value={orcid} onChange={event => setOrcid(event.target.value)} placeholder="0000-0000-0000-0000" aria-invalid={!orcidOk} />
        </label>
      </div>
      {!orcidOk && <p className="small error-text">Use the 16-character ORCID iD format, for example 0000-0002-1825-0097.</p>}
      <div className="row">
        <button type="submit" className="button primary compact" disabled={!name.trim() || !orcidOk}>Save reviewer profile</button>
        {profile && <button type="button" className="button secondary compact" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    </form>
  );
}
