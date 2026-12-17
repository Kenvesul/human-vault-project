import { useMemo, useState } from 'react';
import { latestNodes, validateVault } from '../../domain';
import type { Diagnostic, ReviewRecord } from '../../model';
import { useUnsavedChanges } from '../useUnsavedChanges';
import { safeHttpUrl } from '../workbenchUrls';
import AttestationForm from './AttestationForm';
import CurationQueue from './CurationQueue';
import type { CatalogPanelProps } from './types';

export default function ReviewCatalog({
  vault,
  busy,
  onSaveReview,
  onOpenNode,
  onOpenGlossaryTerm,
  selectedRevisionId,
  initialSearch,
  curationState,
  onCurationStateChange,
  onDirtyChange,
}: Pick<CatalogPanelProps, 'vault' | 'busy' | 'onSaveReview' | 'onOpenNode' | 'onOpenGlossaryTerm' | 'selectedRevisionId' | 'initialSearch' | 'curationState' | 'onCurationStateChange' | 'onDirtyChange'>) {
  const [draft, setDraft] = useState<ReviewRecord | null>(null);
  const [message, setMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [saving, setSaving] = useState(false);
  const [reviewQuery, setReviewQuery] = useState(initialSearch ?? '');

  useUnsavedChanges(!!draft, onDirtyChange);
  const disabled = saving || busy;
  const nodes = useMemo(() => latestNodes(vault, true), [vault]);

  const patch = (value: Partial<ReviewRecord>) => { if (draft) setDraft(prev => (prev ? { ...prev, ...value } : prev)); };

  function start() {
    // HV-02: Never silently substitute nodes[0] when no explicit valid revision is selected.
    const validTarget = selectedRevisionId && vault.nodes.some(node => node.revisionId === selectedRevisionId)
      ? selectedRevisionId
      : '';
    setDraft({
      id: `review-${crypto.randomUUID()}`,
      revisionId: validTarget,
      kind: 'expert',
      reviewer: '',
      qualification: '',
      createdAt: new Date().toISOString(),
      observedAt: new Date().toISOString().slice(0, 10),
      outcome: 'changes-requested',
      notes: '',
      evidenceUrl: '',
      independent: false,
      conditions: '',
      measurements: '',
      uncertainty: '',
      deviations: '',
      orcid: '',
    });
    setMessage('');
    setDiagnostics([]);
  }

  async function save() {
    if (!draft) return;
    const cleaned = { ...draft };
    if (!cleaned.observedAt?.trim()) delete cleaned.observedAt;
    if (!cleaned.uncertainty?.trim()) delete cleaned.uncertainty;
    if (!cleaned.orcid?.trim()) delete cleaned.orcid;
    const errors = validateVault({ ...vault, reviews: [...vault.reviews, cleaned] }).filter(item => item.severity === 'error');
    setDiagnostics(errors);
    setMessage('');
    if (errors.length) return;
    setSaving(true);
    try {
      await onSaveReview(cleaned);
      onDirtyChange?.(false);
      setDraft(null);
      setMessage('Local attestation saved for the selected immutable revision.');
    } catch (error) {
      onDirtyChange?.(true);
      setMessage(error instanceof Error ? error.message : 'The attestation could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const filteredReviews = useMemo(() => {
    const q = reviewQuery.toLowerCase().trim();
    const list = [...vault.reviews].reverse();
    if (!q) return list;
    return list.filter(r => {
      const target = vault.nodes.find(n => n.revisionId === r.revisionId);
      return `${r.id} ${r.reviewer} ${r.notes} ${target?.id ?? ''} ${target?.title ?? ''}`.toLowerCase().includes(q);
    });
  }, [vault.reviews, vault.nodes, reviewQuery]);

  return (
    <section className="panel stack">
      <header className="panel-header">
        <div>
          <p className="eyebrow">REVISION-SPECIFIC EVIDENCE</p>
          <h2>Reviews &amp; replication</h2>
          <p className="muted">Record results, qualifications, limitations, unsuccessful attempts, and curate pending AI, glossary, and taxonomy items.</p>
        </div>
        <button type="button" className="button primary" disabled={disabled || !!draft || !nodes.length} onClick={start}>
          Record attestation
        </button>
      </header>
      <p className="notice">
        <strong>Local, unauthenticated attestations.</strong> Names and qualifications are self-reported. This workspace does not authenticate identities or authorize expert reviewers. Higher evidence tiers require complete, independent records tied to the exact revision; any unresolved negative outcome prevents promotion.
      </p>
      {message && <p className="notice" role="status">{message}</p>}
      {draft ? (
        <AttestationForm
          vault={vault}
          nodes={nodes}
          draft={draft}
          onPatch={patch}
          onSubmit={() => void save()}
          onCancel={() => { onDirtyChange?.(false); setDraft(null); setDiagnostics([]); }}
          diagnostics={diagnostics}
          disabled={disabled}
        />
      ) : (
        <>
          <CurationQueue
            vault={vault}
            onOpenNode={onOpenNode}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
            curationState={curationState}
            onCurationStateChange={onCurationStateChange}
          />

          {vault.reviews.length > 0 && (
            <label className="field">
              Filter attestations
              <input type="search" value={reviewQuery} onChange={e => setReviewQuery(e.target.value)} placeholder="Reviewer, node ID, title, or review ID" />
            </label>
          )}
          {!vault.reviews.length && (
            <div className="empty-state">
              <h3>No attestations recorded</h3>
              <p>{nodes.length ? 'Record an actual expert assessment or physical attempt against a specific revision.' : 'Save a node revision before recording a review or replication.'}</p>
            </div>
          )}
          {filteredReviews.map(review => {
            const target = vault.nodes.find(node => node.revisionId === review.revisionId);
            const href = safeHttpUrl(review.evidenceUrl);
            return (
              <article className="card stack" key={review.id}>
                <div className="row between">
                  <div className="row">
                    <h3>{target?.title ?? 'Unknown revision'}</h3>
                    <span className="badge">LOCAL</span>
                    <span className="badge">{review.kind}</span>
                    <span className="badge">{review.outcome}</span>
                  </div>
                  {target && onOpenNode && (
                    <button type="button" className="button secondary compact" onClick={() => onOpenNode(target.id, target.version)}>
                      Open {target.id} v{target.version}
                    </button>
                  )}
                </div>
                <p className="muted">{target?.id} · version {target?.version} · Recorded {review.createdAt.slice(0, 10)}{review.observedAt ? ` · Observed ${review.observedAt.slice(0, 10)}` : ''} · <code>{review.id}</code></p>
                <p><strong>{review.reviewer}</strong> · {review.qualification}{review.orcid ? ` · ORCID (unverified): ${review.orcid}` : ''}</p>
                <p>Independent: {review.independent ? 'Declared yes' : 'No'}</p>
                <p className="preserve-lines">{review.notes}</p>
                {review.kind === 'replication' && (
                  <>
                    <p><strong>Conditions:</strong> {review.conditions}</p>
                    <p><strong>Measurements:</strong> {review.measurements}</p>
                    {review.uncertainty && <p><strong>Uncertainty:</strong> {review.uncertainty}</p>}
                    <p><strong>Deviations:</strong> {review.deviations}</p>
                  </>
                )}
                {href && <a href={href} target="_blank" rel="noopener noreferrer">Open evidence</a>}
              </article>
            );
          })}
        </>
      )}
    </section>
  );
}
