import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { GitCompareArrows, History } from 'lucide-react';
import {
  acceptAiClaimsInNode, findStaleAcceptedClaims, formatCitation, getClaimAcceptanceHistory,
  getTierFromDiagnostics, reconcileNodeAiAcceptance, reviseNode, validateNode,
} from '../domain';
import { lineageClaims } from '../domain/claims';
import type { Diagnostic, EvidenceTier, VaultNode } from '../model';
import { ClaimView } from './ClaimEditor';
import { MediaView } from './WorkbenchMedia';
import AiReviewPanel from './AiReviewPanel';
import { IS_DEMO } from '../demo';
import type { ReviewerProfile } from '../reviewerProfile';
import { acceptanceChangeNote } from '../reviewerProfile';
import { nodeLink } from '../routes';
import { useUnsavedChanges } from './useUnsavedChanges';
import { BuildSequence, Dependencies } from './workbench/BuildSequence';
import CitedSources from './workbench/CitedSources';
import { LocalEvidence, ValidationFindings } from './workbench/LocalEvidence';
import { Procedure, Resources } from './workbench/RecordContent';
import RevisionHistory from './workbench/RevisionHistory';
import type { NodeWorkbenchProps } from './workbench/types';

const DraftPreview = lazy(() => import('./workbench/revisions/DraftPreview'));
const RevisionDialog = lazy(() => import('./workbench/revisions/RevisionDialog'));
const NodeEditor = lazy(() => import('./workbench/NodeEditor'));

function tierBadgeClass(tier: EvidenceTier): string {
  if (tier === 'Physically replicated') return 'replicated';
  if (tier === 'Expert reviewed') return 'reviewed';
  if (tier === 'Internally consistent') return 'consistent';
  return 'draft';
}

