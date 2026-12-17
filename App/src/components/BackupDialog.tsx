import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, BookOpen, Check, Download, ExternalLink, FileJson, PackageCheck, Upload, X } from 'lucide-react';
import type { Diagnostic, EvidenceTier, Vault } from '../model';
import { IS_DEMO, PACK_NAME, REFERENCE_INDEX } from '../demo';
import {
  assembleMultipartBackup,
  type ConflictResolutionAction,
  type ConflictResolutionMap,
  convertOversizedBackupToMultipart,
  createImportSession,
  createLargeArchiveSession,
  type ImportConflict,
  ImportConflictError,
  type ImportConflictEntityType,
  type ImportPreview,
  type ImportSession,
  inspectBackupSize,
  MAX_IMPORT_BYTES,
  MAX_LARGE_ARCHIVE_BYTES,
  measureUtf8Bytes,
  previewImportSession,
  previewPublicationExport,
  serializeMultipartBackup,
} from '../transfer';

export interface PausedImportState {
  filename: string;
  text: string;
  session: ImportSession;
  baseRevision: number;
  resolutions: ConflictResolutionMap;
  inspectedLabel?: string;
}

export interface ConflictInspectTarget {
  entityType: ImportConflictEntityType;
  entityId: string;
  targetNodeId?: string;
  version?: number;
  displayName: string;
}

interface BackupDialogProps {
  vault: Vault;
  onImport: (next: Vault) => Promise<void>;
  onClose: () => void;
  busy: boolean;
  initialImport?: PausedImportState | null;
  onInspectTarget?: (target: ConflictInspectTarget, pausedState: PausedImportState) => boolean;
}

function inspectLabel(conflict: ImportConflict): string | null {
  if (conflict.entityType === 'review') {
    return `Open ${conflict.entityId} in Evidence`;
  }
  if (conflict.entityType === 'node') {
    return `Open ${conflict.targetNodeId ?? conflict.entityId} in workspace`;
  }
  if (conflict.entityType === 'glossary' || conflict.entityType === 'taxonomy-proposal') {
    return `Open ${conflict.entityId} in Glossary`;
  }
  if (conflict.entityType === 'source') {
    return `Open ${conflict.entityId} in Sources`;
  }
  return null;
}

function conflictKindLabel(kind: ImportConflict['kind']): string {
  if (kind.endsWith('-branch')) return 'Version branch conflict';
  if (kind.endsWith('-revision')) return 'Same revision ID, different content';
  if (kind === 'source') return 'Source ID conflict';
  if (kind === 'review') return 'Review ID conflict';
  if (kind === 'dependent-reference') return 'Pinned dependent ambiguity';
  if (kind === 'citation-context') return 'Citation context shift';
  if (kind === 'legacy-alias') return 'Legacy alias conflict';
  return 'Record conflict';
}

function resolutionCopy(action: ConflictResolutionAction, conflict: ImportConflict): { label: string; hint: string } {
  if (action === 'keep-existing') {
    return {
      label: 'Keep existing',
      hint: 'Preserve your workspace record and skip this incoming revision.',
    };
  }
  if (action === 'accept-as-new-version') {
    const nextVer = conflict.proposedNextVersion ?? (conflict.version ?? 1) + 1;
    return {
      label: `Accept proposed as v${nextVer}`,
      hint: `Keep v${conflict.version ?? 1} in immutable history and append the proposed content as v${nextVer}.`,
    };
  }
  if (action === 'rebind-to-existing') {
    return {
      label: 'Bind to existing local record',
      hint: 'Adopt this incoming record while binding the affected pin or citation to the existing local workspace record.',
    };
  }
  if (action === 'skip-record') {
    return {
      label: 'Skip incoming record',
      hint: 'Omit this dependent/affected incoming revision so no reference silently changes meaning.',
    };
  }
  if (action === 'accept-incoming') {
    return {
      label: 'Accept incoming mapping',
      hint: 'Record this incoming legacy identifier mapping in the workspace ledger.',
    };
  }
  return {
    label: 'Import as separate copy',
    hint: 'Keep your existing record unchanged and import the proposed record under a new ID.',
  };
}

function evaluateImportSession(
  session: ImportSession,
  vault: Vault,
  resolutions: ConflictResolutionMap = {},
) {
  try {
    return {
      preview: previewImportSession(session, vault, Object.keys(resolutions).length ? resolutions : undefined),
      conflictError: null as ImportConflictError | null,
      error: '',
    };
  } catch (e) {
    if (e instanceof ImportConflictError) {
      return {
        preview: null as ImportPreview | null,
        conflictError: e,
        error: '',
      };
    }
    return {
      preview: null as ImportPreview | null,
      conflictError: null as ImportConflictError | null,
      error: e instanceof Error ? e.message : 'Cannot preview this archive.',
    };
  }
}

