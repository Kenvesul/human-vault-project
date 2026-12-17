import { useMemo } from 'react';
import { Download } from 'lucide-react';
import { inspectBackupSize, serializeMultipartBackup } from '../../transfer';
import { downloadJson, downloadMultipartFiles } from '../../download';
import { formatMiB, type ExportProps } from './types';

export default function BackupExport({ vault, setError, setSuccess }: ExportProps) {
  const backupSizeInfo = useMemo(() => {
    try { return inspectBackupSize(vault); }
    catch { return null; }
  }, [vault]);
  function download() {
    try {
      const info = backupSizeInfo ?? inspectBackupSize(vault);
      downloadJson(info.json, `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}.json`);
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
      downloadMultipartFiles(bundle, `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}.manifest.json`);
      setSuccess(`Multipart backup prepared: 1 manifest + ${bundle.parts.length} verified parts (${formatMiB(bundle.manifest.totalPayloadBytes)} total).`);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Multipart backup could not be created.'); }
  }

  return (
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
              ? 'The file exceeds the 20 MiB import limit. Download a multipart archive for recovery.'
              : 'Compatible with ordinary 20 MiB single-file restore.'}
          </p>
        )}
      </div>
      <div className="row">
        <button type="button" className="button primary" onClick={download}><Download size={16} /> Download JSON</button>
        <button type="button" className="button secondary compact" onClick={downloadMultipart}>Download multipart archive</button>
      </div>
    </div>
  );
}
