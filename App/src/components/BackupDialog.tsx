import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ShieldCheck, X } from 'lucide-react';
import { inspectBackupSize, type ImportPreview } from '../transfer';
import BackupExport, { type BackupReceipt } from './backup/BackupExport';
import RecoverySimulator from './backup/RecoverySimulator';
import ConflictResolver from './backup/ConflictResolver';
import ImportControls from './backup/ImportControls';
import ImportSummary from './backup/ImportSummary';
import PublicationExport from './backup/PublicationExport';
import { useImportPreview } from './backup/useImportPreview';
import type { BackupDialogProps, PausedImportState } from './backup/types';

export type { ConflictInspectTarget, PausedImportState } from './backup/types';

export default function BackupDialog({ vault, onImport, onClose, busy, initialImport, onInspectTarget }: BackupDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<PausedImportState | null>(initialImport ?? null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [testing, setTesting] = useState(false);
  const [receipt, setReceipt] = useState<BackupReceipt | null>(null);
  const backup = useMemo(() => {
    try { return inspectBackupSize(vault); }
    catch { return null; }
  }, [vault]);
  const { conflicts, conflictError, preview, analysisError } = useImportPreview(vault, pending);
  const moved = !!pending && pending.baseRevision !== vault.revision;
  const feedback = { setError, setSuccess };

  useEffect(() => { dialog.current?.showModal(); }, []);

  function resetImportState() {
    setPending(null);
    setError('');
    setSuccess('');
  }

  async function commitResolvedPreview(resolved: ImportPreview) {
    if (busy || moved) return;
    if (resolved.diagnostics.some(d => d.severity === 'error')) {
      setError('Resolve the validation errors before importing.');
      return;
    }
    if (resolved.noChanges) {
      resetImportState();
      setSuccess('Already up to date. Every incoming record already matches this workspace. No commit was made.');
      return;
    }
    try {
      await onImport(resolved.vault);
      const count = resolved.appliedResolutions?.length ?? 0;
      resetImportState();
      setSuccess(
        count
          ? `Import saved (${count} conflict${count === 1 ? '' : 's'} resolved). Existing records and immutable history were preserved.`
          : 'Import saved. Existing records and their history were preserved.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed. Your current data is unchanged.');
    }
  }

  const summary = preview && (
    <ImportSummary
      preview={preview}
      resolving={!!conflictError}
      busy={busy}
      blocked={moved}
      onCommit={() => void commitResolvedPreview(preview)}
    />
  );

  return (
    <dialog
      ref={dialog}
      className={`backup-dialog${conflictError && !testing ? ' has-conflicts' : ''}`}
      onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
      aria-labelledby="backup-title"
    >
      <div className="panel-header backup-header">
        <div className="backup-heading">
          <span className="eyebrow">{testing ? 'RECOVERY SIMULATOR' : 'DATA OWNERSHIP'}</span>
          <h2 id="backup-title">{testing ? 'Test a restore' : 'Back up, publish & restore'}</h2>
        </div>
        <button type="button" className="button secondary compact" disabled={busy} onClick={() => {
          dialog.current?.scrollTo(0, 0);
          setTesting(!testing);
        }}>
          {testing ? <><ArrowLeft size={16} /> Back to backups</> : <><ShieldCheck size={16} /> Test a restore</>}
        </button>
        <button className="icon-button" aria-label="Close backup dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
      </div>
      {testing && <RecoverySimulator json={backup?.json} lastChecksum={receipt?.sha256} />}
      <div className="stack dialog-body" hidden={testing}>
        <p className="muted">Your collection lives in this browser. A full backup includes every revision, source, glossary entry, review, taxonomy proposal, legacy alias, and graph position. Keep it private because it also includes reviewer names and source check notes.</p>

        <BackupExport vault={vault} backup={backup} receipt={receipt} onReceipt={setReceipt} {...feedback} />
        <PublicationExport vault={vault} {...feedback} />
        <ImportControls
          {...feedback}
          busy={busy}
          filename={pending?.filename ?? ''}
          reset={resetImportState}
          onPreview={(session, filename) => setPending({ session, filename, baseRevision: vault.revision, resolutions: {} })}
        />
        {moved && (
          <div role="alert" className="banner warning">
            <span>Workspace changed in another save or tab (revision {pending.baseRevision} → {vault.revision}) while this preview was paused. Review the latest differences before applying.</span>
            <button type="button" className="button secondary compact" onClick={() => setPending({ ...pending, baseRevision: vault.revision })}>Acknowledge current workspace</button>
          </div>
        )}
        {pending && conflictError ? (
          <ConflictResolver
            pending={pending}
            activeConflicts={conflicts}
            activeConflictError={conflictError}
            setResolutions={resolutions => setPending({ ...pending, resolutions })}
            onInspectTarget={onInspectTarget}
          >
            {summary}
          </ConflictResolver>
        ) : summary}
        {analysisError && <div role="alert" className="notice error">{analysisError}</div>}
        {error && <div role="alert" className="notice error">{error}</div>}
        {success && <div role="status" className="notice success"><Check size={16} />{success}</div>}
        <p className="small muted">Clearing browser data removes the local workspace. Linked videos and external documents are not downloaded with the backup.</p>
      </div>
    </dialog>
  );
}
