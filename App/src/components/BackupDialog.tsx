import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, BookOpen, Check, Download, ExternalLink, FileJson, Upload, X } from 'lucide-react';
import type { EvidenceTier, Vault } from '../model';
import {
  type ConflictResolutionAction,
  type ConflictResolutionMap,
  type ImportConflict,
  ImportConflictError,
  type ImportConflictEntityType,
  prepareImport,
  serializeBackup,
  serializePublicationExport,
} from '../transfer';

export interface PausedImportState {
  filename: string;
  text: string;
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
  onInspectTarget?: (target: ConflictInspectTarget, pausedState: PausedImportState) => void;
}

function inspectLabel(conflict: ImportConflict): string | null {
  if (conflict.entityType === 'node' || (conflict.entityType === 'review' && conflict.targetNodeId)) {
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
  return {
    label: 'Import as separate copy',
    hint: 'Keep your existing record unchanged and import the proposed record under a new ID.',
  };
}

function evaluateImportText(contents: string, vault: Vault, initialResolutions: ConflictResolutionMap = {}) {
  try {
    return {
      preview: prepareImport(contents, vault),
      conflictError: null as ImportConflictError | null,
      resolutions: {} as ConflictResolutionMap,
      error: '',
    };
  } catch (e) {
    if (e instanceof ImportConflictError) {
      return {
        preview: null,
        conflictError: e,
        resolutions: initialResolutions,
        error: '',
      };
    }
    return {
      preview: null,
      conflictError: null as ImportConflictError | null,
      resolutions: {} as ConflictResolutionMap,
      error: e instanceof Error ? e.message : 'Cannot preview this archive.',
    };
  }
}

export default function BackupDialog({ vault, onImport, onClose, busy, initialImport, onInspectTarget }: BackupDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [initialState] = useState(() => (initialImport?.text ? evaluateImportText(initialImport.text, vault, initialImport.resolutions) : null));
  const [text, setText] = useState(() => initialImport?.text ?? '');
  const [filename, setFilename] = useState(() => initialImport?.filename ?? '');
  const [error, setError] = useState(() => initialState?.error ?? '');
  const [success, setSuccess] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof prepareImport> | null>(() => initialState?.preview ?? null);
  const [conflictError, setConflictError] = useState<ImportConflictError | null>(() => initialState?.conflictError ?? null);
  const [resolutions, setResolutions] = useState<ConflictResolutionMap>(() => initialState?.resolutions ?? {});
  const [pubMinTier, setPubMinTier] = useState<EvidenceTier>('Draft');
  const [pubExcludeUnacceptedAi, setPubExcludeUnacceptedAi] = useState(false);
  const [pubIncludeArchived, setPubIncludeArchived] = useState(false);
  const [loadingPack, setLoadingPack] = useState(false);

  useEffect(() => { dialog.current?.showModal(); }, []);

  const conflicts = useMemo(() => conflictError?.conflicts ?? [], [conflictError]);

  const allResolved = useMemo(
    () => conflicts.length > 0 && conflicts.every(c => {
      const action = resolutions[c.key];
      return Boolean(action && c.allowedResolutions.includes(action));
    }),
    [conflicts, resolutions],
  );

  const resolvedPreview = useMemo(() => {
    if (!conflictError || !allResolved || !text) return null;
    try {
      return { preview: prepareImport(text, vault, resolutions), error: '' };
    } catch (e) {
      return { preview: null, error: e instanceof Error ? e.message : 'Could not compute resolved import preview.' };
    }
  }, [conflictError, allResolved, text, vault, resolutions]);

  function runPreview(contents: string, name: string) {
    const result = evaluateImportText(contents, vault);
    setSuccess('');
    setFilename(name);
    setText(contents);
    setPreview(result.preview);
    setConflictError(result.conflictError);
    setResolutions(result.resolutions);
    setError(result.error);
  }

  function downloadFile(content: string, name: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function download() {
    try {
      const json = serializeBackup(vault);
      downloadFile(json, `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}.json`);
      setSuccess('Backup prepared. Keep a copy outside this browser.'); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Backup could not be created.'); }
  }

  function downloadPublication() {
    try {
      const json = serializePublicationExport(vault, { minTier: pubMinTier, excludeUnacceptedAi: pubExcludeUnacceptedAi, includeArchived: pubIncludeArchived });
      downloadFile(json, `human-vault-publication-${new Date().toISOString().slice(0, 10)}.json`);
      setSuccess('FAIR publication package prepared with CC-BY-NC 4.0 metadata and exact dependency/glossary manifests.'); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Publication export could not be created.'); }
  }

  async function previewBundledKnowledgeBase() {
    setError(''); setSuccess(''); setPreview(null); setConflictError(null); setResolutions({}); setText(''); setLoadingPack(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/knowledge-base.json`);
      if (!response.ok) throw new Error('Could not load the bundled reference knowledge base.');
      const contents = await response.text();
      runPreview(contents, 'knowledge-base.json (curated reputable-source pack)');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not preview the bundled knowledge base.');
    } finally {
      setLoadingPack(false);
    }
  }

  async function previewFile(file: File | undefined) {
    if (!file) return;
    setError(''); setSuccess(''); setPreview(null); setConflictError(null); setResolutions({}); setText(''); setFilename(file.name);
    if (file.size > 20 * 1024 * 1024) { setError('Choose a JSON file smaller than 20 MB.'); return; }
    try {
      const contents = await file.text();
      runPreview(contents, file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cannot read this file.');
    }
  }

  async function importFile() {
    try {
      const currentPreview = prepareImport(text, vault);
      if (currentPreview.diagnostics.some(d => d.severity === 'error')) throw new Error('Resolve the import errors before importing.');
      await onImport(currentPreview.vault);
      setPreview(null); setConflictError(null); setResolutions({}); setText('');
      setSuccess('Import saved. Existing records and their history were preserved.'); setError('');
    } catch (e) {
      if (e instanceof ImportConflictError) { setConflictError(e); setPreview(null); }
      else setError(e instanceof Error ? e.message : 'Import failed. Your current data is unchanged.');
    }
  }

  async function importWithResolutions() {
    try {
      const currentPreview = prepareImport(text, vault, resolutions);
      if (currentPreview.diagnostics.some(d => d.severity === 'error')) throw new Error('Resolve the validation errors below before applying these resolutions.');
      const count = currentPreview.appliedResolutions?.length ?? 0;
      await onImport(currentPreview.vault);
      setPreview(null); setConflictError(null); setResolutions({}); setText('');
      setSuccess(`Import saved (${count} conflict${count === 1 ? '' : 's'} resolved). Existing records and immutable history were preserved.`);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not apply conflict resolutions. Your current data is unchanged.');
    }
  }

  function applyBulkAction(mode: 'keep' | 'accept') {
    const next: ConflictResolutionMap = {};
    for (const conflict of conflicts) {
      if (mode === 'keep') {
        next[conflict.key] = 'keep-existing';
      } else if (conflict.allowedResolutions.includes('accept-as-new-version')) {
        next[conflict.key] = 'accept-as-new-version';
      } else if (conflict.allowedResolutions.includes('import-as-copy')) {
        next[conflict.key] = 'import-as-copy';
      } else {
        next[conflict.key] = 'keep-existing';
      }
    }
    setResolutions(next);
  }

  return (
    <dialog
      ref={dialog}
      className={`backup-dialog${conflictError ? ' has-conflicts' : ''}`}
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
        <p className="muted">Your collection lives in this browser. A full backup includes every revision, source, glossary entry, review, taxonomy proposal, and graph position.</p>
        <div className="backup-action">
          <div className="empty-icon"><Download size={23} /></div>
          <div>
            <h3>Take your archive with you</h3>
            <p>{vault.nodes.length} node revisions · {vault.glossary.length} glossary revisions · {vault.sources.length} sources</p>
          </div>
          <button className="button primary" onClick={download}><Download size={16} /> Download JSON</button>
        </div>

        <details>
          <summary>FAIR Publication Export &amp; JSON Schema v2</summary>
          <div className="stack">
            <p className="muted">Export a citation-ready snapshot with CC-BY-NC 4.0 license metadata and exact dependency + glossary revision manifests, distinct from raw workspace backups.</p>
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
              <div className="stack">
                <label className="check-label"><input type="checkbox" checked={pubExcludeUnacceptedAi} onChange={e => setPubExcludeUnacceptedAi(e.target.checked)} /> Exclude unaccepted AI claims</label>
                <label className="check-label"><input type="checkbox" checked={pubIncludeArchived} onChange={e => setPubIncludeArchived(e.target.checked)} /> Include archived nodes</label>
              </div>
            </div>
            <div className="row">
              <button type="button" className="button secondary" onClick={downloadPublication}><Download size={15} /> Download publication package</button>
              <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noopener noreferrer">View JSON Schema v2 <ExternalLink size={14} /></a>
            </div>
          </div>
        </details>

        <div className="section-heading"><h3>Import an archive</h3><span className="badge">Preview first</span></div>
        <p className="muted">Import a Human Vault backup, the curated reputable-source reference pack, or an older Civilization Kernel export. New records are merged; conflicting revisions can be compared side-by-side and resolved safely.</p>
        <div className="backup-action">
          <div className="empty-icon"><BookOpen size={21} /></div>
          <div>
            <h3>Curated Reference Knowledge Base (65 nodes)</h3>
            <p>7 branches covering First Aid, DC/AC Power, Electronics, Mechanics, Transport, Chemistry, Agriculture &amp; Computing — sourced from WHO, CDC, USDA, DOE, NASA, NIST, OpenStax &amp; peers</p>
          </div>
          <button type="button" className="button secondary" disabled={busy || loadingPack} onClick={() => void previewBundledKnowledgeBase()}>{loadingPack ? 'Loading…' : 'Preview knowledge pack'}</button>
        </div>

        <label className="upload-zone">
          <Upload size={24} />
          <strong>Choose a JSON archive</strong>
          <span>{filename || 'Up to 20 MB'}</span>
          <input aria-label="Choose JSON archive" type="file" accept=".json,application/json" disabled={busy} onChange={e => void previewFile(e.target.files?.[0])} />
        </label>

        {preview && (
          <section className="card stack">
            <div className="row">
              <FileJson size={20} />
              <strong>Import preview</strong>
              {preview.migrated && <span className="badge draft">Legacy migration</span>}
            </div>
            <p>{preview.summary}</p>
            {preview.diagnostics.length > 0 && (
              <details>
                <summary>{preview.diagnostics.length} validation notes</summary>
                <ul className="diagnostics">
                  {preview.diagnostics.slice(0, 100).map((d, i) => <li key={i} className={d.severity}><strong>{d.path}</strong>: {d.message}</li>)}
                </ul>
              </details>
            )}
            <button className="button primary" disabled={busy || preview.diagnostics.some(d => d.severity === 'error')} onClick={() => void importFile()}>
              <Upload size={16} />{busy ? 'Saving…' : 'Import these records'}
            </button>
          </section>
        )}

        {conflictError && (
          <section className="card stack" aria-label="Import conflict resolver">
            <div className="row between">
              <div className="row">
                <AlertTriangle size={20} />
                <strong>{conflicts.length} import conflict{conflicts.length === 1 ? '' : 's'} detected — no records changed yet</strong>
              </div>
              <span className="badge draft">{Object.keys(resolutions).length} / {conflicts.length} chosen</span>
            </div>
            <p className="muted">Compare what is currently in your workspace with what the incoming archive proposes and why, jump straight to any affected record to inspect it in full, and choose how to resolve each conflict without overwriting history.</p>

            {conflicts.length > 1 && (
              <div className="row">
                <button type="button" className="button secondary compact" onClick={() => applyBulkAction('keep')}>Keep all existing</button>
                <button type="button" className="button secondary compact" onClick={() => applyBulkAction('accept')}>Accept all proposed as new versions</button>
              </div>
            )}

            <div className="stack">
              {conflicts.map(conflict => {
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
                          onClick={() => onInspectTarget(
                            {
                              entityType: conflict.entityType,
                              entityId: conflict.entityId,
                              targetNodeId: conflict.targetNodeId,
                              version: conflict.version,
                              displayName: conflict.displayName,
                            },
                            { filename, text, resolutions },
                          )}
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
                      <details open={conflicts.length <= 3}>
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
                                  <p className="preserve-lines">{d.existingValue}</p>
                                </div>
                                <div className="diff-pane incoming">
                                  <span className="eyebrow">PROPOSED INCOMING</span>
                                  <p className="preserve-lines">{d.incomingValue}</p>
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
                          <button
                            key={action}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`resolution-option${selected ? ' selected' : ''}`}
                            onClick={() => setResolutions(prev => ({ ...prev, [conflict.key]: action }))}
                          >
                            <strong>{copy.label}</strong>
                            <span>{copy.hint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>

            {allResolved && resolvedPreview?.error && (
              <div role="alert" className="notice error">{resolvedPreview.error}</div>
            )}

            {allResolved && resolvedPreview?.preview && (
              <div className="stack">
                <p className="notice">{resolvedPreview.preview.summary}</p>
                {resolvedPreview.preview.diagnostics.some(d => d.severity === 'error' || (d.severity === 'warning' && d.path === 'reviews')) && (
                  <details open={resolvedPreview.preview.diagnostics.some(d => d.severity === 'error')}>
                    <summary>Resolution validation notes ({resolvedPreview.preview.diagnostics.length})</summary>
                    <ul className="diagnostics">
                      {resolvedPreview.preview.diagnostics.slice(0, 100).map((d, i) => <li key={i} className={d.severity}><strong>{d.path}</strong>: {d.message}</li>)}
                    </ul>
                  </details>
                )}
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || resolvedPreview.preview.diagnostics.some(d => d.severity === 'error')}
                  onClick={() => void importWithResolutions()}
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
