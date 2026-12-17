import { useState } from 'react';
import type { SourceCheck } from '../../model';
import { loadReviewerProfile, MIN_CHECK_NOTE } from '../../reviewerProfile';

interface Props {
  sourceId: string;
  busy: boolean;
  onSave: (check: SourceCheck) => Promise<void>;
  onCancel: () => void;
}

function todayLocal(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function SourceCheckForm({ sourceId, busy, onSave, onCancel }: Props) {
  const [name, setName] = useState(() => loadReviewerProfile()?.name ?? '');
  const [date, setDate] = useState(todayLocal);
  const [outcome, setOutcome] = useState<SourceCheck['outcome'] | ''>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const ready = name.trim() && date && date <= todayLocal() && outcome && notes.trim().length >= MIN_CHECK_NOTE;

  async function save() {
    if (!ready || !outcome || busy || saving) return;
    setSaving(true);
    try {
      await onSave({
        id: `check-${crypto.randomUUID()}`, sourceId, outcome,
        checkedBy: name.trim(), checkedOn: date, notes: notes.trim(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the source check.');
      setSaving(false);
    }
  }

  return (
    <form aria-label="Source check" onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset className="stack source-check" disabled={busy || saving}>
        <legend>Record source check</legend>
        <p>Open the original work and compare its title, authors, edition and location with this citation. Check the claims it supports separately.</p>
        <div className="field-grid">
          <label className="field">
            Checked by
            <input required value={name} onChange={event => setName(event.target.value)} placeholder="Your name" />
          </label>
          <label className="field">
            Checked on
            <input type="date" required max={todayLocal()} value={date} onChange={event => setDate(event.target.value)} />
          </label>
        </div>
        <div className="row" role="group" aria-label="Result">
          <label className="check-label">
            <input type="radio" name="outcome" required checked={outcome === 'matched'} onChange={() => setOutcome('matched')} />
            Citation matches
          </label>
          <label className="check-label">
            <input type="radio" name="outcome" required checked={outcome === 'mismatch'} onChange={() => setOutcome('mismatch')} />
            Found a discrepancy
          </label>
        </div>
        <label className="field">
          What you checked (at least {MIN_CHECK_NOTE} characters)
          <textarea rows={3} required value={notes} onChange={event => setNotes(event.target.value)}
            placeholder="Include a page, section or edition and describe any differences." />
        </label>
        {outcome === 'mismatch' && <p className="notice warning">This citation will stay flagged. Add a corrected source and update affected claim links if needed.</p>}
        <p className="muted">Your name and note stay in this workspace and its backups. Saved checks are permanent and excluded from publication exports.</p>
        {error && <p role="alert" className="notice error">{error}</p>}
        <div className="row">
          <button type="submit" className="button primary" disabled={!ready}>Save source check</button>
          <button type="button" className="button secondary" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}
