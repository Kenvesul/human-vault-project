import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_DEMO } from '../demo';
import { validateVault } from '../domain';
import { downloadJson, downloadMultipartFiles } from '../download';
import type { Vault } from '../model';
import { IndexedDBRepository } from '../repository';
import { makeInitialVault } from '../seed';
import { convertOversizedBackupToMultipart, inspectBackupSize, verifyBackupExport } from '../transfer';
import { readStoredPrivateDraft, type StoredPrivateDraft } from './privateDrafts';

export const DATABASE_NAME = IS_DEMO ? 'human-vault-demo' : 'human-vault';

export interface RecoveryInfo {
  checked: boolean;
  available: boolean;
  revision?: number;
  updatedAt?: string;
  nodeCount?: number;
  json?: string;
  sha256?: string;
  byteLength?: number;
  exceedsStandard?: boolean;
  /** The current workspace as stored, without validation. */
  rawJson?: string;
  error?: string;
}

/** One repository per mounted workspace. Serialize local writes and detect changes from other tabs. */
export function useWorkspace() {
  const [vault, setVault] = useState<Vault | null>(null);
  const vaultRef = useRef<Vault | null>(null);
  const repo = useRef<IndexedDBRepository | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const saving = useRef(false);
  const askedToPersist = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [recoverablePrivateDraft, setRecoverablePrivateDraft] = useState<StoredPrivateDraft | null>(null);
  const [recoveryInfo, setRecoveryInfo] = useState<RecoveryInfo>({ checked: false, available: false });

  useEffect(() => {
    let active = true;
    const repository = new IndexedDBRepository(DATABASE_NAME);
    repo.current = repository;
    async function initialize() {
      try {
        let loaded = await repository.load();
        if (!loaded) {
          try { loaded = await repository.save(makeInitialVault(), null); }
          catch {
            loaded = await repository.load();
            if (!loaded) throw new Error('Local storage could not be initialized. Enable browser storage and reload.');
          }
        }
        if (active) {
          vaultRef.current = loaded;
          setVault(loaded);
          const stored = readStoredPrivateDraft(loaded.workspaceId);
          if (stored) setRecoverablePrivateDraft(stored);
        }
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Could not open the local archive.');
        let rawJson: string | undefined;
        try {
          const stored = await repository.loadUnchecked();
          if (stored !== undefined) rawJson = JSON.stringify(stored, null, 2);
        } catch { /* Storage cannot be read at all, so there is nothing to export. */ }
        try {
          const rec = await repository.loadRecovery();
          if (!active) return;
          if (!rec) {
            setRecoveryInfo({ checked: true, available: false, rawJson });
          } else {
            const info = inspectBackupSize(rec);
            const { sha256 } = verifyBackupExport(rec, info.json);
            setRecoveryInfo({
              checked: true,
              available: true,
              revision: rec.revision,
              updatedAt: rec.updatedAt,
              nodeCount: rec.nodes.length,
              json: info.json,
              sha256,
              byteLength: info.byteLength,
              exceedsStandard: info.exceedsStandardLimit,
              rawJson,
            });
          }
        } catch (recErr) {
          if (active) {
            setRecoveryInfo({
              checked: true,
              available: false,
              rawJson,
              error: recErr instanceof Error ? recErr.message : 'Recovery snapshot is also unreadable.',
            });
          }
        }
      }
    }
    void initialize();

    const bc = 'BroadcastChannel' in window ? new BroadcastChannel(`${DATABASE_NAME}-updates`) : null;
    channel.current = bc;
    if (bc) {
      bc.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (active && data && typeof data === 'object' && 'revision' in data && typeof data.revision === 'number' && data.revision > (vaultRef.current?.revision ?? -1)) {
          setStale(true);
        }
      };
    }
    return () => {
      active = false;
      repository.close();
      bc?.close();
    };
  }, []);

  const commit = useCallback(async (change: (current: Vault) => Vault) => {
    if (!vaultRef.current || !repo.current) throw new Error('The workspace is still opening.');
    if (saving.current) throw new Error('A save is already in progress. Please try again.');
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const current = vaultRef.current;
      const next = change(structuredClone(current));
      const errors = validateVault(next).filter(d => d.severity === 'error');
      if (errors.length) throw new Error(errors.slice(0, 4).map(d => `${d.path}: ${d.message}`).join('\n'));
      const saved = await repo.current.save(next, current.revision);
      vaultRef.current = saved;
      setVault(saved);
      setStale(false);
      channel.current?.postMessage({ revision: saved.revision });
      // Browsers may clear ordinary site data when space runs low. Ask once there is work worth keeping.
      // The browser decides, and can refuse, so this does not replace downloaded backups.
      if (!IS_DEMO && !askedToPersist.current) {
        askedToPersist.current = true;
        void navigator.storage?.persist?.().catch(() => undefined);
      }
      return saved;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Save failed. Your previous archive is unchanged.';
      setError(message);
      throw e;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, []);

  async function reloadWorkspace() {
    try {
      const next = await repo.current?.load();
      if (!next) return false;
      vaultRef.current = next;
      setVault(next);
      setStale(false);
      setError('');
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Reload failed.');
      return false;
    }
  }

  async function downloadRecovery(multipart = false) {
    try {
      // Keep the bytes shown and tested, even if another tab rotates the previous snapshot.
      const { json, byteLength } = recoveryInfo;
      if (!json) throw new Error('No previous saved snapshot is available.');
      if (multipart) {
        const bundle = convertOversizedBackupToMultipart(json, { maxArchiveBytes: byteLength });
        downloadMultipartFiles(bundle, 'human-vault-recovery.manifest.json');
      } else downloadJson(json, 'human-vault-recovery.json');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Recovery snapshot could not be read.');
    }
  }

  function downloadRawWorkspace() {
    if (recoveryInfo.rawJson) downloadJson(recoveryInfo.rawJson, 'human-vault-raw-workspace.json');
  }

  return {
    vault, vaultRef, saving, busy, stale, error, setError, commit, reloadWorkspace,
    recoveryInfo, downloadRecovery, downloadRawWorkspace, recoverablePrivateDraft, setRecoverablePrivateDraft,
  };
}
