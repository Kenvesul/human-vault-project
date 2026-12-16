import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
  X,
} from 'lucide-react';
import type { GlossaryEntry, ReviewRecord, SourceRecord, TaxonomyProposal, Vault, VaultNode } from './model';
import { createNode, getPendingReviewItems, getRecordedTiers, latestGlossary, latestNodes, validateVault } from './domain';
import { makeInitialVault } from './seed';
import { IndexedDBRepository } from './repository';
import {
  createImportSession,
  ImportConflictError,
  inspectBackupSize,
  previewImportSession,
  serializeBackup,
  serializeMultipartBackup,
  type ConflictResolutionMap,
} from './transfer';
import type { CurationQueueViewState } from './components/CatalogPanel';
import type { ConflictInspectTarget, PausedImportState } from './components/BackupDialog';
import { activateWaitingUpdate, getServiceWorkerSnapshot, subscribeServiceWorker } from './serviceWorkerStatus';
import DemoBanner from './components/DemoBanner';
import ReferenceLibrary from './components/ReferenceLibrary';
import { IS_DEMO, PACK_NAME, REFERENCE_ALIASES, REFERENCE_INDEX } from './demo';
import IntroPanel from './components/IntroPanel';
import { isHomeRoute, nodeRoute, parseNodeRoute } from './routes';

type Page = 'explore' | 'glossary' | 'sources' | 'reviews' | 'guide';
// The first screen is the library. Load the graph, the record editor, the catalogue and the
// backup dialog only when they are needed, so a phone downloads less before it can show anything.
const Explorer = lazy(() => import('./components/Explorer'));
const NodeWorkbench = lazy(() => import('./components/NodeWorkbench'));
const CatalogPanel = lazy(() => import('./components/CatalogPanel'));
const BackupDialog = lazy(() => import('./components/BackupDialog'));
const loadingPanel = <div className="lazy-loading" role="status"><LoaderCircle size={16} className="spin" aria-hidden="true" /> Loading…</div>;

const DATABASE_NAME = IS_DEMO ? 'human-vault-demo' : 'human-vault';
const NAV = [
  { id: 'explore', label: 'Explore', icon: GitBranch },
  { id: 'glossary', label: 'Glossary', icon: BookOpen },
  { id: 'sources', label: 'Sources', icon: Database },
  { id: 'reviews', label: 'Evidence', icon: ShieldCheck },
  { id: 'guide', label: 'Field guide', icon: HelpCircle },
] as const;

interface StoredPrivateDraft {
  workspaceId: string;
  creating: boolean;
  baseRevisionId: string | null;
  baseVersion: number | null;
  savedAt: string;
  draft: VaultNode;
}

function privateDraftKey(workspaceId: string): string {
  return `human-vault-private-draft:${workspaceId}`;
}

