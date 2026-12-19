import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Check, LoaderCircle, X } from 'lucide-react';
import type { GlossaryEntry, ReviewRecord, SourceCheck, SourceRecord, TaxonomyProposal, VaultNode } from './model';
import { SourceChecksContext } from './components/sourceChecks';
import { createNode, latestNodes, resolveNodeRevision } from './domain';
import { createImportSession, ImportConflictError, previewImportSession } from './transfer';
import CatalogPanel, { type CurationQueueViewState } from './components/CatalogPanel';
import type { ConflictInspectTarget, PausedImportState } from './components/BackupDialog';
import ReferenceLibrary from './components/ReferenceLibrary';
import { IS_DEMO, PACK_NAME } from './demo';
import IntroPanel from './components/IntroPanel';
import NodeLinkBanner from './components/NodeLinkBanner';
import type { NodeRoute, PendingNodeLink } from './routes';
import { useNodeRouting } from './useNodeRouting';
import { useWorkspace } from './workspace/useWorkspace';
import { useWorkspaceSummary } from './workspace/useWorkspaceSummary';
import { writeStoredPrivateDraft, type StoredPrivateDraft } from './workspace/privateDrafts';
import DraftPrompts from './workspace/DraftPrompts';
import StartupScreen from './workspace/StartupScreen';
import WorkspaceShell, { type Page } from './workspace/WorkspaceShell';

const FieldGuide = lazy(() => import('./workspace/FieldGuide'));
const Explorer = lazy(() => import('./components/Explorer'));
const NodeWorkbench = lazy(() => import('./components/NodeWorkbench'));
const BackupDialog = lazy(() => import('./components/BackupDialog'));
const loadingPanel = <div className="lazy-loading" role="status"><LoaderCircle size={16} className="spin" aria-hidden="true" /> Loading…</div>;

