import { memo, useMemo } from 'react';
import { latestNodes } from '../../domain';
import type { Diagnostic, ReviewRecord, Vault, VaultNode } from '../../model';
import ErrorList from './ErrorList';

interface AttestationFormProps {
  vault: Vault;
  nodes: VaultNode[];
  draft: ReviewRecord;
  onPatch: (patch: Partial<ReviewRecord>) => void;
  onSubmit: () => void;
  onCancel: () => void;
  diagnostics: Diagnostic[];
  disabled: boolean;
}

/** Isolated memoized form component so keystrokes never trigger workspace audit/duplicate recomputations. */
const AttestationForm = memo(function AttestationForm({
  vault,
  nodes,
  draft,
  onPatch,
  onSubmit,
  onCancel,
  diagnostics,
  disabled,
}: AttestationFormProps) {
  const targetRevision = useMemo(
    () => vault.nodes.find(n => n.revisionId === draft.revisionId) ?? null,
    [vault.nodes, draft.revisionId],
  );
  const latestOfTarget = useMemo(
    () => (targetRevision ? latestNodes(vault, true).find(n => n.id === targetRevision.id) ?? null : null),
    [vault, targetRevision],
  );

  return (
    <form className="stack" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <fieldset className="stack" disabled={disabled}>
        <legend>New local attestation</legend>
        {targetRevision ? (
          <div className="card stack" style={{ padding: '12px 14px' }} aria-label="Selected target revision">
            <div className="row between">
              <strong>Target: {targetRevision.id} · Version {targetRevision.version} · {targetRevision.title || 'Untitled'}</strong>
              <span className="badge">
                {latestOfTarget?.revisionId === targetRevision.revisionId ? 'Latest revision' : `Historical (latest is v${latestOfTarget?.version ?? '?'})`}
              </span>
            </div>
            <small className="muted">Revision ID: <code>{targetRevision.revisionId}</code> · Created {targetRevision.createdAt.slice(0, 10)}{targetRevision.archived ? ' · Archived' : ''}</small>
          </div>
        ) : (
          <p className="notice warning" role="status">No node revision is currently selected. Explicitly choose the exact node revision you assessed below.</p>
        )}
        <label className="field">
          Exact node revision
          <select required value={draft.revisionId} onChange={event => onPatch({ revisionId: event.target.value })}>
            <option value="">Choose a revision</option>
            {nodes.map(node => (
              <optgroup key={node.id} label={`${node.title || node.id} · ${node.id}`}>
                {vault.nodes.filter(item => item.id === node.id).sort((a, b) => b.version - a.version).map(item => (
                  <option key={item.revisionId} value={item.revisionId}>
                    Version {item.version} · {item.createdAt.slice(0, 10)} · {item.revisionId.slice(0, 8)}{item.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="field-grid">
          <label className="field">
            Attestation kind
            <select value={draft.kind} onChange={event => onPatch({ kind: event.target.value as ReviewRecord['kind'], outcome: event.target.value === 'expert' ? 'changes-requested' : 'unsuccessful' })}>
              <option value="expert">Expert review</option>
              <option value="replication">Physical replication</option>
            </select>
          </label>
          <label className="field">
            Outcome
            <select value={draft.outcome} onChange={event => onPatch({ outcome: event.target.value as ReviewRecord['outcome'] })}>
              {draft.kind === 'expert' ? (
                <><option value="changes-requested">Changes requested</option><option value="approved">Approved</option></>
              ) : (
                <><option value="unsuccessful">Unsuccessful</option><option value="successful">Successful under recorded conditions</option></>
              )}
            </select>
          </label>
        </div>
        <div className="field-grid">
          <label className="field">Reviewer / experimenter name<input required value={draft.reviewer} onChange={event => onPatch({ reviewer: event.target.value })} /></label>
          <label className="field">Actual observation / review date<input type="date" value={(draft.observedAt ?? '').slice(0, 10)} onChange={event => onPatch({ observedAt: event.target.value })} /></label>
        </div>
        <label className="field">
          Relevant qualifications and experience
          <textarea required rows={3} value={draft.qualification} onChange={event => onPatch({ qualification: event.target.value })} placeholder="Specific expertise, relevant practice, credentials and how they relate to this procedure" />
        </label>
        <label className="field">
          Optional contextual ORCID iD (does not verify identity)
          <input value={draft.orcid ?? ''} onChange={event => onPatch({ orcid: event.target.value })} placeholder="0000-0000-0000-0000" />
        </label>
        <label className="row">
          <input type="checkbox" checked={draft.independent} onChange={event => onPatch({ independent: event.target.checked })} />
          {' '}I declare this review or replication independent of the node&apos;s authorship.
        </label>
        {!draft.independent && <p className="muted">Non-independent reports are retained as evidence but cannot raise an evidence tier.</p>}
        <label className="field">
          Findings and limitations
          <textarea required rows={4} value={draft.notes} onChange={event => onPatch({ notes: event.target.value })} placeholder="Claims assessed, discrepancies, unresolved uncertainty, and reasons for the outcome" />
        </label>
        {draft.kind === 'replication' && (
          <>
            <p className="notice">A complete, independent expert approval must already be recorded for this exact revision before a replication report can be saved.</p>
            <label className="field">Conditions and materials<textarea required rows={3} value={draft.conditions} onChange={event => onPatch({ conditions: event.target.value })} placeholder="Environment, material properties, tools, operators, substitutions, and sample size" /></label>
            <label className="field">Measurements and results<textarea required rows={3} value={draft.measurements} onChange={event => onPatch({ measurements: event.target.value })} placeholder="Measured values, units, methods, and success criteria" /></label>
            <label className="field">Measurement uncertainty<input value={draft.uncertainty ?? ''} onChange={event => onPatch({ uncertainty: event.target.value })} placeholder="Error bars, tolerance, sample variance, or calibration limits" /></label>
            <label className="field">Deviations from this revision<textarea required rows={3} value={draft.deviations} onChange={event => onPatch({ deviations: event.target.value })} placeholder="Document deviations, or explicitly state that none occurred" /></label>
          </>
        )}
        <label className="field">
          Evidence URL
          <input type="url" required={draft.kind === 'replication'} value={draft.evidenceUrl} onChange={event => onPatch({ evidenceUrl: event.target.value })} placeholder="https://… (report, dataset, recording, or review)" />
        </label>
        <p className="muted">A successful attempt supports replication under the recorded conditions. It does not establish universal validity or certify safety. This record is immutable after saving.</p>
      </fieldset>
      <ErrorList diagnostics={diagnostics} />
      <div className="row">
        <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save local attestation'}</button>
        <button type="button" className="button secondary" disabled={disabled} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
});

export default AttestationForm;