export default function NodeWorkbench({
  vault,
  node,
  creating,
  version,
  onVersionChange,
  initialDraft,
  onDraftChange,
  onParkDraft,
  onRecordEvidence,
  onOpenSource,
  onSave,
  onSelect,
  onClose,
  busy,
  onDirtyChange,
}: NodeWorkbenchProps) {
  const [editing, setEditing] = useState(creating || Boolean(initialDraft));
  const [inspecting, setInspecting] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [draft, setDraft] = useState<VaultNode | null>(() => initialDraft ?? node);
  const [baselineNode, setBaselineNode] = useState<VaultNode | null>(() => node);
  const [baseline, setBaseline] = useState(() => JSON.stringify(node));
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<'link' | 'version' | 'citation' | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  const workbenchRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = workbenchRef.current;
    if (!panel) return;
    panel.focus({ preventScroll: true });
    const { top } = panel.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight / 2) panel.scrollIntoView({ block: 'start' });
  }, []);

  const dirty = !!draft && editing && (creating || Boolean(initialDraft) || JSON.stringify(draft) !== baseline);
  useUnsavedChanges(dirty || reviewDirty, onDirtyChange);

  useEffect(() => {
    if (!editing) return;
    if (dirty && draft) onDraftChange?.(draft);
    else onDraftChange?.(null);
  }, [editing, dirty, draft, onDraftChange]);

  const history = useMemo(
    () => (node ? vault.nodes.filter(item => item.id === node.id).sort((a, b) => b.version - a.version) : []),
    [vault.nodes, node],
  );
  const shown = version === null ? node : history.find(item => item.version === version);

  const staleSet = useMemo(() => findStaleAcceptedClaims(vault), [vault]);

  const diagnostics: Diagnostic[] = useMemo(() => {
    if (!node || !draft || !shown) return [];
    if (editing) {
      const proposedVault = { ...vault, nodes: [...vault.nodes.filter(item => item.revisionId !== draft.revisionId), draft] };
      return validateNode(draft, proposedVault);
    }
    return validateNode(shown, vault);
  }, [editing, draft, shown, node, vault]);

  const shownTier = useMemo(() => {
    if (editing || !shown) return 'Draft' as EvidenceTier;
    return getTierFromDiagnostics(shown, vault, diagnostics, staleSet);
  }, [editing, shown, vault, diagnostics, staleSet]);
  const { citedIds, pendingAiClaims } = useMemo(() => {
    const claims = shown && !editing ? lineageClaims(shown) : [];
    const citedIds = new Set(claims.flatMap(({ claim }) => claim.sourceIds));
    if (editing || !shown || shown.revisionId !== node?.revisionId) return { citedIds, pendingAiClaims: [] };
    const history = getClaimAcceptanceHistory(vault, 'node', shown.id, staleSet);
    const pendingAiClaims = claims.flatMap(({ key, path, claim }) => {
      const stale = staleSet.has(`${shown.revisionId}:${path}`);
      if (claim.origin !== 'ai-inferred' || !claim.text?.trim() || (claim.acceptedBy.trim() && !stale)) return [];
      return [{ path, claim, stale, prior: history.get(key)?.at(-1) }];
    });
    return { citedIds, pendingAiClaims };
  }, [editing, node, shown, staleSet, vault]);

  if (!node || !draft || !shown) {
    return (
      <section className="panel empty-state">
        <h2>Read or contribute knowledge</h2>
        <p>Select a node to inspect its procedure, evidence, and revision history, or create a human-authored draft.</p>
      </section>
    );
  }

  const disabled = busy || saving;
  const isReadingLatest = shown.revisionId === node.revisionId;

  async function save(nextRaw: VaultNode): Promise<boolean> {
    const next = editing ? reconcileNodeAiAcceptance(creating ? undefined : (baselineNode ?? node!), nextRaw) : nextRaw;
    setSaving(true);
    setMessage('');
    try {
      await onSave(next);
      onDirtyChange?.(false);
      onDraftChange?.(null);
      setEditing(false);
      return true;
    } catch (error) {
      onDirtyChange?.(dirty || reviewDirty);
      setMessage(error instanceof Error ? error.message : 'The revision could not be saved.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function startEditing() {
    if (reviewDirty && !window.confirm('Discard the unsaved review and edit the record?')) return;
    const next = reviseNode(node!, '');
    setBaselineNode(node!);
    setDraft(next);
    setBaseline(JSON.stringify(next));
    setEditing(true);
    setMessage('');
  }

  async function acceptAiClaims(profile: ReviewerProfile, decisions: { path: string; label: string; note: string }[]): Promise<boolean> {
    if (IS_DEMO) return false;
    try {
      const next = acceptAiClaimsInNode(node!, profile.name, decisions.map(d => d.path), acceptanceChangeNote(profile, decisions), staleSet);
      return await save(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not record human acceptance.');
      return false;
    }
  }

  async function copy(kind: 'link' | 'version' | 'citation') {
    const text = kind === 'citation'
      ? formatCitation(shown!)
      : nodeLink(shown!.id, kind === 'version' ? shown!.version : version);
    setMessage('');
    try {
      await navigator.clipboard.writeText(text);
      window.clearTimeout(copyTimer.current);
      setCopied(kind);
      copyTimer.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setMessage(`Copy this ${kind === 'citation' ? 'citation' : 'link'} manually. ${text}`);
    }
  }

  function readVersion(next: VaultNode) {
    setMessage('');
    setCopied(null);
    onVersionChange(next.revisionId === node!.revisionId ? null : next.version);
  }

  return (
    <section ref={workbenchRef} tabIndex={-1} className="panel workbench" aria-label={editing ? 'Node editor' : 'Node reader'}>
      <header className="panel-header">
        <div>
          <p className="eyebrow">{creating ? 'NEW HUMAN-AUTHORED DRAFT' : editing ? 'NEW REVISION' : 'KNOWLEDGE RECORD'}</p>
          <h2>{editing ? draft.title || 'Untitled draft' : shown.title}</h2>
          <p className="muted">
            {editing ? draft.id : shown.id} · v{editing ? draft.version : shown.version}
            {!editing && !isReadingLatest ? ` (viewing historical revision; latest is v${node.version})` : ''}
            {shown.archived && !editing ? ' · Archived' : ''}
          </p>
        </div>
        <div className="row">
          {editing && !creating && (
            <button type="button" className="button secondary compact" aria-haspopup="dialog" disabled={disabled} onClick={() => setInspecting(true)}>
              <GitCompareArrows size={15} aria-hidden="true" /> Preview changes
            </button>
          )}
          {!editing && (
            <button type="button" className="button secondary compact" aria-haspopup="dialog" onClick={() => setInspecting(true)}>
              {history.length > 1
                ? <><GitCompareArrows size={15} aria-hidden="true" /> Compare revisions</>
                : <><History size={15} aria-hidden="true" /> Revision details</>}
            </button>
          )}
          {!editing && !creating && (
            <button className="button secondary compact" type="button" onClick={() => void copy('link')}>
              {copied === 'link' ? 'Link copied' : 'Copy link'}
            </button>
          )}
          {!editing && (
            <button className="button secondary compact" type="button" onClick={() => void copy('citation')}>
              {copied === 'citation' ? 'Citation copied' : 'Copy citation'}
            </button>
          )}
          <button className="button secondary" type="button" onClick={onClose} disabled={disabled} aria-label="Close node workbench">
            Close
          </button>
        </div>
      </header>
      {inspecting && editing && !creating && (
        <Suspense fallback={<p role="status" className="notice">Preparing draft preview…</p>}>
          <DraftPreview
            vault={vault}
            saved={baselineNode ?? node}
            draft={draft}
            errors={diagnostics.filter(item => item.severity === 'error').length}
            onDismiss={() => setInspecting(false)}
          />
        </Suspense>
      )}
      {inspecting && !editing && (
        <Suspense fallback={<p role="status" className="notice">Opening revision details…</p>}>
          <RevisionDialog
            key={shown.revisionId}
            vault={vault}
            shown={shown}
            history={history}
            stale={staleSet}
            onDismiss={() => setInspecting(false)}
            onRead={target => {
              setInspecting(false);
              if (target.revisionId !== shown.revisionId) onSelect(target.id, target.version);
            }}
          />
        </Suspense>
      )}
      {message && <p className="notice" role="alert">{message}</p>}
      {editing ? (
        <NodeEditor
          vault={vault}
          draft={draft}
          baselineNode={baselineNode ?? node}
          disabled={disabled}
          creating={creating}
          onParkDraft={onParkDraft}
          diagnostics={diagnostics}
          save={save}
          setDraft={setDraft}
          setMessage={setMessage}
          onCancel={() => {
            onDirtyChange?.(false);
            onDraftChange?.(null);
            if (creating) onClose();
            else { setEditing(false); setDraft(node); setMessage(''); }
          }}
        />
      ) : (
        <div className="stack">
          <div className="row between">
            <div className="row">
              <span className={`badge ${tierBadgeClass(shownTier)}`}>{shownTier}</span>
              <span className="badge">LOCAL</span>
              <span className="muted">{shown.epoch} · By {shown.author || 'Unknown author'}</span>
            </div>
            {onRecordEvidence && (
              <button type="button" className="button secondary compact" onClick={onRecordEvidence}>
                Record attestation for v{shown.version}
              </button>
            )}
          </div>
          {!isReadingLatest && (
            <div className="notice warning row between">
              <span>Viewing historical immutable revision <strong>v{shown.version}</strong>. Latest stored revision is <strong>v{node.version}</strong>.</span>
              <button type="button" className="button secondary compact" onClick={() => readVersion(node)}>
                View latest v{node.version}
              </button>
            </div>
          )}
          <p className="notice">Review and replication records are local, unauthenticated attestations. They do not certify safety or universal validity.</p>
          <div className="row">{shown.tags.map(tag => <span className="chip" key={tag}>{tag}</span>)}</div>
          <ClaimView label="Summary" headingLevel={3} claim={shown.summary} sources={vault.sources} staleAcceptance={staleSet.has(`${shown.revisionId}:summary`)} />
          <div className="row">
            <button className="button primary" type="button" disabled={disabled} onClick={startEditing}>Edit latest revision</button>
            <button
              className="button secondary"
              type="button"
              disabled={disabled}
              onClick={() => {
                if (reviewDirty && !window.confirm('Discard the unsaved review and change the archive status?')) return;
                const next = reviseNode(node, node.archived ? 'Restored archived node' : 'Archived node');
                void save({ ...next, archived: !node.archived });
              }}
            >
              {node.archived ? 'Restore node' : 'Archive node'}
            </button>
          </div>
          <RevisionHistory
            shown={shown}
            history={history}
            isReadingLatest={isReadingLatest}
            readVersion={readVersion}
            copied={copied === 'version'}
            onCopy={() => void copy('version')}
          />
          <Resources vault={vault} shown={shown} staleSet={staleSet} />
          <BuildSequence vault={vault} shown={shown} onSelect={onSelect} />
          <Procedure vault={vault} shown={shown} staleSet={staleSet} />
          <Dependencies vault={vault} shown={shown} onSelect={onSelect} />
          <MediaView media={shown.media} label="Node media" />
          <CitedSources vault={vault} citedIds={citedIds} onOpenSource={onOpenSource} />
          <LocalEvidence vault={vault} shown={shown} />
          <ValidationFindings key={shown.revisionId} diagnostics={diagnostics} />
          {pendingAiClaims.length > 0 && (
            <AiReviewPanel
              key={shown.revisionId}
              pending={pendingAiClaims}
              sources={vault.sources}
              disabled={disabled || !isReadingLatest}
              readOnly={IS_DEMO}
              onDirtyChange={setReviewDirty}
              onAccept={acceptAiClaims}
            />
          )}
        </div>
      )}
    </section>
  );
}