function readStoredPrivateDraft(workspaceId: string): StoredPrivateDraft | null {
  try {
    const raw = window.localStorage.getItem(privateDraftKey(workspaceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPrivateDraft;
    if (parsed && parsed.workspaceId === workspaceId && parsed.draft && typeof parsed.draft.id === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredPrivateDraft(data: StoredPrivateDraft | null, workspaceId: string) {
  try {
    if (!data) window.localStorage.removeItem(privateDraftKey(workspaceId));
    else window.localStorage.setItem(privateDraftKey(workspaceId), JSON.stringify(data));
  } catch {
    // Ignore private storage quota issues without breaking editing.
  }
}

export default function App() {
  const [vault, setVault] = useState<Vault | null>(null);
  const vaultRef = useRef<Vault | null>(null);
  const repo = useRef<IndexedDBRepository | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const saving = useRef(false);
  const packRequestSeq = useRef(0);

  const [busy, setBusy] = useState(false);
  const [loadingPack, setLoadingPack] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [page, setPage] = useState<Page>('explore');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A shared link named a reference node that this workspace has not loaded yet.
  const [linkedNodeId, setLinkedNodeId] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [displayedRevisionId, setDisplayedRevisionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<VaultNode | null>(null);
  const [restoredDraft, setRestoredDraft] = useState<{ creating: boolean; baseNodeId: string | null; draft: VaultNode } | null>(null);
  const [parkedDraft, setParkedDraft] = useState<{ creating: boolean; baseNode: VaultNode | null; draft: VaultNode } | null>(null);
  const [recoverablePrivateDraft, setRecoverablePrivateDraft] = useState<StoredPrivateDraft | null>(null);
  const [editorEpoch, setEditorEpoch] = useState(0);

  const [backup, setBackup] = useState(false);
  const [pausedImport, setPausedImport] = useState<PausedImportState | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [curationState, setCurationState] = useState<CurationQueueViewState>({ scope: 'all', query: '', page: 1 });
  const [returnToCuration, setReturnToCuration] = useState(false);

  const [recoveryInfo, setRecoveryInfo] = useState<{
    checked: boolean;
    available: boolean;
    revision?: number;
    updatedAt?: string;
    nodeCount?: number;
    byteLength?: number;
    exceedsStandard?: boolean;
    error?: string;
  }>({ checked: false, available: false });

  const swSnapshot = useSyncExternalStore(subscribeServiceWorker, getServiceWorkerSnapshot);

  const dirtyRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const onDirtyChange = useCallback((value: boolean) => { dirtyRef.current = value; setDirty(value); }, []);

  // HV-01: Separate permission check from actually clearing dirty flags or active drafts.
  function confirmLeaveIfDirty(): boolean {
    if (saving.current) return false;
    if (dirtyRef.current && !window.confirm('Discard unsaved changes? Save your draft before leaving to keep them.')) return false;
    return true;
  }

  function cancelPackRequest() {
    packRequestSeq.current += 1;
    setLoadingPack(false);
  }

  function discardActiveForms() {
    cancelPackRequest();
    // A pending or parked draft belongs to the recovery prompt until it is explicitly handled.
    if (dirtyRef.current && page === 'explore' && vaultRef.current && !parkedDraft && !recoverablePrivateDraft) {
      writeStoredPrivateDraft(null, vaultRef.current.workspaceId);
    }
    setDraft(null);
    setRestoredDraft(null);
    setEditorEpoch(e => e + 1);
    onDirtyChange(false);
  }

  function navigate(next: Page) {
    if (next === page) return;
    if (!confirmLeaveIfDirty()) return;
    discardActiveForms();
    setCatalogSearch('');
    setReturnToCuration(false);
    setPage(next);
  }

  function inspectConflictTarget(target: ConflictInspectTarget, pausedState: PausedImportState): boolean {
    if (!confirmLeaveIfDirty()) return false;
    discardActiveForms();
    setBackup(false);
    setPausedImport({ ...pausedState, inspectedLabel: target.displayName });
    if (target.entityType === 'review') {
      setCatalogSearch(target.entityId);
      setPage('reviews');
    } else if (target.entityType === 'node') {
      const nodeId = target.targetNodeId ?? target.entityId;
      setSelectedId(nodeId);
      setSelectedVersion(target.version ?? null);
      setDisplayedRevisionId(null);
      setPage('explore');
    } else if (target.entityType === 'glossary' || target.entityType === 'taxonomy-proposal') {
      setCatalogSearch(target.entityId);
      setPage('glossary');
    } else if (target.entityType === 'source') {
      setCatalogSearch(target.entityId);
      setPage('sources');
    }
    return true;
  }

  function closeNode() {
    if (!confirmLeaveIfDirty()) return;
    discardActiveForms();
    setSelectedId(null);
    setSelectedVersion(null);
    setDisplayedRevisionId(null);
  }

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
        try {
          const rec = await repository.loadRecovery();
          if (!active) return;
          if (!rec) {
            setRecoveryInfo({ checked: true, available: false });
          } else {
            const info = inspectBackupSize(rec);
            setRecoveryInfo({
              checked: true,
              available: true,
              revision: rec.revision,
              updatedAt: rec.updatedAt,
              nodeCount: rec.nodes.length,
              byteLength: info.byteLength,
              exceedsStandard: info.exceedsStandardLimit,
            });
          }
        } catch (recErr) {
          if (active) {
            setRecoveryInfo({
              checked: true,
              available: false,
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
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', online);
    return () => {
      active = false;
      repository.close();
      bc?.close();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', online);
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

  async function saveNode(node: VaultNode) {
    await commit(v => ({ ...v, nodes: [...v.nodes, node] }));
    setSelectedId(node.id);
    setSelectedVersion(null);
    setDisplayedRevisionId(node.revisionId);
    setDraft(null);
    setRestoredDraft(null);
    if (vaultRef.current && !parkedDraft && !recoverablePrivateDraft) writeStoredPrivateDraft(null, vaultRef.current.workspaceId);
    setNotice(`Saved ${node.id}, version ${node.version}.`);
  }

  async function saveGlossary(entry: GlossaryEntry) {
    await commit(v => ({ ...v, glossary: [...v.glossary, entry] }));
    setNotice(`Saved glossary revision for ${entry.name}.`);
  }

  async function saveSource(source: SourceRecord) {
    await commit(v => ({ ...v, sources: [...v.sources, source] }));
    setNotice('Source added to your reference library.');
  }

  async function saveReview(review: ReviewRecord) {
    await commit(v => ({ ...v, reviews: [...v.reviews, review] }));
    setNotice('Local evidence record saved.');
  }

  async function saveTaxonomyProposal(proposal: TaxonomyProposal) {
    await commit(v => ({ ...v, taxonomyProposals: [...(v.taxonomyProposals ?? []), proposal] }));
    setNotice(`Saved taxonomy proposal for "${proposal.value}".`);
  }

  async function loadReferenceKnowledgeBase(openId?: string) {
    if (!vaultRef.current || loadingPack || !confirmLeaveIfDirty()) return;
    const seq = ++packRequestSeq.current;
    setError('');
    setLoadingPack(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/knowledge-base.json`);
      if (seq !== packRequestSeq.current) return;
      if (!response.ok) throw new Error('Could not load the reference knowledge base file.');
      const text = await response.text();
      if (seq !== packRequestSeq.current || !vaultRef.current) return;
      // Re-check dirty guard in case the user started typing while fetch was in flight.
      if (dirtyRef.current && !confirmLeaveIfDirty()) return;

      const session = createImportSession(text);
      try {
        const preview = previewImportSession(session, vaultRef.current);
        if (preview.diagnostics.some(d => d.severity === 'error')) {
          throw new Error('The reference knowledge base failed validation.');
        }
        if (preview.noChanges) {
          discardActiveForms();
          setNotice(`${PACK_NAME} is already up to date.`);
          return;
        }
        await commit(() => preview.vault);
        discardActiveForms();
        if (openId) {
          setSelectedId(openId);
          setSelectedVersion(null);
          setDisplayedRevisionId(null);
        }
        setNotice(`${PACK_NAME} loaded. ${latestNodes(preview.vault).length} active nodes in this browser. AI drafts await human review.`);
      } catch (e) {
        if (e instanceof ImportConflictError) {
          setPausedImport({
            filename: `knowledge-base.json (${PACK_NAME})`,
            text,
            session,
            baseRevision: vaultRef.current.revision,
            resolutions: {} as ConflictResolutionMap,
          });
          setBackup(true);
          return;
        }
        throw e;
      }
    } catch (e) {
      if (seq === packRequestSeq.current) {
        setError(e instanceof Error ? e.message : 'Could not load the reference knowledge base.');
      }
    } finally {
      if (seq === packRequestSeq.current) setLoadingPack(false);
    }
  }

  async function reload() {
    if (!confirmLeaveIfDirty()) return;
    try {
      const next = await repo.current?.load();
      if (next) {
        vaultRef.current = next;
        setVault(next);
        discardActiveForms();
        setStale(false);
        setError('');
        setNotice('Latest workspace loaded.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reload failed.');
    }
  }

  async function downloadRecovery() {
    try {
      const old = await repo.current?.loadRecovery();
      if (!old) throw new Error('No previous saved snapshot is available.');
      const url = URL.createObjectURL(new Blob([serializeBackup(old)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'human-vault-recovery.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recovery snapshot could not be read.');
    }
  }

  async function downloadMultipartRecovery() {
    try {
      const old = await repo.current?.loadRecovery();
      if (!old) throw new Error('No previous saved snapshot is available.');
      const bundle = serializeMultipartBackup(old);
      const downloadJson = (json: string, name: string) => {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      downloadJson(bundle.manifestJson, 'human-vault-recovery.manifest.json');
      bundle.parts.forEach((p, idx) => setTimeout(() => downloadJson(p.json, p.filename), (idx + 1) * 80));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Multipart recovery snapshot could not be read.');
    }
  }

  function newNode() {
    if (!vault || !confirmLeaveIfDirty()) return;
    discardActiveForms();
    setDraft(createNode(vault));
    setSelectedId(null);
    setSelectedVersion(null);
    setDisplayedRevisionId(null);
    setReturnToCuration(false);
    setPage('explore');
  }

  function selectNode(id: string, version: number | null = null, fromCuration = false) {
    if (id === selectedId && version === selectedVersion && !draft && !restoredDraft && page === 'explore') return;
    if (!confirmLeaveIfDirty()) return;
    discardActiveForms();
    setSelectedId(id);
    setSelectedVersion(version);
    setDisplayedRevisionId(null);
    setReturnToCuration(fromCuration);
    setPage('explore');
  }

  const handleParkDraft = (activeDraft: VaultNode, destination: 'sources' | 'glossary') => {
    if (!vault) return;
    const baseNode = latestNodes(vault, true).find(n => n.id === activeDraft.id) ?? null;
    const isCreate = Boolean(draft) || Boolean(restoredDraft?.creating);
    setParkedDraft({ creating: isCreate, baseNode, draft: activeDraft });
    writeStoredPrivateDraft({
      workspaceId: vault.workspaceId,
      creating: isCreate,
      baseRevisionId: baseNode?.revisionId ?? null,
      baseVersion: baseNode?.version ?? null,
      savedAt: new Date().toISOString(),
      draft: activeDraft,
    }, vault.workspaceId);
    // Deliberately clear the active form state so user can author a Source or Glossary term without losing the parked node.
    setDraft(null);
    setRestoredDraft(null);
    setEditorEpoch(e => e + 1);
    onDirtyChange(false);
    setCatalogSearch('');
    setPage(destination);
  };

  function resumeParkedDraft() {
    if (!parkedDraft || !confirmLeaveIfDirty()) return;
    discardActiveForms();
    if (parkedDraft.creating) {
      setDraft(parkedDraft.draft);
      setSelectedId(null);
    } else {
      setSelectedId(parkedDraft.baseNode?.id ?? parkedDraft.draft.id);
      setRestoredDraft({ creating: false, baseNodeId: parkedDraft.baseNode?.id ?? parkedDraft.draft.id, draft: parkedDraft.draft });
    }
    setParkedDraft(null);
    setPage('explore');
  }

  function restorePrivateDraft() {
    if (!vault || !recoverablePrivateDraft || !confirmLeaveIfDirty()) return;
    discardActiveForms();
    const rec = recoverablePrivateDraft;
    if (rec.creating) {
      setDraft(rec.draft);
      setSelectedId(null);
    } else {
      const latestBase = latestNodes(vault, true).find(n => n.id === rec.draft.id);
      setSelectedId(rec.draft.id);
      setRestoredDraft({
        creating: false,
        baseNodeId: latestBase?.id ?? rec.draft.id,
        draft: latestBase ? { ...rec.draft, version: latestBase.version + 1 } : rec.draft,
      });
    }
    setRecoverablePrivateDraft(null);
    setPage('explore');
  }

  const tiers = useMemo(() => (vault ? getRecordedTiers(vault) : new Map()), [vault]);
  const { pendingReviewCount, pendingNodeIds } = useMemo(() => {
    const pendingNodeIds = new Set<string>();
    if (!vault) return { pendingReviewCount: 0, pendingNodeIds };
    const queue = getPendingReviewItems(vault);
    for (const item of queue.aiClaims) {
      if (item.entityType === 'node') pendingNodeIds.add(item.entityId);
    }
    const pendingReviewCount = queue.aiClaims.length + queue.proposedGlossary.length + queue.proposedTaxonomy.length;
    return { pendingReviewCount, pendingNodeIds };
  }, [vault]);

  const allNodes = useMemo(() => vault ? latestNodes(vault, true) : [], [vault]);
  const nodes = useMemo(() => allNodes.filter(node => !node.archived), [allNodes]);
  const termCount = useMemo(() => vault ? latestGlossary(vault).length : 0, [vault]);
  const latestSelected = draft
    ? draft
    : restoredDraft
      ? allNodes.find(n => n.id === restoredDraft.baseNodeId) ?? restoredDraft.draft
      : allNodes.find(n => n.id === selectedId) ?? null;

  // Explicit displayed revision carried into Evidence -> Record attestation (HV-02).
  const activeDisplayedRevisionId = useMemo(() => {
    if (!vault || draft || restoredDraft || !latestSelected) return undefined;
    if (displayedRevisionId && vault.nodes.some(n => n.revisionId === displayedRevisionId && n.id === latestSelected.id)) {
      return displayedRevisionId;
    }
    if (selectedVersion != null) {
      const pinned = vault.nodes.find(n => n.id === latestSelected.id && n.version === selectedVersion);
      if (pinned) return pinned.revisionId;
    }
    return latestSelected.revisionId;
  }, [vault, draft, restoredDraft, latestSelected, displayedRevisionId, selectedVersion]);

  // Shareable links: #/node/PA000002 opens a record, #/node/PA000002/v3 one version of it.
  const routeReady = useRef(false);
  const handledHash = useRef<string | null>(null);
  const followRoute = useRef<(hash: string) => void>(() => {});
  useEffect(() => {
    followRoute.current = (hash: string) => {
      const current = vaultRef.current;
      if (!current || hash === handledHash.current) return;
      handledHash.current = hash;
      const route = parseNodeRoute(hash);
      if (!route) {
        if (isHomeRoute(hash)) {
          setLinkedNodeId(null);
          if (selectedId && !draft && !restoredDraft) closeNode();
        }
        return;
      }
      // A record that moved keeps its old ID, archived. A link to that ID opens the new record,
      // unless it names a version: a citation of an exact version must keep showing that version.
      let { id } = route;
      const oldRevisions = current.nodes.filter(node => node.id === id);
      const movedTo = [...(current.legacyAliases ?? []).filter(alias => alias.kind === 'node'), ...REFERENCE_ALIASES]
        .find(alias => alias.legacyId === id)?.canonicalId;
      const oldLatest = oldRevisions.reduce<VaultNode | undefined>((latest, node) => (!latest || node.version > latest.version ? node : latest), undefined);
      if (movedTo && route.version === null && (!oldLatest || oldLatest.archived)) {
        setNotice(`${id} has moved to ${movedTo}. Links to the old ID open the record at its new ID.`);
        id = movedTo;
        // Replace, not push, so Back does not return to the old ID and redirect again.
        handledHash.current = nodeRoute(id);
        history.replaceState(null, '', nodeRoute(id));
      }
      const revisions = current.nodes.filter(node => node.id === id);
      if (revisions.length) {
        setLinkedNodeId(null);
        selectNode(id, revisions.some(node => node.version === route.version) ? route.version : null);
      } else if (REFERENCE_INDEX.some(node => node.id === id)) {
        setLinkedNodeId(id);
        if (page !== 'explore') navigate('explore');
      } else {
        setError(`No record ${id} in this workspace or in the ${PACK_NAME.toLowerCase()}.`);
      }
    };
  });
  useEffect(() => {
    // Keep the address bar in step with the open record, so it can be copied and shared.
    if (!vault || !routeReady.current) return;
    const target = page === 'explore' && selectedId && !draft && !restoredDraft ? nodeRoute(selectedId, selectedVersion) : '';
    const hash = window.location.hash;
    if (target ? hash === target : !parseNodeRoute(hash) || linkedNodeId) return;
    handledHash.current = target;
    history.pushState(null, '', target || `${window.location.pathname}${window.location.search}`);
  }, [vault, page, selectedId, selectedVersion, draft, restoredDraft, linkedNodeId]);
  useEffect(() => {
    if (!vault || routeReady.current) return;
    routeReady.current = true;
    followRoute.current(window.location.hash);
  }, [vault]);
  useEffect(() => {
    const onChange = () => followRoute.current(window.location.hash);
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);

  function openReferenceNode(id: string) {
    if (vaultRef.current?.nodes.some(node => node.id === id)) selectNode(id);
    else void loadReferenceKnowledgeBase(id);
  }
  const linkedTitle = linkedNodeId ? REFERENCE_INDEX.find(node => node.id === linkedNodeId)?.title : undefined;

  const consistent = vault ? nodes.filter(n => tiers.get(n.revisionId) !== 'Draft').length : 0;

  const stalePrivateBase = useMemo(() => {
    if (!vault || !recoverablePrivateDraft || recoverablePrivateDraft.creating) return null;
    const currentLatest = latestNodes(vault, true).find(n => n.id === recoverablePrivateDraft.draft.id);
    if (!currentLatest || currentLatest.revisionId === recoverablePrivateDraft.baseRevisionId) return null;
    return currentLatest;
  }, [vault, recoverablePrivateDraft]);

  if (!vault) {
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
                <button className="button secondary" onClick={() => void downloadMultipartRecovery()}>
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
              {id === 'explore' && nodes.length > 0 && <span className="nav-count">{nodes.length}</span>}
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
                  <button className="button secondary compact" onClick={() => { cancelPackRequest(); setBackup(true); }}>
                    <Download size={15} /><span>Back up / import</span>
                  </button>
                  <button className="button secondary compact" disabled={busy} onClick={newNode}>
                    <Plus size={16} /><span>New node</span>
                  </button>
                </div>
              </details>
            ) : (
              <>
                <button className="button secondary compact" onClick={() => { cancelPackRequest(); setBackup(true); }}>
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

        {linkedNodeId && (
          <div role="status" className="banner warning">
            <span>
              This link opens <strong>{linkedTitle ?? linkedNodeId}</strong> ({linkedNodeId}) from the {PACK_NAME.toLowerCase()}, which is not loaded in this browser yet.
            </span>
            <div className="row">
              <button type="button" className="button secondary compact" disabled={busy || loadingPack} onClick={() => { const id = linkedNodeId; setLinkedNodeId(null); void loadReferenceKnowledgeBase(id); }}>
                Load &amp; open
              </button>
              <button type="button" className="button secondary compact" onClick={() => setLinkedNodeId(null)}>Not now</button>
            </div>
          </div>
        )}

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

        {stale && (
          <div role="alert" className="banner warning">
            Another tab saved a newer version. Copy any unsaved text before loading it.
            <button className="button secondary compact" disabled={busy} onClick={() => void reload()}>Load latest workspace</button>
          </div>
        )}

        {parkedDraft && (
          <div role="status" className="banner warning">
            <span>
              Node draft <strong>{parkedDraft.draft.title || parkedDraft.draft.id}</strong> is parked privately while adding supporting records.
            </span>
            <div className="row">
              <button type="button" className="button secondary compact" onClick={resumeParkedDraft}>Return to node draft</button>
              <button
                type="button"
                className="button secondary compact"
                onClick={() => {
                  setParkedDraft(null);
                  writeStoredPrivateDraft(null, vault.workspaceId);
                }}
              >
                Discard parked draft
              </button>
            </div>
          </div>
        )}

        {recoverablePrivateDraft && !parkedDraft && !draft && !restoredDraft && (
          <div role="status" className="banner warning">
            <span>
              Uncommitted private draft found for <strong>{recoverablePrivateDraft.draft.title || recoverablePrivateDraft.draft.id}</strong> ({recoverablePrivateDraft.savedAt.slice(0, 16).replace('T', ' ')} UTC).
              {stalePrivateBase ? ` Warning: saved workspace moved to v${stalePrivateBase.version} since this draft started.` : ''}
            </span>
            <div className="row">
              <button type="button" className="button secondary compact" onClick={restorePrivateDraft}>
                {stalePrivateBase ? `Compare & rebase onto v${stalePrivateBase.version}` : 'Restore private draft'}
              </button>
              <button
                type="button"
                className="button secondary compact"
                onClick={() => {
                  writeStoredPrivateDraft(null, vault.workspaceId);
                  setRecoverablePrivateDraft(null);
                }}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {returnToCuration && page !== 'reviews' && (
          <div role="status" className="banner success">
            <span>Inspecting item from Curation Queue.</span>
            <button type="button" className="button secondary compact" onClick={() => { if (confirmLeaveIfDirty()) { discardActiveForms(); setReturnToCuration(false); setPage('reviews'); } }}>
              Return to curation queue
            </button>
          </div>
        )}

        {pausedImport && !backup && (
          <div role="status" className="banner warning">
            <span>Import paused while inspecting <strong>{pausedImport.inspectedLabel || pausedImport.filename}</strong>.</span>
            <div className="row">
              <button className="button secondary compact" onClick={() => setBackup(true)}>Return to import conflicts</button>
              <button className="button secondary compact" onClick={() => setPausedImport(null)}>Discard paused import</button>
            </div>
          </div>
        )}

        {error && <div role="alert" className="banner error"><span>{error}</span><button className="icon-button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
        {notice && <div role="status" className="banner success"><span><Check size={15} />{notice}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16} /></button></div>}

        <main id="main-content" className="page-content">
          {page === 'explore' && !latestSelected && <IntroPanel onOpen={openReferenceNode} />}
          <Suspense fallback={loadingPanel}>
          {page === 'explore' && !latestSelected && !allNodes.length ? (
            <ReferenceLibrary
              busy={busy}
              loading={loadingPack}
              onLoad={id => void loadReferenceKnowledgeBase(id)}
              onGuide={() => navigate('guide')}
            />
          ) : page === 'explore' ? (
            <>
              <div className="page-heading">
                <div>
                  <h1>Knowledge explorer</h1>
                </div>
                <div className="collection-stats">
                  <div><strong>{nodes.length}</strong><span>Active nodes</span></div>
                  <div><strong>{consistent}</strong><span>Structurally consistent</span></div>
                  <div><strong>{vault.sources.length}</strong><span>Sources</span></div>
                </div>
              </div>
              <div className={`workspace-grid ${latestSelected ? 'has-selection' : ''}`}>
                <Explorer
                  vault={vault}
                  tiers={tiers}
                  pendingNodeIds={pendingNodeIds}
                  selectedId={selectedId}
                  onSelect={(id, ver) => selectNode(id, ver ?? null)}
                  onCreate={newNode}
                  busy={busy}
                  onMove={async (id, x, y) => { await commit(v => ({ ...v, positions: { ...v.positions, [id]: { x, y } } })); }}
                  onResetLayout={async () => { await commit(v => ({ ...v, positions: {} })); setNotice('Graph layout reset to automatic dependency hierarchy.'); }}
                />
                {latestSelected && (
                  <NodeWorkbench
                    key={`${latestSelected.revisionId}-${Boolean(draft)}-${restoredDraft ? 'restored' : 'std'}-${selectedVersion ?? 'latest'}-${editorEpoch}`}
                    vault={vault}
                    node={latestSelected}
                    creating={Boolean(draft) || Boolean(restoredDraft?.creating)}
                    initialVersion={selectedVersion}
                    displayedRevisionId={activeDisplayedRevisionId}
                    initialDraft={restoredDraft?.draft ?? null}
                    onDraftChange={activeDraft => {
                      if (!vaultRef.current || parkedDraft || recoverablePrivateDraft) return;
                      if (activeDraft) {
                        writeStoredPrivateDraft({
                          workspaceId: vaultRef.current.workspaceId,
                          creating: Boolean(draft) || Boolean(restoredDraft?.creating),
                          baseRevisionId: latestSelected.revisionId,
                          baseVersion: latestSelected.version,
                          savedAt: new Date().toISOString(),
                          draft: activeDraft,
                        }, vaultRef.current.workspaceId);
                      } else {
                        writeStoredPrivateDraft(null, vaultRef.current.workspaceId);
                      }
                    }}
                    onDisplayedRevisionChange={setDisplayedRevisionId}
                    onParkDraft={parkedDraft || recoverablePrivateDraft ? undefined : handleParkDraft}
                    onRecordEvidence={revId => {
                      setDisplayedRevisionId(revId);
                      setPage('reviews');
                    }}
                    onSave={saveNode}
                    onSelect={(id, ver) => selectNode(id, ver ?? null)}
                    onClose={closeNode}
                    onDirtyChange={onDirtyChange}
                    busy={busy}
                  />
                )}
              </div>
            </>
          ) : page === 'guide' ? (
            <FieldGuide />
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">THE FOUNDATIONS OF KNOWLEDGE</span>
                  <h1>{page === 'glossary' ? 'A shared vocabulary.' : page === 'sources' ? 'Follow the evidence.' : 'Make trust traceable.'}</h1>
                  <p>{page === 'glossary' ? 'Materials, tools, processes, and concepts with stable references.' : page === 'sources' ? 'Keep source locations, authorship, and reuse information together.' : 'Record human review and independent replication for exact revisions.'}</p>
                </div>
              </div>
              <CatalogPanel
                key={`${page}-${catalogSearch}`}
                vault={vault}
                tab={page}
                initialSearch={catalogSearch}
                onSaveGlossary={saveGlossary}
                onSaveSource={saveSource}
                onSaveReview={saveReview}
                onSaveTaxonomyProposal={saveTaxonomyProposal}
                onOpenNode={(id, ver) => selectNode(id, ver ?? null, page === 'reviews')}
                onOpenGlossaryTerm={termId => {
                  if (!confirmLeaveIfDirty()) return;
                  discardActiveForms();
                  setCatalogSearch(termId);
                  setReturnToCuration(page === 'reviews');
                  setPage('glossary');
                }}
                onOpenSource={sourceId => {
                  if (!confirmLeaveIfDirty()) return;
                  discardActiveForms();
                  setCatalogSearch(sourceId);
                  setReturnToCuration(page === 'reviews');
                  setPage('sources');
                }}
                selectedRevisionId={activeDisplayedRevisionId}
                curationState={curationState}
                onCurationStateChange={setCurationState}
                onDirtyChange={onDirtyChange}
                busy={busy}
              />
            </>
          )}
          </Suspense>
        </main>

        <footer className="app-footer">
          <span>Human Vault · {IS_DEMO ? 'Public demo' : 'Local edition'} · 0.2.0</span>
          <span>
            Workspace revision {vault.revision} · {new Date(vault.updatedAt).toLocaleDateString()}
            {swSnapshot.activeRelease ? ` · Shell ${swSnapshot.activeRelease.slice(0, 8)}` : ''}
          </span>
        </footer>
      </div>

      {backup && (
        <Suspense fallback={loadingPanel}>
        <BackupDialog
          vault={vault}
          busy={busy}
          initialImport={pausedImport}
          onInspectTarget={inspectConflictTarget}
          onClose={() => { setBackup(false); setPausedImport(null); }}
          onImport={async next => {
            if (!confirmLeaveIfDirty()) throw new Error('Import cancelled. Your unsaved form is unchanged.');
            await commit(() => next);
            discardActiveForms();
            setPausedImport(null);
            setNotice('Archive imported successfully.');
          }}
        />
        </Suspense>
      )}
    </div>
  );
}

function FieldGuide() {
  return (
    <article className="field-guide">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A PRACTICAL START</span>
          <h1>Knowledge grows through evidence.</h1>
          <p>A guide to recording, connecting, and preserving what people know how to do.</p>
        </div>
      </div>
      <div className="guide-grid">
        <section className="card"><span className="step-number">01</span><h2>Begin with a draft</h2><p>Add a title, author, and branch. Record source material in Sources, then connect each claim to its evidence. Missing information belongs in an explicit unknown field with a reason.</p><p>Use Glossary for materials and tools. New terms begin as proposals; accepting one records the responsible maintainer. Propose new tags, epochs, or sub-blocks through the Taxonomy Proposals queue.</p></section>
        <section className="card"><span className="step-number">02</span><h2>Connect the prerequisites</h2><p>A prerequisite means another node is needed first. These links cannot form a cycle. An “improves” link describes a useful feedback relationship and may loop back.</p><p>Pin a dependency to a version when reproducibility matters. Inspect the ordered build sequence and full-chain Bill of Materials directly in the Node Reader.</p></section>
        <section className="card"><span className="step-number">03</span><h2>Keep every revision</h2><p>Editing creates a new version. Old instructions and evidence remain readable with structured diffs. Archive a node when it should leave the active collection; dependent references are preserved.</p><p>Review and replication records apply to the exact version assessed. A new version starts its own evidence history.</p></section>
        <section className="card"><span className="step-number">04</span><h2>Own and publish your archive</h2><p>Changes are stored in IndexedDB on this device. Download a complete JSON backup regularly (or multipart backups for archives over 20 MiB), export sources as BibTeX, or generate a FAIR publication package with CC BY 4.0 metadata and pinned context manifests.</p><p>The application works offline after loading from a production build. External videos and papers still need a connection. Clearing site data removes the local archive.</p></section>
      </div>
      <section className="card evidence-guide">
        <h2>Four evidence tiers</h2>
        <ol>
          <li><strong>Draft</strong><span>Work in progress. Missing evidence or unaccepted AI claims remain visible.</span></li>
          <li><strong>Internally consistent</strong><span>Passes structural and provenance-completeness checks. This does not establish scientific correctness.</span></li>
          <li><strong>Expert reviewed</strong><span>A named reviewer has recorded approval and qualifications for this revision.</span></li>
          <li><strong>Physically replicated</strong><span>An independent contributor has recorded a successful attempt, conditions, measurements, and supporting evidence.</span></li>
        </ol>
        <div className="notice">This local edition records attestations supplied by the user. It does not authenticate reviewer identities or certify safety. Conditions and hazards must be assessed separately.</div>
      </section>
      <section className="card">
        <h2>Human knowledge, visible assistance</h2>
        <p>The Genesis corpus is authored by humans. AI-assisted candidates must keep their origin, model, and source information and require recorded human acceptance. Neither a source link nor a completed form is proof that an instruction works.</p>
        <p>Store unsuccessful replications and disagreements too. They help the next contributor understand where knowledge stops.</p>
      </section>
      <section className="card">
        <h2>Machine-readable schema &amp; research behind the design</h2>
        <div className="reference-links">
          <a href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noreferrer">Human Vault JSON Schema v2 (Draft 2020-12) <ExternalLink size={14} /></a>
          <a href={`${import.meta.env.BASE_URL}schema/human-vault-publication-v2.schema.json`} target="_blank" rel="noreferrer">Human Vault Publication Schema v2 (Draft 2020-12) <ExternalLink size={14} /></a>
          <a href="https://www.nature.com/articles/sdata201618" target="_blank" rel="noreferrer">FAIR principles for reusable scientific data <ExternalLink size={14} /></a>
          <a href="https://www.w3.org/TR/prov-o/" target="_blank" rel="noreferrer">W3C provenance model <ExternalLink size={14} /></a>
          <a href="https://www.nationalacademies.org/read/25303/chapter/3" target="_blank" rel="noreferrer">National Academies: reproducibility and replicability <ExternalLink size={14} /></a>
          <a href="https://www.inkandswitch.com/essay/local-first/" target="_blank" rel="noreferrer">Local-first software and data ownership <ExternalLink size={14} /></a>
          <a href="https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity" target="_blank" rel="noreferrer">What ORCID does and does not verify <ExternalLink size={14} /></a>
        </div>
      </section>
    </article>
  );
}
