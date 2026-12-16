import { reviewerLabel } from '../reviewerProfile';
import type { useReviewerProfile } from './useReviewerProfile';

interface Props {
  reviewer: ReturnType<typeof useReviewerProfile>;
  disabled: boolean;
}

/** Set once per browser; every acceptance records this identity. */
export default function ReviewerProfileForm({ reviewer, disabled }: Props) {
  const { active, fields, orcidOk, setDraft } = reviewer;

  if (active) {
    return (
      <div className="row reviewer-profile">
        <span>Reviewing as <strong>{reviewerLabel(active)}</strong></span>
        <button type="button" className="button secondary compact" disabled={disabled} onClick={() => setDraft(active)}>Change reviewer</button>
      </div>
    );
  }

  return (
    <form
      className="stack reviewer-profile"
      onSubmit={event => {
        event.preventDefault();
        if (!disabled) reviewer.save();
      }}
    >
      <p className="muted">Your profile stays in this browser. Each acceptance records your name and any ORCID iD in the revision history and backups.</p>
      <div className="field-grid">
        <label className="field">Reviewer name<input required disabled={disabled} value={fields.name} onChange={event => setDraft({ ...fields, name: event.target.value })} autoComplete="name" /></label>
        <label className="field">
          ORCID iD (optional)
          <input disabled={disabled} value={fields.orcid} onChange={event => setDraft({ ...fields, orcid: event.target.value })} placeholder="0000-0000-0000-0000" aria-invalid={!orcidOk} />
        </label>
      </div>
      {!orcidOk && <p className="small error-text">Use the 16-character ORCID iD format, for example 0000-0002-1825-0097.</p>}
      <div className="row">
        <button type="submit" className="button primary compact" disabled={disabled || !reviewer.canSave}>Save reviewer profile</button>
        {reviewer.canCancel && <button type="button" className="button secondary compact" disabled={disabled} onClick={() => setDraft(null)}>Cancel</button>}
      </div>
    </form>
  );
}
