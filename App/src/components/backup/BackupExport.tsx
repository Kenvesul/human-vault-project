import { Download, FileCheck2, Files } from 'lucide-react';
import { inspectBackupSize, MAX_LARGE_ARCHIVE_BYTES, serializeMultipartBackup, verifyBackupExport } from '../../transfer';
import { downloadJson, downloadMultipartFiles } from '../../download';
import { formatMiB, type ExportProps } from './types';
import Checksum from './Checksum';

export interface BackupReceipt {
  sha256: string;
  byteLength: number;
  parts: number;
  revision: number;
}

interface Props extends ExportProps {
  backup: ReturnType<typeof inspectBackupSize> | null;
  receipt: BackupReceipt | null;
  onReceipt: (receipt: BackupReceipt | null) => void;
}

export default function BackupExport({ vault, backup, receipt, onReceipt, setError, setSuccess }: Props) {
  function download(multipart: boolean) {
    onReceipt(null);
    setSuccess('');
    try {
      const name = `human-vault-${new Date().toISOString().slice(0, 10)}-r${vault.revision}`;
      const output = multipart
        ? serializeMultipartBackup(vault, { exportedAt: backup?.exportedAt })
        : (backup ?? inspectBackupSize(vault)).json;
      const checked = verifyBackupExport(vault, output);
      if (typeof output === 'string') downloadJson(output, `${name}.json`);
      else downloadMultipartFiles(output, `${name}.manifest.json`);
      onReceipt({ ...checked, parts: typeof output === 'string' ? 0 : output.parts.length, revision: vault.revision });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backup could not be created.');
    }
  }

  return (
    <section className="backup-export stack" aria-label="Workspace backup">
      <div>
        <h3>Take your archive with you</h3>
        <p className="muted">
          {vault.nodes.length} node revisions · {vault.glossary.length} glossary revisions · {vault.sources.length} sources
          {!!vault.sourceChecks?.length && ` · ${vault.sourceChecks.length} source check${vault.sourceChecks.length === 1 ? '' : 's'}`}
        </p>
        {backup && <p className="muted">JSON size · {formatMiB(backup.byteLength)}</p>}
      </div>
      {backup && backup.byteLength > MAX_LARGE_ARCHIVE_BYTES
        ? <p className="notice warning">This archive exceeds the 128 MiB browser recovery limit, even when split into parts.</p>
        : backup?.exceedsStandardLimit && <p className="notice warning">This file exceeds 20 MiB. Use large-archive recovery or download a multipart archive.</p>}
      <div className="row">
        <button type="button" className="button primary" onClick={() => download(false)}><Download size={16} /> Download JSON</button>
        <button type="button" className="button secondary" onClick={() => download(true)}><Files size={16} /> Download multipart archive</button>
      </div>
      {receipt && (
        <div className="backup-receipt">
          <div className="row" role="status">
            <FileCheck2 size={17} />
            <strong>Checked before download · Rev. {receipt.revision}</strong>
          </div>
          <p>{receipt.parts ? `Manifest and ${receipt.parts} ${receipt.parts === 1 ? 'part' : 'parts'} · Assembled JSON` : 'JSON'} · {formatMiB(receipt.byteLength)}</p>
          <Checksum key={receipt.sha256} value={receipt.sha256} />
          <p>Keep this checksum separately. Use <strong>Test a restore</strong> to check the saved {receipt.parts ? 'files' : 'file'}.</p>
        </div>
      )}
    </section>
  );
}