function formatMiB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB (${bytes.toLocaleString()} bytes)`;
}

function ExpandableDiffValue({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = value.length > 360;
  const shown = !long || expanded ? value : `${value.slice(0, 359)}…`;
  return (
    <div className="stack" style={{ gap: '6px' }}>
      <p className="preserve-lines">{shown}</p>
      {long && (
        <button type="button" className="link-btn" onClick={() => setExpanded(e => !e)}>
          {expanded ? 'Collapse text' : `Show full text (${value.length} chars)`}
        </button>
      )}
    </div>
  );
}

const NOTES_PER_PAGE = 25;

function DiagnosticsPanel({
  title,
  diagnostics,
  defaultOpen = false,
}: {
  title: string;
  diagnostics: Diagnostic[];
  defaultOpen?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | 'errors' | 'warnings'>('all');
  const [page, setPage] = useState(1);

  const errors = diagnostics.filter(d => d.severity === 'error');
  const warnings = diagnostics.filter(d => d.severity === 'warning');
  const filtered = filter === 'errors' ? errors : filter === 'warnings' ? warnings : diagnostics;
  const totalPages = Math.max(1, Math.ceil(filtered.length / NOTES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * NOTES_PER_PAGE, safePage * NOTES_PER_PAGE);

  if (!diagnostics.length) return null;
  return (
    <details open={defaultOpen || errors.length > 0}>
      <summary>{title} ({errors.length} error{errors.length === 1 ? '' : 's'} · {warnings.length} warning{warnings.length === 1 ? '' : 's'})</summary>
      <div className="stack">
        <div className="row">
          <button type="button" className="button secondary compact" onClick={() => { setFilter('all'); setPage(1); }}>All ({diagnostics.length})</button>
          <button type="button" className="button secondary compact" onClick={() => { setFilter('errors'); setPage(1); }}>Errors ({errors.length})</button>
          <button type="button" className="button secondary compact" onClick={() => { setFilter('warnings'); setPage(1); }}>Warnings ({warnings.length})</button>
        </div>
        <ul className="diagnostics">
          {slice.map((d, i) => <li key={i} className={d.severity}><strong>{d.path}</strong>: {d.message}</li>)}
        </ul>
        {totalPages > 1 && (
          <div className="row">
            <button type="button" className="button secondary compact" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button>
            <span className="muted">Page {safePage} of {totalPages}</span>
            <button type="button" className="button secondary compact" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Next</button>
          </div>
        )}
      </div>
    </details>
  );
}

export default function BackupDialog({ vault, onImport, onClose, busy, initialImport, onInspectTarget }: BackupDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const loadSeqRef = useRef(0);

  const [initialState] = useState(() => {
    if (!initialImport?.session) return null;
    return evaluateImportSession(initialImport.session, vault, initialImport.resolutions);
  });

  const [session, setSession] = useState<ImportSession | null>(() => initialImport?.session ?? null);
  const [text, setText] = useState(() => initialImport?.text ?? '');
  const [filename, setFilename] = useState(() => initialImport?.filename ?? '');
  const [pausedRevision, setPausedRevision] = useState<number | null>(() => initialImport?.baseRevision ?? null);
  const [error, setError] = useState(() => initialState?.error ?? '');
  const [success, setSuccess] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(() => initialState?.preview ?? null);
  const [conflictError, setConflictError] = useState<ImportConflictError | null>(() => initialState?.conflictError ?? null);
  const [resolutions, setResolutions] = useState<ConflictResolutionMap>(() => initialImport?.resolutions ?? {});
  const [oversizedOffer, setOversizedOffer] = useState<{ filename: string; rawText: string; byteLength: number } | null>(null);

  const [pubMinTier, setPubMinTier] = useState<EvidenceTier>('Draft');
  const [pubExcludeUnacceptedAi, setPubExcludeUnacceptedAi] = useState(true);
  const [pubIncludeArchived, setPubIncludeArchived] = useState(false);
  const [pubPackageMode, setPubPackageMode] = useState<'self-contained' | 'manifest-only'>('self-contained');
  const [pubRedactPersonal, setPubRedactPersonal] = useState(false);
  const [pubIncludePrivateNotes, setPubIncludePrivateNotes] = useState(false);
  const [pubIncludeEvidenceUrls, setPubIncludeEvidenceUrls] = useState(false);

  const [loadingPack, setLoadingPack] = useState(false);
  const [showLargeRoute, setShowLargeRoute] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    return () => { loadSeqRef.current += 1; };
  }, []);

  const backupSizeInfo = useMemo(() => {
    try { return inspectBackupSize(vault); }
    catch { return null; }
  }, [vault]);

  const pubPreview = useMemo(() => {
    try {
      return previewPublicationExport(vault, {
        publicationVersion: 2,
        packageMode: pubPackageMode,
        minTier: pubMinTier,
        excludeUnacceptedAi: pubExcludeUnacceptedAi,
        includeArchived: pubIncludeArchived,
        redactPersonalIdentifiers: pubRedactPersonal,
        includePrivateNotes: pubIncludePrivateNotes,
        includeEvidenceUrls: pubIncludeEvidenceUrls,
      });
    } catch {
      return null;
    }
  }, [vault, pubPackageMode, pubMinTier, pubExcludeUnacceptedAi, pubIncludeArchived, pubRedactPersonal, pubIncludePrivateNotes, pubIncludeEvidenceUrls]);

  // Dynamic session preview that recomputes proposed versions and catches secondary dependent/citation ambiguities live.
  const liveAnalysis = useMemo(() => {
    if (!session) return null;
    return evaluateImportSession(session, vault, resolutions);
  }, [session, vault, resolutions]);

  const activeConflicts = useMemo(
    () => liveAnalysis?.conflictError?.conflicts ?? conflictError?.conflicts ?? [],
    [liveAnalysis, conflictError],
  );
  const activeConflictError = liveAnalysis?.conflictError ?? conflictError;
  const activePreview = liveAnalysis?.preview ?? preview;
  const activeResolvedError = liveAnalysis?.error ?? '';

  const allResolved = useMemo(
    () => activeConflicts.length > 0 && activeConflicts.every(c => {
      const action = resolutions[c.key];
      return Boolean(action && c.allowedResolutions.includes(action));
    }),
    [activeConflicts, resolutions],
  );

  const destinationMovedSincePause = pausedRevision !== null && pausedRevision !== vault.revision;

  function resetImportState() {
    setLoadingPack(false);
    setSession(null);
    setText('');
    setFilename('');
    setPausedRevision(null);
    setPreview(null);
    setConflictError(null);
    setResolutions({});
    setOversizedOffer(null);
    setError('');
  }

  function applySessionPreview(nextSession: ImportSession, name: string, rawText: string) {
    const result = evaluateImportSession(nextSession, vault, {});
    setSuccess('');
    setOversizedOffer(null);
    setFilename(name);
    setText(rawText);
    setSession(nextSession);
    setPausedRevision(vault.revision);
    setPreview(result.preview);
    setConflictError(result.conflictError);
    setResolutions({});
    setError(result.error);
  }

  function downloadFile(content: string, name: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function download() {
    try {
      const info = backupSizeInfo ?? inspectBackupSize(vault);
      downloadFile(info.json, `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}.json`);
      if (info.exceedsStandardLimit) {
        setSuccess(`Backup downloaded (${formatMiB(info.byteLength)}). Because it exceeds 20 MiB, also keep a multipart archive for standard browser restore.`);
      } else {
        setSuccess(`Backup prepared (${formatMiB(info.byteLength)}). Keep a copy outside this browser.`);
      }
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Backup could not be created.'); }
  }

  function downloadMultipart() {
    try {
      const bundle = serializeMultipartBackup(vault);
      downloadFile(bundle.manifestJson, `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}.manifest.json`);
      bundle.parts.forEach((part, idx) => {
        setTimeout(() => downloadFile(part.json, part.filename), (idx + 1) * 80);
      });
      setSuccess(`Multipart backup prepared: 1 manifest + ${bundle.parts.length} verified parts (${formatMiB(bundle.manifest.totalPayloadBytes)} total).`);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Multipart backup could not be created.'); }
  }

  function downloadPublication() {
    try {
      const result = pubPreview ?? previewPublicationExport(vault, {
        publicationVersion: 2,
        packageMode: pubPackageMode,
        minTier: pubMinTier,
        excludeUnacceptedAi: pubExcludeUnacceptedAi,
        includeArchived: pubIncludeArchived,
        redactPersonalIdentifiers: pubRedactPersonal,
        includePrivateNotes: pubIncludePrivateNotes,
        includeEvidenceUrls: pubIncludeEvidenceUrls,
      });
      downloadFile(result.json, `human-vault-publication-${new Date().toISOString().slice(0, 10)}.json`);
      setSuccess(`FAIR publication package prepared (${result.includedNodeCount} nodes, ${result.includedGlossaryCount} terms, ${result.includedSourceCount} sources).`);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Publication export could not be created.'); }
  }

  async function previewBundledKnowledgeBase() {
    const seq = ++loadSeqRef.current;
    resetImportState();
    setSuccess('');
    setLoadingPack(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/knowledge-base.json`);
      if (seq !== loadSeqRef.current) return;
      if (!response.ok) throw new Error('Could not load the bundled reference knowledge base.');
      const contents = await response.text();
      if (seq !== loadSeqRef.current) return;
      const nextSession = createImportSession(contents, { maxBytes: MAX_IMPORT_BYTES });
      applySessionPreview(nextSession, `knowledge-base.json (${PACK_NAME})`, contents);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Could not preview the bundled knowledge base.');
    } finally {
      if (seq === loadSeqRef.current) setLoadingPack(false);
    }
  }

  async function previewFile(file: File | undefined) {
    if (!file) return;
    const seq = ++loadSeqRef.current;
    resetImportState();
    setSuccess('');
    setFilename(file.name);
    try {
      const contents = await file.text();
      if (seq !== loadSeqRef.current) return;
      const byteLength = measureUtf8Bytes(contents);
      if (byteLength > MAX_IMPORT_BYTES) {
        if (byteLength <= MAX_LARGE_ARCHIVE_BYTES) {
          setOversizedOffer({ filename: file.name, rawText: contents, byteLength });
          setError(`"${file.name}" is ${formatMiB(byteLength)}, which exceeds the ordinary 20 MiB (20,971,520-byte) import limit. Use the Bounded Large-Archive Recovery action below to verify or convert it safely.`);
        } else {
          setError(`"${file.name}" is ${formatMiB(byteLength)}, exceeding the ${Math.round(MAX_LARGE_ARCHIVE_BYTES / (1024 * 1024))} MiB bounded recovery ceiling.`);
        }
        return;
      }
      const nextSession = createImportSession(contents, { maxBytes: MAX_IMPORT_BYTES });
      applySessionPreview(nextSession, file.name, contents);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Cannot read this file.');
    }
  }

  function recoverOversizedRaw() {
    if (!oversizedOffer) return;
    try {
      const nextSession = createLargeArchiveSession(oversizedOffer.rawText);
      applySessionPreview(nextSession, `${oversizedOffer.filename} (bounded large archive)`, oversizedOffer.rawText);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not prepare large archive recovery.');
    }
  }

  function convertOversizedToMultipartDownload() {
    if (!oversizedOffer) return;
    try {
      const bundle = convertOversizedBackupToMultipart(oversizedOffer.rawText);
      downloadFile(bundle.manifestJson, `${oversizedOffer.filename.replace(/\.json$/i, '')}.manifest.json`);
      bundle.parts.forEach((part, idx) => {
        setTimeout(() => downloadFile(part.json, part.filename), (idx + 1) * 80);
      });
      setSuccess(`Converted oversized archive into 1 manifest + ${bundle.parts.length} verified multipart JSON files.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert oversized archive.');
    }
  }

  async function previewMultipartFiles(fileList: FileList | null) {
    if (!fileList || !fileList.length) return;
    const seq = ++loadSeqRef.current;
    resetImportState();
    setSuccess('');
    try {
      const contents = await Promise.all(Array.from(fileList, f => f.text()));
      if (seq !== loadSeqRef.current) return;
      const assembled = assembleMultipartBackup(contents, { maxArchiveBytes: MAX_LARGE_ARCHIVE_BYTES });
      const nextSession = createLargeArchiveSession(assembled);
      applySessionPreview(nextSession, `Multipart archive (${fileList.length} files)`, assembled);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Could not assemble multipart archive.');
    }
  }

  async function commitResolvedPreview(resolved: ImportPreview) {
    if (resolved.diagnostics.some(d => d.severity === 'error')) {
      setError('Resolve the validation errors before importing.');
      return;
    }
    if (resolved.noChanges) {
      resetImportState();
      setSuccess('Already up to date. Every incoming record already matches this workspace; no commit was made.');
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

  function applyBulkAction(mode: 'keep' | 'accept') {
    const next: ConflictResolutionMap = { ...resolutions };
    for (const conflict of activeConflicts) {
      if (mode === 'keep') {
        if (conflict.allowedResolutions.includes('keep-existing')) next[conflict.key] = 'keep-existing';
        else if (conflict.allowedResolutions.includes('skip-record')) next[conflict.key] = 'skip-record';
      } else if (conflict.recommendedResolution && conflict.allowedResolutions.includes(conflict.recommendedResolution)) {
        next[conflict.key] = conflict.recommendedResolution;
      } else if (conflict.allowedResolutions.includes('accept-as-new-version')) {
        next[conflict.key] = 'accept-as-new-version';
      } else if (conflict.allowedResolutions.includes('import-as-copy')) {
        next[conflict.key] = 'import-as-copy';
      } else if (conflict.allowedResolutions.includes('rebind-to-existing')) {
        next[conflict.key] = 'rebind-to-existing';
      } else if (conflict.allowedResolutions.includes('accept-incoming')) {
        next[conflict.key] = 'accept-incoming';
      } else {
        next[conflict.key] = conflict.allowedResolutions[0];
      }
    }
    setResolutions(next);
  }

  const bulkSummaryNote = useMemo(() => {
    const recommendedKeep = activeConflicts.filter(c => c.recommendedResolution === 'keep-existing').length;
    const generic = activeConflicts.filter(c => !c.recommendedResolution);
    const adoptCount = generic.filter(c => c.allowedResolutions.includes('accept-as-new-version')).length;
    const copyCount = generic.filter(c => !c.allowedResolutions.includes('accept-as-new-version') && c.allowedResolutions.includes('import-as-copy')).length;
    const keepOnlyCount = generic.filter(c => c.allowedResolutions.length === 1 && c.allowedResolutions[0] === 'keep-existing').length;
    const parts: string[] = [];
    if (adoptCount) parts.push(`${adoptCount} new version`);
    if (copyCount) parts.push(`${copyCount} copy`);
    if (recommendedKeep) parts.push(`${recommendedKeep} unchanged source${recommendedKeep === 1 ? '' : 's'} kept`);
    if (keepOnlyCount) parts.push(`${keepOnlyCount} kept existing only`);
    return parts.length ? parts.join(' · ') : '';
  }, [activeConflicts]);

  return (
    <dialog
      ref={dialog}
      className={`backup-dialog${activeConflictError ? ' has-conflicts' : ''}`}
      onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
      aria-labelledby="backup-title"
    >
      <div className="panel-header">
        <div>
          <span className="eyebrow">DATA OWNERSHIP</span>
          <h2 id="backup-title">Back up, publish &amp; restore</h2>
        </div>
        <button className="icon-button" aria-label="Close backup dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
      </div>
      <div className="stack dialog-body">
        <p className="muted">Your collection lives in this browser. A full backup includes every revision, source, glossary entry, review, taxonomy proposal, legacy alias, and graph position. Keep it private because it also includes reviewer names and source check notes.</p>

        <div className="backup-action">
          <div className="empty-icon"><Download size={23} /></div>
          <div style={{ flex: 1 }}>
            <h3>Take your archive with you</h3>
            <p>
              {vault.nodes.length} node revisions · {vault.glossary.length} glossary revisions · {vault.sources.length} sources
              {!!vault.sourceChecks?.length && ` · ${vault.sourceChecks.length} source check${vault.sourceChecks.length === 1 ? '' : 's'}`}
              {backupSizeInfo ? ` · Exact size: ${formatMiB(backupSizeInfo.byteLength)}` : ''}
            </p>
            {backupSizeInfo && (
              <p className={backupSizeInfo.exceedsStandardLimit ? 'conflict-reason' : 'muted'}>
                {backupSizeInfo.exceedsStandardLimit
                  ? 'Exceeds the 20 MiB ordinary single-file import limit — download Multipart Archive below for guaranteed restore compatibility.'
                  : 'Compatible with ordinary 20 MiB single-file restore.'}
              </p>
            )}
          </div>
          <div className="row">
            <button type="button" className="button primary" onClick={download}><Download size={16} /> Download JSON</button>
            <button type="button" className="button secondary compact" onClick={downloadMultipart}>Download multipart archive</button>
          </div>
        </div>

        <details>
          <summary>FAIR Publication Export (v2) &amp; JSON Schemas</summary>
          <div className="stack">
            <p className="muted">Export a citation-ready snapshot with CC BY 4.0 metadata, exact prerequisite revision closure, glossary manifests, and distribution allowlists — distinct from private workspace backups.</p>
            <div className="field-grid">
              <label className="field">
                Minimum evidence tier
                <select value={pubMinTier} onChange={e => setPubMinTier(e.target.value as EvidenceTier)}>
                  <option value="Draft">Draft (all)</option>
                  <option value="Internally consistent">Internally consistent</option>
                  <option value="Expert reviewed">Expert reviewed</option>
                  <option value="Physically replicated">Physically replicated</option>
                </select>
              </label>
              <label className="field">
                Package mode
                <select value={pubPackageMode} onChange={e => setPubPackageMode(e.target.value as 'self-contained' | 'manifest-only')}>
                  <option value="self-contained">Self-contained (bundle required prerequisites &amp; terms)</option>
                  <option value="manifest-only">Manifest-only (list filtered context externally)</option>
                </select>
              </label>
            </div>
            <div className="field-grid">
              <div className="stack" style={{ gap: '8px' }}>
                <label className="check-label"><input type="checkbox" checked={pubExcludeUnacceptedAi} onChange={e => setPubExcludeUnacceptedAi(e.target.checked)} /> Exclude unaccepted AI claims (strict)</label>
                <label className="check-label"><input type="checkbox" checked={pubIncludeArchived} onChange={e => setPubIncludeArchived(e.target.checked)} /> Include archived nodes</label>
              </div>
              <div className="stack" style={{ gap: '8px' }}>
                <label className="check-label"><input type="checkbox" checked={pubRedactPersonal} onChange={e => {
                  setPubRedactPersonal(e.target.checked);
                  if (e.target.checked) setPubIncludePrivateNotes(false);
                }} /> Redact personal names &amp; ORCID iDs</label>
                <label className="check-label"><input type="checkbox" disabled={pubRedactPersonal} checked={pubIncludePrivateNotes} onChange={e => setPubIncludePrivateNotes(e.target.checked)} /> Include source notes &amp; change notes</label>
                {pubRedactPersonal && <small className="muted">Redaction omits these notes because they can identify reviewers.</small>}
                <label className="check-label"><input type="checkbox" checked={pubIncludeEvidenceUrls} onChange={e => setPubIncludeEvidenceUrls(e.target.checked)} /> Include review evidence URLs</label>
              </div>
            </div>
            {pubPreview && (
              <div className="card stack" style={{ padding: '12px 14px' }}>
                <div className="row between">
                  <strong><PackageCheck size={15} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Publication preview</strong>
                  <span className="muted">{formatMiB(pubPreview.byteLength)}</span>
                </div>
                <p className="muted">
                  Includes {pubPreview.includedNodeCount} nodes, {pubPreview.includedGlossaryCount} terms, {pubPreview.includedSourceCount} sources, {pubPreview.includedReviewCount} reviews.
                  {pubPreview.excludedRoots.length > 0 ? ` Excluded ${pubPreview.excludedRoots.length} root(s) due to filter/missing context.` : ''}
                </p>
                {pubPreview.disclosures.map((d, i) => <small key={i} className="muted">• {d}</small>)}
                {pubPreview.excludedRoots.length > 0 && (
                  <details>
                    <summary>Excluded roots ({pubPreview.excludedRoots.length})</summary>
                    <ul className="diagnostics">
                      {pubPreview.excludedRoots.map(r => <li key={r.revisionId}><strong>{r.nodeId} v{r.version}</strong> ({r.title}): {r.reason}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}
            <div className="row">
              <button type="button" className="button secondary" onClick={downloadPublication}><Download size={15} /> Download publication package</button>
              <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noopener noreferrer">Workspace Schema v2 <ExternalLink size={14} /></a>
              <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-publication-v2.schema.json`} target="_blank" rel="noopener noreferrer">Publication Schema v2 <ExternalLink size={14} /></a>
            </div>
          </div>
        </details>

        <div className="section-heading"><h3>Import an archive</h3><span className="badge">Preview first</span></div>
        <p className="muted">Preview the bundled collection, a Human Vault backup or an older Civilization Kernel export. Single-file backups support up to 20 MiB (20,971,520 UTF-8 bytes).</p>
        <div className="backup-action">
          <div className="empty-icon"><BookOpen size={21} /></div>
          <div>
            <h3>{PACK_NAME} ({REFERENCE_INDEX.length} nodes)</h3>
            <p>Unreviewed AI drafts with sources and prerequisites.{IS_DEMO && ' Safety-critical nodes are excluded.'}</p>
          </div>
          <button type="button" className="button secondary" disabled={busy || loadingPack} onClick={() => void previewBundledKnowledgeBase()}>
            {loadingPack ? 'Loading…' : 'Preview knowledge pack'}
          </button>
        </div>

        <label className="upload-zone">
          <Upload size={24} />
          <strong>Choose a JSON archive</strong>
          <span>{filename || 'Up to 20 MiB (20,971,520 bytes)'}</span>
          <input aria-label="Choose JSON archive" type="file" accept=".json,application/json" disabled={busy} onChange={e => void previewFile(e.target.files?.[0])} />
        </label>

        {oversizedOffer && (
          <div className="card stack" role="region" aria-label="Oversized backup recovery">
            <p className="conflict-reason"><strong>Bounded Large-Archive Recovery:</strong> {oversizedOffer.filename} ({formatMiB(oversizedOffer.byteLength)}) exceeds 20 MiB. You can inspect &amp; restore it directly via the bounded 128 MiB route or split it into verified multipart chunks.</p>
            <div className="row">
              <button type="button" className="button primary compact" onClick={recoverOversizedRaw}>Preview via bounded large-archive route</button>
              <button type="button" className="button secondary compact" onClick={convertOversizedToMultipartDownload}>Convert to multipart archive</button>
            </div>
          </div>
        )}

        <details open={showLargeRoute}>
          <summary onClick={() => setShowLargeRoute(v => !v)}>Bounded Large-Archive / Multipart Recovery (for archives &gt; 20 MiB)</summary>
          <div className="stack">
            <p className="muted">Select the multipart manifest together with all part files (in any order). All SHA-256 digests, byte counts, and schema rules are verified before committing any record.</p>
            <label className="upload-zone">
              <Upload size={20} />
              <strong>Choose multipart manifest + part JSON files</strong>
              <span>Up to 128 MiB assembled payload</span>
              <input aria-label="Choose multipart backup files" type="file" multiple accept=".json,application/json" disabled={busy} onChange={e => void previewMultipartFiles(e.target.files)} />
            </label>
          </div>
        </details>

        {destinationMovedSincePause && (session || activeConflictError) && (
          <div role="alert" className="banner warning">
            <span>Workspace changed in another save or tab (revision {pausedRevision} → {vault.revision}) while this preview was paused. Differences below reflect the latest workspace; reconfirm before applying.</span>
            <button type="button" className="button secondary compact" onClick={() => setPausedRevision(vault.revision)}>Acknowledge current workspace</button>
          </div>
        )}

        {activePreview && !activeConflictError && (
          <section className="card stack">
            <div className="row between">
              <div className="row">
                <FileJson size={20} />
                <strong>Import preview</strong>
                {activePreview.migrated && <span className="badge draft">Legacy migration</span>}
              </div>
              {activePreview.noChanges && <span className="badge consistent">Already up to date</span>}
            </div>
            <p>{activePreview.summary}</p>
            {activePreview.skippedReviews && activePreview.skippedReviews.length > 0 && (
              <div className="notice warning stack">
                <strong>{activePreview.skippedReviews.length} incoming review(s) skipped to preserve evidence honesty:</strong>
                <ul className="diagnostics">
                  {activePreview.skippedReviews.map(sr => (
                    <li key={sr.reviewId}><code>{sr.reviewId}</code> ({sr.reviewer}, {sr.kind} · {sr.outcome}) on {sr.targetNodeId ?? sr.targetRevisionId}: {sr.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            <DiagnosticsPanel title="Validation notes" diagnostics={activePreview.diagnostics} />
            <button
              type="button"
              className="button primary"
              disabled={busy || activePreview.diagnostics.some(d => d.severity === 'error') || destinationMovedSincePause}
              onClick={() => void commitResolvedPreview(activePreview)}
            >
              <Upload size={16} />{busy ? 'Saving…' : 'Import these records'}
            </button>
          </section>
        )}

        {activeConflictError && (
          <section className="card stack" aria-label="Import conflict resolver">
            <div className="row between">
              <div className="row">
                <AlertTriangle size={20} />
                <strong>{activeConflicts.length} import conflict{activeConflicts.length === 1 ? '' : 's'} detected — no records changed yet</strong>
              </div>
              <span className="badge draft">{Object.keys(resolutions).filter(k => activeConflicts.some(c => c.key === k)).length} / {activeConflicts.length} chosen</span>
            </div>
            {activeConflictError.knownPackDivergence && (
              <div className="notice">
                <span><strong>{activeConflictError.knownPackDivergence.title}:</strong> {activeConflictError.knownPackDivergence.description}</span>
              </div>
            )}
            <p className="muted">Compare what is currently in your workspace with what the incoming archive proposes, jump straight to any affected record to inspect it in full, and choose how to resolve each conflict without overwriting history.</p>

            {activeConflicts.length > 1 && (
              <div className="row between">
                <div className="row">
                  <button type="button" className="button secondary compact" onClick={() => applyBulkAction('keep')}>Keep all existing</button>
                  <button type="button" className="button secondary compact" onClick={() => applyBulkAction('accept')}>Accept all proposed as new versions</button>
                </div>
                {bulkSummaryNote && <small className="muted">Bulk accept: {bulkSummaryNote}</small>}
              </div>
            )}

            <div className="stack">
              {activeConflicts.map(conflict => {
                const jumpLabel = inspectLabel(conflict);
                const chosen = resolutions[conflict.key];
                return (
                  <article key={conflict.key} className="conflict-card stack">
                    <div className="conflict-header">
                      <div className="stack" style={{ gap: '6px' }}>
                        <div className="row">
                          <h4>{conflict.displayName}</h4>
                          <span className="badge">{conflict.entityType}</span>
                          <span className="badge draft">{conflictKindLabel(conflict.kind)}</span>
                        </div>
                      </div>
                      {jumpLabel && onInspectTarget && (
                        <button
                          type="button"
                          className="button secondary compact"
                          onClick={() => {
                            if (!session) return;
                            onInspectTarget(
                              {
                                entityType: conflict.entityType,
                                entityId: conflict.entityId,
                                targetNodeId: conflict.targetNodeId,
                                version: conflict.version,
                                displayName: conflict.displayName,
                              },
                              { filename, text, session, baseRevision: vault.revision, resolutions },
                            );
                          }}
                        >
                          {jumpLabel} <ArrowUpRight size={14} />
                        </button>
                      )}
                    </div>

                    <p className="conflict-reason"><strong>Why it conflicts:</strong> {conflict.reason}</p>

                    <div className="conflict-meta-grid">
                      <div className="conflict-meta-box">
                        <span className="eyebrow">CURRENT IN WORKSPACE</span>
                        <p>
                          {conflict.existingMeta.version ? `v${conflict.existingMeta.version} · ` : ''}
                          {conflict.existingMeta.state ? `${conflict.existingMeta.state} · ` : ''}
                          {conflict.existingMeta.author || 'Unknown author'}
                          {conflict.existingMeta.createdAt ? ` · ${conflict.existingMeta.createdAt.slice(0, 10)}` : ''}
                        </p>
                        {conflict.existingMeta.changeNote && <p className="muted">Note: {conflict.existingMeta.changeNote}</p>}
                      </div>
                      <div className="conflict-meta-box">
                        <span className="eyebrow">PROPOSED IN ARCHIVE</span>
                        <p>
                          {conflict.incomingMeta.version ? `v${conflict.incomingMeta.version} · ` : ''}
                          {conflict.incomingMeta.state ? `${conflict.incomingMeta.state} · ` : ''}
                          {conflict.incomingMeta.author || 'Unknown author'}
                          {conflict.incomingMeta.createdAt ? ` · ${conflict.incomingMeta.createdAt.slice(0, 10)}` : ''}
                        </p>
                        {conflict.incomingMeta.changeNote && <p className="muted">Note: {conflict.incomingMeta.changeNote}</p>}
                      </div>
                    </div>

                    {conflict.diffs.length > 0 && (
                      <details open={activeConflicts.length <= 3}>
                        <summary>Compare field differences ({conflict.diffs.length} {conflict.diffs.length === 1 ? 'field' : 'fields'})</summary>
                        <div className="diff-list">
                          {conflict.diffs.map((d, idx) => (
                            <div key={idx} className="diff-item">
                              <div className="row">
                                <strong>{d.field}</strong>
                                {d.note && <span className="muted">({d.note})</span>}
                              </div>
                              <div className="diff-columns">
                                <div className="diff-pane existing">
                                  <span className="eyebrow">CURRENT WORKSPACE</span>
                                  <ExpandableDiffValue value={d.existingValue} />
                                </div>
                                <div className="diff-pane incoming">
                                  <span className="eyebrow">PROPOSED INCOMING</span>
                                  <ExpandableDiffValue value={d.incomingValue} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    <div className="resolution-options" role="radiogroup" aria-label={`Resolution for ${conflict.displayName}`}>
                      {conflict.allowedResolutions.map(action => {
                        const copy = resolutionCopy(action, conflict);
                        const selected = chosen === action;
                        return (
                          <label key={action} className={`resolution-option${selected ? ' selected' : ''}`}>
                            <span className="resolution-option-head">
                              <input
                                type="radio"
                                name={`resolution-${conflict.key}`}
                                checked={selected}
                                onChange={() => setResolutions(prev => ({ ...prev, [conflict.key]: action }))}
                              />
                              <strong>{copy.label}</strong>
                            </span>
                            <span>{copy.hint}</span>
                          </label>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>

            {allResolved && activeResolvedError && (
              <div role="alert" className="notice error">{activeResolvedError}</div>
            )}

            {allResolved && activePreview && (
              <div className="stack">
                <p className="notice">{activePreview.summary}</p>
                {activePreview.diagnostics.some(d => d.severity === 'error') && (
                  <div role="alert" className="notice error">
                    <span>Blocking validation errors prevent applying these resolutions:</span>
                    <ul className="diagnostics">
                      {activePreview.diagnostics.filter(d => d.severity === 'error').map((d, i) => (
                        <li key={i} className="error"><strong>{d.path}</strong>: {d.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {activePreview.skippedReviews && activePreview.skippedReviews.length > 0 && (
                  <div className="notice warning stack">
                    <strong>{activePreview.skippedReviews.length} incoming review(s) skipped (evidence not transferred to changed/kept revisions):</strong>
                    <ul className="diagnostics">
                      {activePreview.skippedReviews.map(sr => (
                        <li key={sr.reviewId}><code>{sr.reviewId}</code> ({sr.reviewer}, {sr.kind} · {sr.outcome}) on {sr.targetNodeId ?? sr.targetRevisionId}: {sr.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <DiagnosticsPanel title="All resolution validation notes" diagnostics={activePreview.diagnostics} />
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || activePreview.diagnostics.some(d => d.severity === 'error') || destinationMovedSincePause}
                  onClick={() => void commitResolvedPreview(activePreview)}
                >
                  <Upload size={16} />{busy ? 'Applying…' : 'Apply resolutions & import'}
                </button>
              </div>
            )}
          </section>
        )}

        {error && <div role="alert" className="notice error">{error}</div>}
        {success && <div role="status" className="notice success"><Check size={16} />{success}</div>}
        <p className="small muted">Clearing browser data removes the local workspace. Linked videos and external documents are not downloaded with the backup.</p>
      </div>
    </dialog>
  );
}
