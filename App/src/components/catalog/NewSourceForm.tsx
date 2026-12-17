import { useState } from 'react';
import { IS_DEMO } from '../../demo';
import { validateVault } from '../../domain';
import type { Diagnostic, SourceRecord } from '../../model';
import ErrorList from './ErrorList';
import type { CatalogPanelProps } from './types';

function newSource(): SourceRecord {
  return { id: `source-${crypto.randomUUID()}`, title: '', url: '', kind: 'paper', authors: '', locator: '', license: '', rights: 'unknown', accessedAt: new Date().toISOString(), notes: '' };
}

interface Props extends Pick<CatalogPanelProps, 'vault' | 'busy' | 'onSaveSource'> {
  onCancel: () => void;
  onSaved: () => void;
}

export default function NewSourceForm({ vault, busy, onSaveSource, onCancel, onSaved }: Props) {
  const [draft, setDraft] = useState(newSource);
  const [message, setMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [saving, setSaving] = useState(false);
  const disabled = saving || busy;
  const patch = (value: Partial<SourceRecord>) => setDraft({ ...draft, ...value });

  async function save() {
    const errors = validateVault({ ...vault, sources: [...vault.sources, draft] }).filter(item => item.severity === 'error');
    setDiagnostics(errors);
    setMessage('');
    if (errors.length) return;
    setSaving(true);
    try {
      await onSaveSource(draft);
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The source could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="stack" onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset className="stack" disabled={disabled}>
        <legend>New immutable source record</legend>
        <label className="field">Source title<input required value={draft.title} onChange={event => patch({ title: event.target.value })} /></label>
        <label className="field">Authors or responsible institution<input required value={draft.authors} onChange={event => patch({ authors: event.target.value })} /></label>
        <div className="field-grid">
          <label className="field">Source kind<select value={draft.kind} onChange={event => patch({ kind: event.target.value as SourceRecord['kind'] })}><option value="paper">Research paper</option><option value="book">Book</option><option value="video">Video</option><option value="field-report">Field report</option><option value="expert-testimony">Expert testimony</option><option value="standard">Standard</option><option value="other">Other</option></select></label>
          <label className="field">Accessed date<input type="date" value={draft.accessedAt.slice(0, 10)} onChange={event => patch({ accessedAt: event.target.value ? `${event.target.value}T00:00:00.000Z` : '' })} /></label>
        </div>
        <label className="field">Source URL<input type="url" value={draft.url} onChange={event => patch({ url: event.target.value })} placeholder="https://…" /></label>
        <label className="field">Precise locator<input required value={draft.locator} onChange={event => patch({ locator: event.target.value })} placeholder="DOI, ISBN and page, section, figure, or video timestamp" /></label>
        <div className="field-grid">
          <label className="field">Reuse status<select value={draft.rights} onChange={event => patch({ rights: event.target.value as SourceRecord['rights'] })}><option value="unknown">Unknown</option><option value="reference-only">Reference only</option><option value="reuse-permitted">Reuse permitted</option></select></label>
          <label className="field">License / permission<input value={draft.license} onChange={event => patch({ license: event.target.value })} placeholder="License name or permission reference" /></label>
        </div>
        {!IS_DEMO && (
          <div className="field-grid">
            <label className="field">Checked by (optional)<input value={draft.verifiedBy ?? ''} onChange={event => patch({ verifiedBy: event.target.value, verifiedAt: event.target.value.trim() ? draft.verifiedAt || new Date().toISOString().slice(0, 10) : '' })} placeholder="Your name, if you opened the source and confirmed this record" /></label>
            <label className="field">Checked on<input type="date" value={(draft.verifiedAt ?? '').slice(0, 10)} disabled={!draft.verifiedBy?.trim()} onChange={event => patch({ verifiedAt: event.target.value })} /></label>
          </div>
        )}
        <label className="field">Source notes<textarea rows={4} value={draft.notes} onChange={event => patch({ notes: event.target.value })} placeholder="Scope, limitations, edition, source quality, or corrections to another source record" /></label>
        <p className="muted">Saving a citation does not validate its claims. Source records are immutable. Add a corrected record and revise claim links when needed.</p>
      </fieldset>
      <ErrorList diagnostics={diagnostics} />
      {message && <p className="notice error" role="alert">{message}</p>}
      <div className="row">
        <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save source'}</button>
        <button type="button" className="button secondary" disabled={disabled} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
