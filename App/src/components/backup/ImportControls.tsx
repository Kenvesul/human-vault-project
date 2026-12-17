import { useEffect, useRef, useState } from 'react';
import { BookOpen, Upload } from 'lucide-react';
import { IS_DEMO, PACK_NAME, REFERENCE_INDEX } from '../../demo';
import { downloadMultipartFiles } from '../../download';
import {
  assembleMultipartBackup, convertOversizedBackupToMultipart, createImportSession, createLargeArchiveSession,
  MAX_IMPORT_BYTES, MAX_LARGE_ARCHIVE_BYTES, measureUtf8Bytes, type ImportSession,
} from '../../transfer';
import { formatMiB, type Feedback } from './types';

interface Props extends Feedback {
  busy: boolean;
  filename: string;
  reset: () => void;
  onPreview: (session: ImportSession, filename: string) => void;
}

export default function ImportControls({ busy, filename, reset, onPreview, setSuccess, setError }: Props) {
  const loadSeqRef = useRef(0);
  const [oversizedOffer, setOversizedOffer] = useState<{ filename: string; rawText: string; byteLength: number } | null>(null);
  const [loadingPack, setLoadingPack] = useState(false);
  useEffect(() => () => { loadSeqRef.current += 1; }, []);

  function startReading() {
    reset();
    setOversizedOffer(null);
    setLoadingPack(false);
    return ++loadSeqRef.current;
  }

  function applySessionPreview(nextSession: ImportSession, name: string) {
    setOversizedOffer(null);
    setError('');
    onPreview(nextSession, name);
  }

  async function previewBundledKnowledgeBase() {
    const seq = startReading();
    setLoadingPack(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/knowledge-base.json`);
      if (seq !== loadSeqRef.current) return;
      if (!response.ok) throw new Error('Could not load the bundled reference knowledge base.');
      const contents = await response.text();
      if (seq !== loadSeqRef.current) return;
      const nextSession = createImportSession(contents, { maxBytes: MAX_IMPORT_BYTES });
      applySessionPreview(nextSession, `knowledge-base.json (${PACK_NAME})`);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Could not preview the bundled knowledge base.');
    } finally {
      if (seq === loadSeqRef.current) setLoadingPack(false);
    }
  }

  async function previewFile(file: File | undefined) {
    if (!file) return;
    const seq = startReading();
    if (file.size > MAX_LARGE_ARCHIVE_BYTES) {
      setError(`"${file.name}" exceeds the ${MAX_LARGE_ARCHIVE_BYTES / 1024 ** 2} MiB recovery limit.`);
      return;
    }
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
      applySessionPreview(nextSession, file.name);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Cannot read this file.');
    }
  }

  function recoverOversizedRaw() {
    if (!oversizedOffer) return;
    try {
      const nextSession = createLargeArchiveSession(oversizedOffer.rawText);
      applySessionPreview(nextSession, `${oversizedOffer.filename} (bounded large archive)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not prepare large archive recovery.');
    }
  }

  function convertOversizedToMultipartDownload() {
    if (!oversizedOffer) return;
    try {
      const bundle = convertOversizedBackupToMultipart(oversizedOffer.rawText);
      downloadMultipartFiles(bundle, `${oversizedOffer.filename.replace(/\.json$/i, '')}.manifest.json`);
      setError('');
      setSuccess(`Converted oversized archive into 1 manifest + ${bundle.parts.length} verified multipart JSON files.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert oversized archive.');
    }
  }

  async function previewMultipartFiles(fileList: File[]) {
    if (!fileList || !fileList.length) return;
    const seq = startReading();
    try {
      const contents = await Promise.all(Array.from(fileList, f => f.text()));
      if (seq !== loadSeqRef.current) return;
      const assembled = assembleMultipartBackup(contents, { maxArchiveBytes: MAX_LARGE_ARCHIVE_BYTES });
      const nextSession = createLargeArchiveSession(assembled);
      applySessionPreview(nextSession, `Multipart archive (${fileList.length} files)`);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof Error ? e.message : 'Could not assemble multipart archive.');
    }
  }

  return (
    <>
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
        <input aria-label="Choose JSON archive" type="file" accept=".json,application/json" disabled={busy} onChange={event => {
            void previewFile(event.target.files?.[0]);
            event.target.value = '';
          }} />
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

      <details>
        <summary>Bounded Large-Archive / Multipart Recovery (for archives &gt; 20 MiB)</summary>
        <div className="stack">
          <p className="muted">Select the multipart manifest together with all part files (in any order). All SHA-256 digests, byte counts, and schema rules are verified before committing any record.</p>
          <label className="upload-zone">
            <Upload size={20} />
            <strong>Choose multipart manifest + part JSON files</strong>
            <span>Up to 128 MiB assembled payload</span>
            <input aria-label="Choose multipart backup files" type="file" multiple accept=".json,application/json" disabled={busy} onChange={event => {
                void previewMultipartFiles(Array.from(event.target.files ?? []));
                event.target.value = '';
              }} />
          </label>
        </div>
      </details>
    </>
  );
}
