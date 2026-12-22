import { useEffect, useState } from 'react';
import type { Claim, SourceRecord } from '../model';
import type { ReviewerProfile } from '../reviewerProfile';
import { MIN_CHECK_NOTE, REVIEW_CONFIDENCES, startingConfidence, type ReviewConfidence } from '../reviewerProfile';
import { claimPathLabel } from '../claimLabels';
import ReviewerProfileForm from './ReviewerProfileForm';
import { useReviewerProfile } from './useReviewerProfile';
import { ClaimSources } from './ClaimEditor';

export interface PendingClaim {
  path: string;
  claim: Claim;
  stale: boolean;
  prior?: { version: number; acceptedBy: string; text: string | null; unknownReason: string };
}

export interface ClaimDecision {
  path: string;
  label: string;
  note: string;
  /** Absent for an unknown, which has nothing to rate. */
  confidence?: ReviewConfidence;
}

interface Props {
  pending: PendingClaim[];
  sources: SourceRecord[];
  disabled: boolean;
  /** The public demo shows what awaits review but cannot record acceptance. */
  readOnly: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onAccept: (profile: ReviewerProfile, decisions: ClaimDecision[]) => Promise<boolean>;
}

/**
 * Acceptance is deliberate: nothing is preselected, each accepted claim needs a note
 * saying what was checked, and the reviewer comes from a stored profile.
 */
export default function AiReviewPanel({ pending, sources, disabled, readOnly, onAccept, onDirtyChange }: Props) {
  const reviewer = useReviewerProfile(readOnly);
  const profile = reviewer.active;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, ReviewConfidence>>({});
  const dirty = reviewer.dirty || Object.keys(notes).length > 0;
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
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
    const saved = await onAccept(profile, chosen.map(item => ({
      path: item.path,
      label: claimPathLabel(item.path),
      note: notes[item.path],
      ...(item.claim.text?.trim() ? { confidence: ratings[item.path] ?? startingConfidence(item.claim, item.stale || Boolean(item.prior)) } : {}),
    })));
    if (saved) {
      setNotes({});
      setRatings({});
    }
  }

  return (
    <section className="card stack review-panel" aria-label="Human review">
      <div className="row between">
        <h3>Human review</h3>
        <span className="badge ai-pending">{heading}</span>
      </div>
      <p className="muted">
        Accept a claim only after checking it against its cited source. For each claim you accept, note what you checked, for example “Rye 1981, pp. 42–44: firing range matches”. The note is also the reason for the confidence you choose. Acceptance creates a new immutable revision and keeps the AI origin and model on record.
      </p>
      <ReviewerProfileForm reviewer={reviewer} disabled={disabled} />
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
                <p className="preserve-lines">{item.claim.text?.trim() ? item.claim.text : `Unknown — ${item.claim.unknownReason}`}</p>
                {item.claim.sourceIds.length
                  ? <ClaimSources claim={item.claim} sources={sources} />
                  : <small className="muted">No cited source for this claim.</small>}
                {item.prior && (
                  <div className="notice">
                    <span>Previously accepted (v{item.prior.version} by {item.prior.acceptedBy}): “{item.prior.text ?? `Unknown — ${item.prior.unknownReason}`}”</span>
                  </div>
                )}
                {checked && item.claim.text?.trim() && (
                  <label className="field">
                    Your confidence in this claim
                    <select
                      value={ratings[item.path] ?? startingConfidence(item.claim, item.stale || Boolean(item.prior))}
                      disabled={disabled}
                      onChange={event => setRatings(previous => ({ ...previous, [item.path]: event.target.value as ReviewConfidence }))}
                      aria-label={`Confidence for ${label}`}
                    >
                      {REVIEW_CONFIDENCES.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
                    </select>
                  </label>
                )}
                {checked && (
                  <label className="field">
                    What did you check? (required)
                    <textarea
                      value={note}
                      disabled={disabled}
                      onChange={event => setNotes(previous => ({ ...previous, [item.path]: event.target.value }))}
                      placeholder="Source, page or section, and what you compared"
                      aria-label={`What you checked for ${label}`}
                      rows={3}
                      autoFocus
                    />
                    {note.trim().length < MIN_CHECK_NOTE && <small className="muted">Write at least {MIN_CHECK_NOTE} characters.</small>}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </details>
      <div className={`row between${chosen.length ? ' review-actions' : ''}`}>
        <span className="muted">{chosen.length ? `${chosen.length} claim${chosen.length === 1 ? '' : 's'} marked as checked` : 'No claims marked as checked'}</span>
        <button type="button" className="button primary compact" disabled={disabled || !ready} onClick={() => void submit()}>
          Record acceptance{chosen.length ? ` of ${chosen.length} claim${chosen.length === 1 ? '' : 's'}` : ''}
        </button>
      </div>
    </section>
  );
}
