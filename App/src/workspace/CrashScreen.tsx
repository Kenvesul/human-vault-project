import { Component, useState, type ReactNode } from 'react';
import { Archive } from 'lucide-react';
import { downloadJson } from '../download';
import { IndexedDBRepository } from '../repository';
import { DATABASE_NAME } from './useWorkspace';

/** Reads storage directly, because the screens that normally export a backup may be what failed. */
async function downloadSavedWorkspace() {
  const repository = new IndexedDBRepository(DATABASE_NAME);
  try {
    const stored = await repository.loadUnchecked();
    if (stored === undefined) throw new Error('No saved workspace was found in this browser.');
    downloadJson(JSON.stringify(stored, null, 2), 'human-vault-raw-workspace.json');
  } finally {
    repository.close();
  }
}

function CrashMessage({ error }: { error: string }) {
  const [problem, setProblem] = useState('');
  return (
    <main className="loading-screen">
      <div className="brand-mark"><Archive size={27} /></div>
      <h1>Human Vault stopped working</h1>
      <div className="stack" style={{ width: 'min(650px, 100%)' }}>
        <p role="alert" className="notice error">{error}</p>
        <p className="muted">
          Nothing in your saved workspace was changed by this error. Reloading opens the start page and offers any node draft this browser kept. If the error comes back, download your saved data before trying anything else.
        </p>
        {/* Leave out the record address, so a record that cannot be shown does not fail again on reload. */}
        <div className="row">
          <button className="button primary" onClick={() => window.location.replace(import.meta.env.BASE_URL)}>Reload Human Vault</button>
          <button className="button secondary" onClick={() => {
            setProblem('');
            downloadSavedWorkspace().catch(e => setProblem(e instanceof Error ? e.message : 'The saved data could not be read.'));
          }}>Download saved data</button>
        </div>
        {problem && <p role="status" className="notice warning">{problem}</p>}
      </div>
    </main>
  );
}

/** React removes the whole page when a component throws while rendering. Show a way out instead. */
export default class CrashScreen extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: (error instanceof Error && error.message) || 'An unexpected error occurred.' };
  }

  render() {
    return this.state.error === null ? this.props.children : <CrashMessage error={this.state.error} />;
  }
}
