import { useMemo, useState } from 'react';
import { Download, ExternalLink, PackageCheck } from 'lucide-react';
import { downloadJson } from '../../download';
import type { EvidenceTier } from '../../model';
import { previewPublicationExport } from '../../transfer';
import { formatMiB, type ExportProps } from './types';

export default function PublicationExport({ vault, setSuccess, setError }: ExportProps) {
  const [open, setOpen] = useState(false);
  const [pubMinTier, setPubMinTier] = useState<EvidenceTier>('Draft');
  const [pubExcludeUnacceptedAi, setPubExcludeUnacceptedAi] = useState(true);
  const [pubIncludeArchived, setPubIncludeArchived] = useState(false);
  const [pubPackageMode, setPubPackageMode] = useState<'self-contained' | 'manifest-only'>('self-contained');
  const [pubRedactPersonal, setPubRedactPersonal] = useState(false);
  const [pubIncludePrivateNotes, setPubIncludePrivateNotes] = useState(false);
  const [pubIncludeEvidenceUrls, setPubIncludeEvidenceUrls] = useState(false);

  // A publication needs a separate traversal and export. Do it only while the controls are open.
  const publication = useMemo(() => {
    if (!open) return null;
    try {
      const preview = previewPublicationExport(vault, {
        publicationVersion: 2,
        packageMode: pubPackageMode,
        minTier: pubMinTier,
        excludeUnacceptedAi: pubExcludeUnacceptedAi,
        includeArchived: pubIncludeArchived,
        redactPersonalIdentifiers: pubRedactPersonal,
        includePrivateNotes: pubIncludePrivateNotes,
        includeEvidenceUrls: pubIncludeEvidenceUrls,
      });
      return { preview, error: '' };
    } catch (error) {
      return { preview: null, error: error instanceof Error ? error.message : 'Could not build a publication preview.' };
    }
  }, [open, vault, pubPackageMode, pubMinTier, pubExcludeUnacceptedAi, pubIncludeArchived, pubRedactPersonal, pubIncludePrivateNotes, pubIncludeEvidenceUrls]);
  const pubPreview = publication?.preview;

  function downloadPublication() {
    if (!pubPreview) return;
    try {
      downloadJson(pubPreview.json, `human-vault-publication-${new Date().toISOString().slice(0, 10)}.json`);
      setSuccess(`FAIR publication package prepared (${pubPreview.includedNodeCount} nodes, ${pubPreview.includedGlossaryCount} terms, ${pubPreview.includedSourceCount} sources).`);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Publication export could not be created.'); }
  }

  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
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
            {pubRedactPersonal && <small className="muted">Redaction omits these notes, and the qualifications, notes, conditions and deviations in reviews, because they can identify reviewers.</small>}
            <label className="check-label"><input type="checkbox" checked={pubIncludeEvidenceUrls} onChange={e => setPubIncludeEvidenceUrls(e.target.checked)} /> Include review evidence URLs</label>
          </div>
        </div>
        {publication?.error && <p role="alert" className="notice error">{publication.error}</p>}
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
          <button type="button" className="button secondary" disabled={!pubPreview} onClick={downloadPublication}><Download size={15} /> Download publication package</button>
          <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noopener noreferrer">Workspace Schema v2 <ExternalLink size={14} /></a>
          <a className="button secondary" href={`${import.meta.env.BASE_URL}schema/human-vault-publication-v2.schema.json`} target="_blank" rel="noopener noreferrer">Publication Schema v2 <ExternalLink size={14} /></a>
        </div>
      </div>
    </details>
  );
}
