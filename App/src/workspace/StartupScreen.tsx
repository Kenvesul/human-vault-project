import { lazy, Suspense, useState } from 'react';
import { Archive, LoaderCircle, ShieldCheck } from 'lucide-react';
import type { RecoveryInfo } from './useWorkspace';

const RecoverySimulator = lazy(() => import('../components/backup/RecoverySimulator'));

interface Props {
  error: string;
  recoveryInfo: RecoveryInfo;
  downloadRecovery: (multipart?: boolean) => Promise<void>;
  downloadRawWorkspace: () => void;
}

export default function StartupScreen({ error, recoveryInfo, downloadRecovery, downloadRawWorkspace }: Props) {
  const [testing, setTesting] = useState(false);
  return (
    <main className="loading-screen">
      <div className="brand-mark"><Archive size={27} /></div>
      <h1>Human Vault</h1>
      {error ? (
        <div className="stack" style={{ width: 'min(650px, 100%)', alignItems: 'center' }}>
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
              {recoveryInfo.rawJson && (
                <p className="muted">
                  Your latest saved data is still in this browser, but it did not pass the checks above. Download the raw data first and keep it safe. It can be imported once the values named in the error are corrected.
                </p>
              )}
            </div>
          )}
          <div className="row">
            <button className="button primary" onClick={() => window.location.reload()}>Try again</button>
            <button className="button secondary" disabled={!recoveryInfo.available} onClick={() => void downloadRecovery()}>
              Download recovery snapshot
            </button>
            {recoveryInfo.rawJson && (
              <button className="button secondary" onClick={downloadRawWorkspace}>Download raw data</button>
            )}
            {recoveryInfo.exceedsStandard && (
              <button className="button secondary" onClick={() => void downloadRecovery(true)}>
                Download multipart recovery
              </button>
            )}
            {recoveryInfo.checked && (
              <button className="button secondary" aria-expanded={testing} onClick={() => setTesting(!testing)}>
                <ShieldCheck size={16} /> {testing ? 'Close restore test' : 'Test a restore'}
              </button>
            )}
          </div>
          {testing && (
            <Suspense fallback={<p role="status">Opening recovery simulator…</p>}>
              <RecoverySimulator startup json={recoveryInfo.json} lastChecksum={recoveryInfo.sha256} />
            </Suspense>
          )}
        </div>
      ) : (
        <p className="row muted"><LoaderCircle className="spin" size={18} /> Opening your local archive…</p>
      )}
    </main>
  );
}