export default function App() {
  const {
    vault, vaultRef, saving, busy, stale, error, setError, commit, reloadWorkspace,
    recoveryInfo, downloadRecovery, downloadRawWorkspace, recoverablePrivateDraft, setRecoverablePrivateDraft,
  } = useWorkspace();
  const { sourceChecks, tiers, pendingReviewCount, pendingNodeIds, allNodes, nodes, termCount, consistent } = useWorkspaceSummary(vault);
  const packRequestSeq = useRef(0);
  const [loadingPack, setLoadingPack] = useState(false);
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState<Page>('explore');
  const [selection, setSelection] = useState<NodeRoute | null>(null);
  const selectedId = selection?.id ?? null;
  const [pendingLink, setPendingLink] = useState<PendingNodeLink | null>(null);
  const [draft, setDraft] = useState<VaultNode | null>(null);
  const [restoredDraft, setRestoredDraft] = useState<{ creating: boolean; baseNodeId: string | null; draft: VaultNode } | null>(null);
  const [parkedDraft, setParkedDraft] = useState<StoredPrivateDraft | null>(null);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [draftNotKept, setDraftNotKept] = useState(false);

  // Editing continues either way, but the author must know when a closed tab would lose the draft.
  function storePrivateDraft(data: StoredPrivateDraft | null, workspaceId: string) {
    const written = writeStoredPrivateDraft(data, workspaceId);
    setDraftNotKept(Boolean(data) && !written);
  }

  const [backup, setBackup] = useState(false);
  const [pausedImport, setPausedImport] = useState<PausedImportState | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [curationState, setCurationState] = useState<CurationQueueViewState>({ scope: 'all', query: '', page: 1 });
  const [returnToCuration, setReturnToCuration] = useState(false);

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
    setPendingLink(null);
    // A pending or parked draft belongs to the recovery prompt until it is explicitly handled.
    if (dirtyRef.current && page === 'explore' && vaultRef.current && !parkedDraft && !recoverablePrivateDraft) {
      storePrivateDraft(null, vaultRef.current.workspaceId);
    }
    setDraft(null);
    setRestoredDraft(null);
    setEditorEpoch(e => e + 1);
    onDirtyChange(false);
  }

  function openCatalogRecord(destination: 'glossary' | 'sources', id: string) {
    if (!confirmLeaveIfDirty()) return;
    discardActiveForms();
    setCatalogSearch(id);
    setReturnToCuration(page === 'reviews' || returnToCuration);
    setPage(destination);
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
      setSelection({ id: nodeId, version: target.version ?? null });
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
    setSelection(null);
  }

  async function saveNode(node: VaultNode) {
    await commit(v => ({ ...v, nodes: [...v.nodes, node] }));
    setSelection({ id: node.id, version: null });
    setDraft(null);
    setRestoredDraft(null);
    if (vaultRef.current && !parkedDraft && !recoverablePrivateDraft) storePrivateDraft(null, vaultRef.current.workspaceId);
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

  async function saveSourceCheck(check: SourceCheck) {
    if (IS_DEMO) throw new Error('Source checks are available in the local edition.');
    await commit(v => ({ ...v, sourceChecks: [...(v.sourceChecks ?? []), check] }));
  }

  async function saveReview(review: ReviewRecord) {
    await commit(v => ({ ...v, reviews: [...v.reviews, review] }));
    setNotice('Local evidence record saved.');
  }

  async function saveTaxonomyProposal(proposal: TaxonomyProposal) {
    await commit(v => ({ ...v, taxonomyProposals: [...(v.taxonomyProposals ?? []), proposal] }));
    setNotice(`Saved taxonomy proposal for "${proposal.value}".`);
  }

  async function loadReferenceKnowledgeBase(open?: NodeRoute) {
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
        if (open && !resolveNodeRevision(preview.vault, open.id, open.version)) {
          throw new Error('The requested revision is missing from this collection. No records were imported.');
        }
        if (!preview.noChanges) await commit(() => preview.vault);
        discardActiveForms();
        if (open) setSelection(open);
        if (preview.noChanges) {
          setNotice(`${PACK_NAME} is already up to date.`);
          return;
        }
        setNotice(`${PACK_NAME} loaded. ${latestNodes(preview.vault).length} active nodes in this browser. AI drafts await human review.`);
      } catch (e) {
        if (e instanceof ImportConflictError) {
          setPausedImport({
            filename: `knowledge-base.json (${PACK_NAME})`,
            session,
            baseRevision: vaultRef.current.revision,
            resolutions: {},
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
    if (!confirmLeaveIfDirty() || !await reloadWorkspace()) return;
    discardActiveForms();
    setNotice('Latest workspace loaded.');
  }

  function newNode() {
    if (!vault || !confirmLeaveIfDirty()) return;
    discardActiveForms();
    setDraft(createNode(vault));
    setSelection(null);
    setReturnToCuration(false);
    setPage('explore');
  }

  function selectNode(id: string, version: number | null = null) {
    if (id === selectedId && version === selection?.version && !draft && !restoredDraft && page === 'explore') return;
    if (!confirmLeaveIfDirty()) return;
    discardActiveForms();
    setSelection({ id, version });
    setReturnToCuration(page === 'reviews' || returnToCuration);
    setPage('explore');
  }

  const handleParkDraft = (activeDraft: VaultNode, destination: 'sources' | 'glossary') => {
    if (!vault) return;
    const baseNode = latestNodes(vault, true).find(n => n.id === activeDraft.id) ?? null;
    const isCreate = Boolean(draft) || Boolean(restoredDraft?.creating);
    const parked: StoredPrivateDraft = {
      workspaceId: vault.workspaceId,
      creating: isCreate,
      baseRevisionId: baseNode?.revisionId ?? null,
      baseVersion: baseNode?.version ?? null,
      savedAt: new Date().toISOString(),
      draft: activeDraft,
    };
    setParkedDraft(parked);
    storePrivateDraft(parked, vault.workspaceId);
    // Deliberately clear the active form state so user can author a Source or Glossary term without losing the parked node.
    setDraft(null);
    setRestoredDraft(null);
    setEditorEpoch(e => e + 1);
    onDirtyChange(false);
    setCatalogSearch('');
    setPage(destination);
  };

  function restoreDraft(rec: StoredPrivateDraft | null) {
    if (!vault || !rec || !confirmLeaveIfDirty()) return;
    discardActiveForms();
    if (rec.creating) {
      setDraft(rec.draft);
      setSelection(null);
    } else {
      const latestBase = latestNodes(vault, true).find(n => n.id === rec.draft.id);
      setSelection({ id: rec.draft.id, version: null });
      setRestoredDraft({
        creating: false,
        baseNodeId: latestBase?.id ?? rec.draft.id,
        draft: latestBase ? { ...rec.draft, version: latestBase.version + 1 } : rec.draft,
      });
    }
    setParkedDraft(null);
    setRecoverablePrivateDraft(null);
    setPage('explore');
  }

  const latestSelected = draft
    ? draft
    : restoredDraft
      ? allNodes.find(n => n.id === restoredDraft.baseNodeId) ?? restoredDraft.draft
      : allNodes.find(n => n.id === selectedId) ?? null;

  // The reader, link and Evidence form share one selection. An archived head needs a pin
  // because the unversioned address of a moved record follows its alias.
  const selectedVersion = selection?.version ?? (latestSelected?.archived ? latestSelected.version : null);
  const activeDisplayedRevisionId = vault && selection && !draft && !restoredDraft
    ? resolveNodeRevision(vault, selection.id, selectedVersion)?.revisionId
    : undefined;
  const visibleRoute = page !== 'explore' || draft || restoredDraft
    ? null
    : pendingLink && 'route' in pendingLink
      ? pendingLink.route
      : selection && { id: selection.id, version: selectedVersion };

  useNodeRouting(vault, visibleRoute, (destination, movedFrom) => {
    if (!confirmLeaveIfDirty()) return false;
    discardActiveForms();
    setPage('explore');
    setReturnToCuration(false);
    setSelection(destination.kind === 'open' ? destination.route : null);
    if (destination.kind !== 'home' && destination.kind !== 'open') setPendingLink(destination);
    if (movedFrom && 'route' in destination) {
      setNotice(`${movedFrom} has moved to ${destination.route.id}. Links to the old ID open the record at its new ID.`);
    }
    return true;
  });

  function openReferenceNode(id: string) {
    if (vaultRef.current?.nodes.some(node => node.id === id)) selectNode(id);
    else void loadReferenceKnowledgeBase({ id, version: null });
  }

  if (!vault) return <StartupScreen error={error} recoveryInfo={recoveryInfo} downloadRecovery={downloadRecovery} downloadRawWorkspace={downloadRawWorkspace} />;

  return (
    <SourceChecksContext.Provider value={sourceChecks}>
      <WorkspaceShell
        vault={vault}
        page={page}
        navigate={navigate}
        newNode={newNode}
        openBackup={() => { cancelPackRequest(); setBackup(true); }}
        confirmLeaveIfDirty={confirmLeaveIfDirty}
        nodeCount={nodes.length}
        termCount={termCount}
        pendingReviewCount={pendingReviewCount}
        busy={busy}
        dirty={dirty}
      >
        {pendingLink && (
          <NodeLinkBanner
            link={pendingLink}
            busy={busy || loadingPack}
            onLoad={route => void loadReferenceKnowledgeBase(route)}
            onLatest={id => selectNode(id)}
            onDismiss={() => { cancelPackRequest(); setPendingLink(null); }}
          />
        )}

        {stale && (
          <div role="alert" className="banner warning">
            Another tab saved a newer version. Copy any unsaved text before loading it.
            <button className="button secondary compact" disabled={busy} onClick={() => void reload()}>Load latest workspace</button>
          </div>
        )}

        <DraftPrompts
          vault={vault}
          parkedDraft={parkedDraft}
          recoverablePrivateDraft={draft || restoredDraft ? null : recoverablePrivateDraft}
          resumeParkedDraft={() => restoreDraft(parkedDraft)}
          restorePrivateDraft={() => restoreDraft(recoverablePrivateDraft)}
          onDiscard={() => {
            if (parkedDraft) setParkedDraft(null);
            else setRecoverablePrivateDraft(null);
            storePrivateDraft(null, vault.workspaceId);
          }}
        />
        {draftNotKept && (
          <div role="alert" className="banner warning">
            This browser could not keep a copy of your node draft, so your latest edits exist only in this tab. Save the node before you close or reload it.
          </div>
        )}
        {returnToCuration && page !== 'reviews' && (
          <div role="status" className="banner success">
            <span>Viewing a record from the review dashboard.</span>
            <button type="button" className="button secondary compact" onClick={() => navigate('reviews')}>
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
                onLoad={id => void loadReferenceKnowledgeBase(id ? { id, version: null } : undefined)}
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
                      key={`${latestSelected.revisionId}-${Boolean(draft)}-${restoredDraft ? 'restored' : 'std'}-${editorEpoch}`}
                      vault={vault}
                      node={latestSelected}
                      creating={Boolean(draft) || Boolean(restoredDraft?.creating)}
                      version={selectedVersion}
                      onVersionChange={version => {
                        if (confirmLeaveIfDirty()) setSelection({ id: latestSelected.id, version });
                      }}
                      initialDraft={restoredDraft?.draft ?? null}
                      onDraftChange={activeDraft => {
                        if (!vaultRef.current || parkedDraft || recoverablePrivateDraft) return;
                        if (activeDraft) {
                          storePrivateDraft({
                            workspaceId: vaultRef.current.workspaceId,
                            creating: Boolean(draft) || Boolean(restoredDraft?.creating),
                            baseRevisionId: latestSelected.revisionId,
                            baseVersion: latestSelected.version,
                            savedAt: new Date().toISOString(),
                            draft: activeDraft,
                          }, vaultRef.current.workspaceId);
                        } else {
                          storePrivateDraft(null, vaultRef.current.workspaceId);
                        }
                      }}
                      onParkDraft={parkedDraft || recoverablePrivateDraft ? undefined : handleParkDraft}
                      onOpenSource={id => openCatalogRecord('sources', id)}
                      onRecordEvidence={() => navigate('reviews')}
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
                {page !== 'reviews' && (
                  <div className="page-heading">
                    <div>
                      <span className="eyebrow">THE FOUNDATIONS OF KNOWLEDGE</span>
                      <h1>{page === 'glossary' ? 'A shared vocabulary.' : 'Follow the evidence.'}</h1>
                      <p>{page === 'glossary' ? 'Materials, tools, processes, and concepts with stable references.' : 'Keep source locations, authorship, and reuse information together.'}</p>
                    </div>
                  </div>
                )}
                <CatalogPanel
                  key={`${page}-${catalogSearch}`}
                  vault={vault}
                  tab={page}
                  initialSearch={catalogSearch}
                  onSaveGlossary={saveGlossary}
                  onSaveSource={saveSource}
                  onSaveSourceCheck={saveSourceCheck}
                  onSaveReview={saveReview}
                  onSaveTaxonomyProposal={saveTaxonomyProposal}
                  onOpenNode={(id, ver) => selectNode(id, ver ?? null)}
                  onOpenGlossaryTerm={id => openCatalogRecord('glossary', id)}
                  onOpenSource={id => openCatalogRecord('sources', id)}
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
      </WorkspaceShell>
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
              if (pendingLink?.kind === 'offer') {
                const { id, version } = pendingLink.route;
                if (resolveNodeRevision(next, id, version)) setSelection(pendingLink.route);
                else setPendingLink(pendingLink);
              }
              setPausedImport(null);
              setNotice('Archive imported successfully.');
            }}
          />
        </Suspense>
      )}
    </SourceChecksContext.Provider>
  );
}
