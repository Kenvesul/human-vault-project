import { Archive, LoaderCircle } from 'lucide-react';
import type { RecoveryInfo } from './useWorkspace';

interface Props {
  error: string;
  recoveryInfo: RecoveryInfo;
  downloadRecovery: (multipart?: boolean) => Promise<void>;
}

export default function StartupScreen({ error, recoveryInfo, downloadRecovery }: Props) {
  return (
    <main className="loading-screen">
      <div className="brand-mark"><Archive size={27} /></div>
      <h1>Human Vault</h1>
      {error ? (
        <div className="stack" style={{ maxWidth: '650px', alignItems: 'center' }}>
          <p role="alert" className="notice error">{error}</p>
          {recoveryInfo.checked && (
            <div className="card stack" style={{ width: '100%' }}>
              <h3>Workspace startup recovery</h3>
              {recoveryInfo.available ? (
                <p className="muted">
                  Previous committed snapshot is intact (workspace revision {recoveryInfo.revision}, {recoveryInfo.nodeCount} node revisions, updated {recoveryInfo.updatedAt?.slice(0, 10)}, exact size {recoveryInfo.byteLength?.toLocaleString()} bytes).
                  {recoveryInfo.exceedsStandard ? ' Exceeds 20 MiB single-file import limit — download multipart recovery for clean restore.' : ''}
                </p>
              ) : (
                <p className="muted">
                  {recoveryInfo.error || 'No previous committed recovery snapshot exists in this browser database. Restore from an external JSON backup in a fresh profile.'}
                </p>
              )}
            </div>
          )}
          <div className="row">
            <button className="button primary" onClick={() => window.location.reload()}>Try again</button>
            <button className="button secondary" disabled={recoveryInfo.checked && !recoveryInfo.available} onClick={() => void downloadRecovery()}>
              Download recovery snapshot
            </button>
            {recoveryInfo.exceedsStandard && (
              <button className="button secondary" onClick={() => void downloadRecovery(true)}>
                Download multipart recovery
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="row muted"><LoaderCircle className="spin" size={18} /> Opening your local archive…</p>
      )}
    </main>
  );
}
