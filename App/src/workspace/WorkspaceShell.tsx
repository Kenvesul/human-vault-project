import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  Archive,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  GitBranch,
  HelpCircle,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { IS_DEMO } from '../demo';
import type { Vault } from '../model';
import DemoBanner from '../components/DemoBanner';
import { activateWaitingUpdate, getServiceWorkerSnapshot, subscribeServiceWorker } from '../serviceWorkerStatus';

const NAV = [
  { id: 'explore', label: 'Explore', icon: GitBranch },
  { id: 'glossary', label: 'Glossary', icon: BookOpen },
  { id: 'sources', label: 'Sources', icon: Database },
  { id: 'reviews', label: 'Evidence', icon: ShieldCheck },
  { id: 'guide', label: 'Field guide', icon: HelpCircle },
] as const;

export type Page = typeof NAV[number]['id'];

interface Props {
  vault: Vault;
  page: Page;
  navigate: (page: Page) => void;
  newNode: () => void;
  openBackup: () => void;
  confirmLeaveIfDirty: () => boolean;
  nodeCount: number;
  termCount: number;
  pendingReviewCount: number;
  busy: boolean;
  dirty: boolean;
  children: ReactNode;
}

export default function WorkspaceShell({
  vault, page, navigate, newNode, openBackup, confirmLeaveIfDirty, nodeCount, termCount,
  pendingReviewCount, busy, dirty, children,
}: Props) {
  const [offline, setOffline] = useState(!navigator.onLine);
  const swSnapshot = useSyncExternalStore(subscribeServiceWorker, getServiceWorkerSnapshot);
  useEffect(() => {
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', online);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', online);
    };
  }, []);

  const offlineStatusLabel = swSnapshot.status === 'ready'
    ? `Offline ready${swSnapshot.activeRelease ? ` (${swSnapshot.activeRelease.slice(0, 8)})` : ''}`
    : swSnapshot.status === 'update-waiting'
      ? 'Update ready'
      : swSnapshot.status === 'failed'
        ? 'Offline cache failed'
        : swSnapshot.status === 'installing'
          ? 'Caching shell…'
          : 'Online session (shell uncached)';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Human Vault home" onClick={e => { e.preventDefault(); navigate('explore'); }}>
          <span className="brand-mark"><Archive size={23} /></span>
          <span>Human Vault</span>
        </a>
        <div className="workspace-label">{IS_DEMO ? 'Demo workspace' : 'Personal workspace'}</div>
        <nav aria-label="Main navigation">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={page === id ? 'active' : ''}
              onClick={() => navigate(id)}
              title={label}
              aria-current={page === id ? 'page' : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="nav-label">{label}</span>
              {id === 'explore' && nodeCount > 0 && <span className="nav-count">{nodeCount}</span>}
              {id === 'glossary' && termCount > 0 && <span className="nav-count">{termCount}</span>}
              {id === 'reviews' && pendingReviewCount > 0 && <span className="nav-count">{pendingReviewCount}</span>}
            </button>
          ))}
        </nav>
        <a className="project-link" href="https://github.com/Kenvesul/human-vault-project" target="_blank" rel="noreferrer">
          Project on GitHub <ExternalLink size={14} />
        </a>
        <div className="local-label">
          <Database size={15} aria-hidden="true" />
          <span>
            Stored in this browser
            <small>{offlineStatusLabel}</small>
          </span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">Workspace <ChevronRight size={14} /><strong>{NAV.find(n => n.id === page)?.label}</strong></div>
          <div className="top-actions">
            <span className="save-status" role="status">
              {busy ? <LoaderCircle size={14} className="spin" /> : offline ? <WifiOff size={14} /> : <Check size={14} />}
              {busy ? 'Saving…' : dirty ? 'Unsaved changes' : offline ? 'Offline · saved locally' : 'Saved locally'}
            </span>
            {IS_DEMO ? (
              // Authoring tools stay available in the demo, but out of a first-time reader's way.
              <details className="topbar-menu">
                <summary className="button secondary compact">Workspace <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="topbar-menu-items">
                  <button className="button secondary compact" onClick={openBackup}>
                    <Download size={15} /><span>Back up / import</span>
                  </button>
                  <button className="button secondary compact" disabled={busy} onClick={newNode}>
                    <Plus size={16} /><span>New node</span>
                  </button>
                </div>
              </details>
            ) : (
              <>
                <button className="button secondary compact" onClick={openBackup}>
                  <Download size={15} /><span>Back up / import</span>
                </button>
                <button className="button primary compact" disabled={busy} onClick={newNode}>
                  <Plus size={16} /><span>New node</span>
                </button>
              </>
            )}
          </div>
        </header>
        <DemoBanner />
        {swSnapshot.status === 'update-waiting' && (
          <div role="status" className="banner warning">
            <span>
              <RefreshCw size={15} />
              New application build {swSnapshot.waitingRelease ? `(${swSnapshot.waitingRelease.slice(0, 8)}) ` : ''}is ready. Save any pending edits before activating.
            </span>
            <button
              type="button"
              className="button secondary compact"
              onClick={() => {
                if (!confirmLeaveIfDirty()) return;
                activateWaitingUpdate(() => window.location.reload());
              }}
            >
              Activate update &amp; reload
            </button>
          </div>
        )}

        {swSnapshot.status === 'failed' && swSnapshot.error && (
          <div role="alert" className="banner error">
            <span>Offline shell update issue: {swSnapshot.error}</span>
          </div>
        )}
        {children}
        <footer className="app-footer">
          <span>Human Vault · {IS_DEMO ? 'Public demo' : 'Local edition'} · 0.3.0</span>
          <span>
            Workspace revision {vault.revision} · {new Date(vault.updatedAt).toLocaleDateString()}
            {swSnapshot.activeRelease ? ` · Shell ${swSnapshot.activeRelease.slice(0, 8)}` : ''}
          </span>
        </footer>
      </div>
    </div>
  );
}
