import { useState } from 'react';
import type { Claim, SourceRecord } from '../model';
import type { ReviewerProfile } from '../reviewerProfile';
import { MIN_CHECK_NOTE, loadReviewerProfile } from '../reviewerProfile';
import { claimPathLabel } from '../claimLabels';
import ReviewerProfileForm from './ReviewerProfileForm';

export interface PendingClaim {
  path: string;
  claim: Claim;
  stale: boolean;
  prior?: { version: number; acceptedBy: string; text: string | null; unknownReason: string };
}

interface Props {
  pending: PendingClaim[];
  sources: SourceRecord[];
  disabled: boolean;
  /** The public demo shows what awaits review but cannot record acceptance. */
  readOnly: boolean;
  onAccept: (profile: ReviewerProfile, decisions: { path: string; label: string; note: string }[]) => Promise<boolean>;
}

/**
 * Acceptance is deliberate: nothing is preselected, each accepted claim needs a note
 * saying what was checked, and the reviewer comes from a stored profile.
 */
export default function AiReviewPanel({ pending, sources, disabled, readOnly, onAccept }: Props) {
  const [profile, setProfile] = useState<ReviewerProfile | null>(() => (readOnly ? null : loadReviewerProfile()));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const count = pending.length;
  const heading = `${count} AI-drafted claim${count === 1 ? '' : 's'} awaiting human review`;

  if (readOnly) {
    return (
      <section className="card stack review-panel" aria-label="Human review">
        <h3>Human review</h3>
        <p><span className="badge ai-pending">{heading}</span></p>
        <p className="muted">
          Accepting claims is turned off in the public demo. In the local edition a named reviewer accepts each claim separately, after checking it against its cited source, and records what they checked.
        </p>
      </section>
    );
  }

  const chosen = pending.filter(item => item.path in notes);
  const ready = Boolean(profile) && chosen.length > 0 && chosen.every(item => notes[item.path].trim().length >= MIN_CHECK_NOTE);

  async function submit() {
    if (!profile || !ready) return;
    const saved = await onAccept(profile, chosen.map(item => ({ path: item.path, label: claimPathLabel(item.path), note: notes[item.path] })));
    if (saved) setNotes({});
  }

  return (
    <section className="card stack review-panel" aria-label="Human review">
      <div className="row between">
        <h3>Human review</h3>
        <span className="badge ai-pending">{heading}</span>
      </div>
      <p className="muted">
        Accept a claim only after checking it against its cited source. For each claim you accept, note what you checked, for example “Rye 1981, pp. 42–44: firing range matches”. Acceptance creates a new immutable revision and keeps the AI origin and model on record.
      </p>
      <ReviewerProfileForm profile={profile} onChange={setProfile} />
      <details>
        <summary>Review claims one at a time ({count})</summary>
        <div className="stack">
          {pending.map(item => {
            const label = claimPathLabel(item.path);
            const checked = item.path in notes;
            const note = notes[item.path] ?? '';
            return (
              <div key={item.path} className="card stack review-item">
                <label className="row">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={event => setNotes(previous => {
                      const next = { ...previous };
                      if (event.target.checked) next[item.path] = '';
                      else delete next[item.path];
                      return next;
                    })}
                  />
                  <strong>{label}</strong>
                  {item.stale && <span className="badge ai-pending">Edited since prior acceptance</span>}
                </label>
                <p className="preserve-lines">{item.claim.text}</p>
                <small className="muted">
                  Sources: {item.claim.sourceIds.map(id => sources.find(source => source.id === id)?.title ?? id).join('; ') || 'none'}
                </small>
                {item.prior && (
                  <div className="notice">
                    <span>Previously accepted (v{item.prior.version} by {item.prior.acceptedBy}): “{item.prior.text ?? `Unknown — ${item.prior.unknownReason}`}”</span>
                  </div>
                )}
                {checked && (
                  <label className="field">
                    What did you check? (required)
                    <input
                      value={note}
                      onChange={event => setNotes(previous => ({ ...previous, [item.path]: event.target.value }))}
                      placeholder="Source, page or section, and what you compared"
                      aria-label={`What you checked for ${label}`}
                      autoFocus
                    />
                    {note.trim().length > 0 && note.trim().length < MIN_CHECK_NOTE && <small className="muted">Say which source and where, in a few words.</small>}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </details>
      <div className="row between">
        <span className="muted">{chosen.length ? `${chosen.length} claim${chosen.length === 1 ? '' : 's'} marked as checked` : 'No claims marked as checked'}</span>
        <button type="button" className="button primary compact" disabled={disabled || !ready} onClick={() => void submit()}>
          Record acceptance{chosen.length ? ` of ${chosen.length} claim${chosen.length === 1 ? '' : 's'}` : ''}
        </button>
      </div>
    </section>
  );
}
