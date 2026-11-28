import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Download, ExternalLink, FileJson, Upload, X } from 'lucide-react';
import type { EvidenceTier, Vault } from '../model';
import { prepareImport, serializeBackup, serializePublicationExport } from '../transfer';

export default function BackupDialog({ vault, onImport, onClose, busy }: { vault: Vault; onImport: (next: Vault) => Promise<void>; onClose: () => void; busy: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(''); const [filename, setFilename] = useState(''); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof prepareImport> | null>(null);
  const [pubMinTier, setPubMinTier] = useState<EvidenceTier>('Draft');
  const [pubExcludeUnacceptedAi, setPubExcludeUnacceptedAi] = useState(false);
  const [pubIncludeArchived, setPubIncludeArchived] = useState(false);
  const [loadingPack, setLoadingPack] = useState(false);

  useEffect(() => { dialog.current?.showModal(); }, []);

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
    setError(''); setSuccess(''); setPreview(null); setText(''); setLoadingPack(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/knowledge-base.json`);
      if (!response.ok) throw new Error('Could not load the bundled reference knowledge base.');
      const contents = await response.text();
      setFilename('knowledge-base.json (curated reputable-source pack)');
      setText(contents);
      setPreview(prepareImport(contents, vault));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not preview the bundled knowledge base.');
    } finally {
      setLoadingPack(false);
    }
  }

  async function previewFile(file: File | undefined) {
    if (!file) return; setError(''); setSuccess(''); setPreview(null); setText(''); setFilename(file.name);
    if (file.size > 20 * 1024 * 1024) { setError('Choose a JSON file smaller than 20 MB.'); return; }
    try { const contents = await file.text(); setText(contents); setPreview(prepareImport(contents, vault)); } catch (e) { setError(e instanceof Error ? e.message : 'Cannot read this file.'); }
  }

  async function importFile() {
    try { const currentPreview = prepareImport(text, vault); if (currentPreview.diagnostics.some(d => d.severity === 'error')) throw new Error('Resolve the import errors before importing.'); await onImport(currentPreview.vault); setPreview(null); setText(''); setSuccess('Import saved. Existing records and their history were preserved.'); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Import failed. Your current data is unchanged.'); }
  }

  return <dialog ref={dialog} className="backup-dialog" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }} aria-labelledby="backup-title"><div className="panel-header"><div><span className="eyebrow">DATA OWNERSHIP</span><h2 id="backup-title">Back up, publish & restore</h2></div><button className="icon-button" aria-label="Close backup dialog" onClick={onClose} disabled={busy}><X size={20} /></button></div><div className="stack dialog-body">
    <p className="muted">Your collection lives in this browser. A full backup includes every revision, source, glossary entry, review, taxonomy proposal, and graph position.</p>
    <div className="backup-action"><div className="empty-icon"><Download size={23} /></div><div><h3>Take your archive with you</h3><p>{vault.nodes.length} node revisions · {vault.glossary.length} glossary revisions · {vault.sources.length} sources</p></div><button className="button primary" onClick={download}><Download size={16} /> Download JSON</button></div>

    <details><summary>FAIR Publication Export & JSON Schema v2</summary><div className="stack">
      <p className="muted">Export a citation-ready snapshot with CC-BY-NC 4.0 license metadata and exact dependency + glossary revision manifests, distinct from raw workspace backups.</p>
      <div className="field-grid">
        <label className="field">Minimum evidence tier<select value={pubMinTier} onChange={e => setPubMinTier(e.target.value as EvidenceTier)}><option value="Draft">Draft (all)</option><option value="Internally consistent">Internally consistent</option><option value="Expert reviewed">Expert reviewed</option><option value="Physically replicated">Physically replicated</option></select></label>
        <div className="stack">
          <label className="check-label"><input type="checkbox" checked={pubExcludeUnacceptedAi} onChange={e => setPubExcludeUnacceptedAi(e.target.checked)} /> Exclude unaccepted AI claims</label>
          <label className="check-label"><input type="checkbox" checked={pubIncludeArchived} onChange={e => setPubIncludeArchived(e.target.checked)} /> Include archived nodes</label>
        </div>
      </div>
      <div className="row">
        <button type="button" className="button secondary" onClick={downloadPublication}><Download size={15} /> Download publication package</button>
        <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noopener noreferrer">View JSON Schema v2 <ExternalLink size={14} /></a>
      </div>
    </div></details>

    <div className="section-heading"><h3>Import an archive</h3><span className="badge">Preview first</span></div>
    <p className="muted">Import a Human Vault backup, the curated reputable-source reference pack, or an older Civilization Kernel export. New records are merged; conflicting revisions are rejected. Evidence is never inferred from old “Complete” flags.</p>
    <div className="backup-action"><div className="empty-icon"><BookOpen size={21} /></div><div><h3>Curated Reference Knowledge Base (65 nodes)</h3><p>7 branches covering First Aid, DC/AC Power, Electronics, Mechanics, Transport, Chemistry, Agriculture & Computing — sourced from WHO, CDC, USDA, DOE, NASA, NIST, OpenStax & peers</p></div><button type="button" className="button secondary" disabled={busy || loadingPack} onClick={() => void previewBundledKnowledgeBase()}>{loadingPack ? 'Loading…' : 'Preview knowledge pack'}</button></div>
    <label className="upload-zone"><Upload size={24} /><strong>Choose a JSON archive</strong><span>{filename || 'Up to 20 MB'}</span><input aria-label="Choose JSON archive" type="file" accept=".json,application/json" disabled={busy} onChange={e => void previewFile(e.target.files?.[0])} /></label>
    {preview && <section className="card stack"><div className="row"><FileJson size={20} /><strong>Import preview</strong>{preview.migrated && <span className="badge draft">Legacy migration</span>}</div><p>{preview.summary}</p>{preview.diagnostics.length > 0 && <details><summary>{preview.diagnostics.length} validation notes</summary><ul className="diagnostics">{preview.diagnostics.slice(0, 100).map((d, i) => <li key={i} className={d.severity}><strong>{d.path}</strong>: {d.message}</li>)}</ul></details>}<button className="button primary" disabled={busy || preview.diagnostics.some(d => d.severity === 'error')} onClick={() => void importFile()}><Upload size={16} />{busy ? 'Saving…' : 'Import these records'}</button></section>}
    {error && <div role="alert" className="notice error">{error}</div>}
    {success && <div role="status" className="notice success"><Check size={16} />{success}</div>}
    <p className="small muted">Clearing browser data removes the local workspace. Linked videos and external documents are not downloaded with the backup.</p>
  </div></dialog>;
}
