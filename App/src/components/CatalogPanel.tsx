import { memo, useMemo, useState } from 'react';
import {
  acceptAiClaimsInGlossary,
  detectNearDuplicates,
  emptyClaim,
  findStaleAcceptedClaims,
  getAuditSummary,
  getPendingReviewItems,
  latestGlossary,
  latestNodes,
  latestTaxonomyProposals,
  reconcileGlossaryAiAcceptance,
  validateVault,
} from '../domain';
import { MAJORS } from '../model';
import type { Diagnostic, GlossaryEntry, ReviewRecord, SourceRecord, TaxonomyProposal, Vault, VaultNode } from '../model';
import { exportBibTeX } from '../transfer';
import ClaimEditor, { ClaimView } from './ClaimEditor';
import { safeHttpUrl } from './workbenchUrls';
import SourceVerification from './SourceVerification';
import ReviewerProfileForm from './ReviewerProfileForm';
import { IS_DEMO } from '../demo';
import { useReviewerProfile } from './useReviewerProfile';
import { MIN_CHECK_NOTE, acceptanceChangeNote } from '../reviewerProfile';
import { accessedLabel } from '../sourceStatus';
import { useUnsavedChanges } from './useUnsavedChanges';

export interface CurationQueueViewState {
  scope: 'all' | 'node-ai' | 'glossary-ai' | 'terms' | 'taxonomy' | 'duplicates' | 'warnings';
  query: string;
  page: number;
}

interface CatalogPanelProps {
  vault: Vault;
  tab: 'glossary' | 'sources' | 'reviews';
  onSaveGlossary: (entry: GlossaryEntry) => Promise<void>;
  onSaveSource: (source: SourceRecord) => Promise<void>;
  onSaveReview: (review: ReviewRecord) => Promise<void>;
  onSaveTaxonomyProposal?: (proposal: TaxonomyProposal) => Promise<void>;
  onOpenNode?: (nodeId: string, version?: number | null) => void;
  onOpenGlossaryTerm?: (termId: string) => void;
  onOpenSource?: (sourceId: string) => void;
  busy: boolean;
  selectedRevisionId?: string;
  initialSearch?: string;
  curationState?: CurationQueueViewState;
  onCurationStateChange?: (state: CurationQueueViewState) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

function ErrorList({ diagnostics }: { diagnostics: Diagnostic[] }) {
  if (!diagnostics.length) return null;
  return (
    <div className="notice diagnostics" role="alert">
      <p>Resolve these issues before saving:</p>
      <ul>{diagnostics.map((item, index) => <li key={index}>{item.path}: {item.message}</li>)}</ul>
    </div>
  );
}

function glossaryDraft(vault: Vault, entry?: GlossaryEntry): GlossaryEntry {
  if (entry) {
    return {
      ...structuredClone(entry),
      revisionId: crypto.randomUUID(),
      version: entry.version + 1,
      createdAt: new Date().toISOString(),
      changeNote: '',
      state: 'proposed',
      reviewedBy: '',
    };
  }
  const serial = Math.max(0, ...vault.glossary.map(item => Number(item.id.slice(2)))) + 1;
  return {
    id: `G-${String(serial).padStart(5, '0')}`,
    revisionId: crypto.randomUUID(),
    version: 1,
    name: '',
    category: 'Material',
    definition: emptyClaim(),
    aliases: [],
    regionalVariants: [],
    substitutions: [],
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: new Date().toISOString(),
    changeNote: 'Initial glossary proposal',
  };
}

function taxonomyDraft(proposal?: TaxonomyProposal): TaxonomyProposal {
  if (proposal) {
    return {
      ...structuredClone(proposal),
      revisionId: crypto.randomUUID(),
      version: proposal.version + 1,
      createdAt: new Date().toISOString(),
      reviewNote: '',
    };
  }
  return {
    id: `tax-${crypto.randomUUID()}`,
    revisionId: crypto.randomUUID(),
    version: 1,
    kind: 'tag',
    value: '',
    rationale: '',
    proposer: '',
    state: 'proposed',
    reviewedBy: '',
    reviewNote: '',
    createdAt: new Date().toISOString(),
  };
}

function pendingGlossaryClaims(entry: GlossaryEntry, stale: ReadonlySet<string>) {
  const claims = [
    { path: 'definition', label: 'definition', claim: entry.definition },
    ...entry.substitutions.map((claim, index) => ({
      path: `substitutions[${index}]`, label: `substitution ${index + 1}`, claim,
    })),
  ];
  return claims.filter(({ claim, path }) => claim.origin === 'ai-inferred' && claim.text?.trim()
    && (!claim.acceptedBy.trim() || stale.has(`${entry.revisionId}:${path}`)));
}

function GlossaryCatalog({
  vault,
  busy,
  onSaveGlossary,
  onSaveTaxonomyProposal,
  initialSearch,
  onDirtyChange,
}: Pick<CatalogPanelProps, 'vault' | 'busy' | 'onSaveGlossary' | 'onSaveTaxonomyProposal' | 'initialSearch' | 'onDirtyChange'>) {
  const [draft, setDraft] = useState<GlossaryEntry | null>(null);
  const [baselineEntry, setBaselineEntry] = useState<GlossaryEntry | null>(null);
  const [taxDraft, setTaxDraft] = useState<TaxonomyProposal | null>(null);
  const [query, setQuery] = useState(initialSearch ?? '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [message, setMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [saving, setSaving] = useState(false);
  const [checkNotes, setCheckNotes] = useState<Record<string, string>>({});
  const profile = useReviewerProfile(IS_DEMO);
  const reviewer = profile.active;
  const reviewDirty = profile.dirty || Object.values(checkNotes).some(note => note.length > 0);
  useUnsavedChanges(!!draft || !!taxDraft || reviewDirty, onDirtyChange);

  const staleSet = useMemo(() => findStaleAcceptedClaims(vault), [vault]);
  const pendingByRevision = useMemo(() => {
    const result = new Map<string, ReturnType<typeof pendingGlossaryClaims>>();
    for (const entry of latestGlossary(vault, true)) {
      const pending = pendingGlossaryClaims(entry, staleSet);
      if (pending.length) result.set(entry.revisionId, pending);
    }
    return result;
  }, [vault, staleSet]);
  const taxProposals = useMemo(() => latestTaxonomyProposals(vault), [vault]);
  const matchesTaxonomySearch = Boolean(
    initialSearch && taxProposals.some(p => p.id.toLowerCase().includes(initialSearch.toLowerCase()) || p.value.toLowerCase().includes(initialSearch.toLowerCase())),
  );

  const entries = latestGlossary(vault, true).filter(entry => {
    if (categoryFilter && entry.category !== categoryFilter) return false;
    if (stateFilter && entry.state !== stateFilter) return false;
    return `${entry.id} ${entry.name} ${entry.aliases.join(' ')} ${entry.regionalVariants.join(' ')}`.toLowerCase().includes(query.toLowerCase());
  });

  const patch = (value: Partial<GlossaryEntry>) => { if (draft) setDraft({ ...draft, ...value }); };
  const patchTax = (value: Partial<TaxonomyProposal>) => { if (taxDraft) setTaxDraft({ ...taxDraft, ...value }); };

  async function save() {
    if (!draft) return;
    const cleaned = {
      ...draft,
      aliases: [...new Set(draft.aliases.map(value => value.trim()).filter(Boolean))],
      regionalVariants: [...new Set(draft.regionalVariants.map(value => value.trim()).filter(Boolean))],
    };
    const next = reconcileGlossaryAiAcceptance(baselineEntry ?? undefined, cleaned);
    const errors = validateVault({ ...vault, glossary: [...vault.glossary, next] }).filter(item => item.severity === 'error');
    if (next.state !== 'proposed' && !next.reviewedBy.trim()) {
      errors.push({ severity: 'error', path: 'reviewedBy', message: 'Record the named human maintainer who accepted or rejected this term.' });
    }
    setDiagnostics(errors);
    setMessage('');
    if (errors.length) return;
    setSaving(true);
    try {
      await onSaveGlossary(next);
      onDirtyChange?.(reviewDirty);
      setDraft(null);
      setBaselineEntry(null);
      setMessage(`${next.name} saved as version ${next.version}.`);
    } catch (error) {
      onDirtyChange?.(true);
      setMessage(error instanceof Error ? error.message : 'The glossary revision could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function saveTaxonomy() {
    if (!taxDraft || !onSaveTaxonomyProposal) return;
    const cleaned: TaxonomyProposal = taxDraft.kind === 'sub-block'
      ? { ...taxDraft, branch: taxDraft.branch ?? 'P' }
      : (() => {
          const copy = { ...taxDraft };
          delete copy.branch;
          return copy;
        })();
    const errors = validateVault({ ...vault, taxonomyProposals: [...(vault.taxonomyProposals ?? []), cleaned] }).filter(item => item.severity === 'error');
    if (cleaned.state !== 'proposed' && !cleaned.reviewedBy.trim()) {
      errors.push({ severity: 'error', path: 'reviewedBy', message: 'Record the named human maintainer who decided this taxonomy proposal.' });
    }
    setDiagnostics(errors);
    setMessage('');
    if (errors.length) return;
    setSaving(true);
    try {
      await onSaveTaxonomyProposal(cleaned);
      onDirtyChange?.(reviewDirty);
      setTaxDraft(null);
      setMessage(`Taxonomy proposal "${cleaned.value}" saved as version ${cleaned.version}.`);
    } catch (error) {
      onDirtyChange?.(true);
      setMessage(error instanceof Error ? error.message : 'The taxonomy proposal could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function acceptGlossaryClaim(entry: GlossaryEntry, path: string, label: string) {
    const key = `${entry.id}:${path}`;
    const note = (checkNotes[key] ?? '').trim();
    if (IS_DEMO || !reviewer || note.length < MIN_CHECK_NOTE) {
      setMessage('Set up your reviewer profile and say what you checked before accepting a glossary claim.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const next = acceptAiClaimsInGlossary(entry, reviewer.name, [path], acceptanceChangeNote(reviewer, [{ label, note }]), staleSet);
      await onSaveGlossary(next);
      setCheckNotes(prev => {
        const rest = { ...prev };
        delete rest[key];
        return rest;
      });
      setMessage(`Accepted the ${label} of ${entry.name} as v${next.version}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not accept glossary AI claims.');
    } finally {
      setSaving(false);
    }
  }

  const disabled = saving || busy;
  return (
    <section className="panel stack">
      <header className="panel-header">
        <div>
          <p className="eyebrow">SHARED VOCABULARY</p>
          <h2>Glossary</h2>
          <p className="muted">Definitions, regional names, documented substitutions, and taxonomy proposals.</p>
        </div>
        <div className="row">
          {onSaveTaxonomyProposal && (
            <button className="button secondary" type="button" disabled={disabled || !!draft || !!taxDraft} onClick={() => { setTaxDraft(taxonomyDraft()); setMessage(''); setDiagnostics([]); }}>
              Propose taxonomy
            </button>
          )}
          <button className="button primary" type="button" disabled={disabled || !!draft || !!taxDraft} onClick={() => { setDraft(glossaryDraft(vault)); setBaselineEntry(null); setMessage(''); setDiagnostics([]); }}>
            Propose term
          </button>
        </div>
      </header>
      {message && <p className="notice" role="status">{message}</p>}
      {taxDraft ? (
        <form className="stack" onSubmit={event => { event.preventDefault(); void saveTaxonomy(); }}>
          <fieldset className="stack" disabled={disabled}>
            <legend>{taxDraft.version === 1 ? 'New taxonomy proposal' : 'Review taxonomy proposal'} · v{taxDraft.version}</legend>
            <div className="field-grid">
              <label className="field">
                Taxonomy kind
                <select value={taxDraft.kind} onChange={event => patchTax({ kind: event.target.value as TaxonomyProposal['kind'], branch: event.target.value === 'sub-block' ? 'P' : undefined })}>
                  <option value="tag">Tag</option>
                  <option value="epoch">Epoch</option>
                  <option value="sub-block">Branch sub-block</option>
                </select>
              </label>
              <label className="field">
                Proposed value
                <input required value={taxDraft.value} onChange={event => patchTax({ value: event.target.value })} placeholder="e.g. Ceramics, Hydro-engineering, or sub-block name" />
              </label>
            </div>
            {taxDraft.kind === 'sub-block' && (
              <label className="field">
                Major branch
                <select value={taxDraft.branch ?? 'P'} onChange={event => patchTax({ branch: event.target.value as keyof typeof MAJORS })}>
                  {Object.entries(MAJORS).map(([key, label]) => <option key={key} value={key}>{key} · {label}</option>)}
                </select>
              </label>
            )}
            <label className="field">
              Proposer
              <input required value={taxDraft.proposer} onChange={event => patchTax({ proposer: event.target.value })} placeholder="Named contributor proposing this term" />
            </label>
            <label className="field">
              Rationale
              <textarea required rows={3} value={taxDraft.rationale} onChange={event => patchTax({ rationale: event.target.value })} placeholder="Why existing controlled vocabulary does not cover this domain need" />
            </label>
            <div className="field-grid">
              <label className="field">
                Decision state
                <select value={taxDraft.state} onChange={event => patchTax({ state: event.target.value as TaxonomyProposal['state'] })}>
                  <option value="proposed">Proposed (pending maintainer review)</option>
                  <option value="accepted">Accepted locally</option>
                  <option value="rejected">Rejected locally</option>
                </select>
              </label>
              <label className="field">
                Maintainer
                <input required={taxDraft.state !== 'proposed'} value={taxDraft.reviewedBy} onChange={event => patchTax({ reviewedBy: event.target.value })} placeholder="Required for acceptance or rejection" />
              </label>
            </div>
            <label className="field">
              Decision note
              <input value={taxDraft.reviewNote} onChange={event => patchTax({ reviewNote: event.target.value })} placeholder="Maintainer rationale for accepting or rejecting" />
            </label>
          </fieldset>
          <ErrorList diagnostics={diagnostics} />
          <div className="row">
            <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save taxonomy proposal'}</button>
            <button type="button" className="button secondary" disabled={disabled} onClick={() => { onDirtyChange?.(reviewDirty); setTaxDraft(null); setDiagnostics([]); }}>Cancel</button>
          </div>
        </form>
      ) : draft ? (
        <form className="stack" onSubmit={event => { event.preventDefault(); void save(); }}>
          <fieldset className="stack" disabled={disabled}>
            <legend>{draft.version === 1 ? 'New proposal' : 'New glossary revision'} · {draft.id} · v{draft.version}</legend>
            <div className="field-grid">
              <label className="field">Term name<input required value={draft.name} onChange={event => patch({ name: event.target.value })} /></label>
              <label className="field">Category<select value={draft.category} onChange={event => patch({ category: event.target.value as GlossaryEntry['category'] })}><option>Material</option><option>Tool</option><option>Process</option><option>Concept</option></select></label>
            </div>
            <ClaimEditor label="Definition" claim={draft.definition} baselineClaim={baselineEntry?.definition} onChange={definition => patch({ definition })} sources={vault.sources} />
            <label className="field">Aliases (one per line)<textarea rows={3} value={draft.aliases.join('\n')} onChange={event => patch({ aliases: event.target.value.split('\n') })} /></label>
            <label className="field">Regional variants (one per line)<textarea rows={3} value={draft.regionalVariants.join('\n')} onChange={event => patch({ regionalVariants: event.target.value.split('\n') })} /></label>
            <details>
              <summary>Documented substitutions · {draft.substitutions.length}</summary>
              <div className="stack">
                {draft.substitutions.map((claim, index) => (
                  <div className="card stack" key={index}>
                    <ClaimEditor
                      label={`Substitution ${index + 1}`}
                      claim={claim}
                      baselineClaim={baselineEntry?.substitutions[index]}
                      onChange={value => patch({ substitutions: draft.substitutions.map((item, position) => position === index ? value : item) })}
                      sources={vault.sources}
                    />
                    <button type="button" className="button secondary" onClick={() => patch({ substitutions: draft.substitutions.filter((_, position) => position !== index) })}>
                      Remove substitution {index + 1}
                    </button>
                  </div>
                ))}
                <button type="button" className="button secondary" onClick={() => patch({ substitutions: [...draft.substitutions, emptyClaim()] })}>
                  Add substitution
                </button>
              </div>
            </details>
            <div className="field-grid">
              <label className="field">
                Proposal state
                <select value={draft.state} onChange={event => patch({ state: event.target.value as GlossaryEntry['state'] })}>
                  <option value="proposed">Proposed</option>
                  <option value="accepted">Accepted locally</option>
                  <option value="rejected">Rejected locally</option>
                </select>
              </label>
              <label className="field">
                Human maintainer
                <input required={draft.state !== 'proposed'} value={draft.reviewedBy} onChange={event => patch({ reviewedBy: event.target.value })} placeholder="Required for acceptance or rejection" />
              </label>
            </div>
            <label className="row"><input type="checkbox" checked={draft.archived} onChange={event => patch({ archived: event.target.checked })} /> Archive this term in its new revision</label>
            <label className="field">Revision note<input value={draft.changeNote} onChange={event => patch({ changeNote: event.target.value })} placeholder="What changed, including reasons for acceptance or rejection" /></label>
            <p className="muted">Maintainer names are local attestations. Existing revisions remain immutable. Referenced active terms cannot be archived or rejected until their active uses are revised.</p>
          </fieldset>
          <ErrorList diagnostics={diagnostics} />
          <div className="row">
            <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save glossary revision'}</button>
            <button type="button" className="button secondary" disabled={disabled} onClick={() => { onDirtyChange?.(reviewDirty); setDraft(null); setBaselineEntry(null); setDiagnostics([]); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="field-grid">
            <label className="field">
              Find a glossary term
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, alias, region, or identifier" />
            </label>
            <div className="field-grid">
              <label className="field">
                Category filter
                <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
                  <option value="">All categories</option>
                  <option value="Material">Material</option>
                  <option value="Tool">Tool</option>
                  <option value="Process">Process</option>
                  <option value="Concept">Concept</option>
                </select>
              </label>
              <label className="field">
                State filter
                <select value={stateFilter} onChange={e => setStateFilter(e.target.value)}>
                  <option value="">All states</option>
                  <option value="proposed">Proposed</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
            </div>
          </div>
          {!IS_DEMO && pendingByRevision.size > 0 && (
            <section className="card stack review-panel" aria-label="Glossary reviewer">
              <h3>Human review</h3>
              <ReviewerProfileForm reviewer={profile} disabled={disabled} />
            </section>
          )}
          {taxProposals.length > 0 && (
            <details open={matchesTaxonomySearch}>
              <summary>Taxonomy proposals queue · {taxProposals.length} ({taxProposals.filter(p => p.state === 'proposed').length} pending)</summary>
              <div className="stack">
                {taxProposals.map(proposal => (
                  <article className="card stack" key={proposal.revisionId}>
                    <div className="row">
                      <h4>{proposal.value}</h4>
                      <span className="badge">{proposal.kind}{proposal.branch ? ` (${proposal.branch})` : ''}</span>
                      <span className="badge">{proposal.state}</span>
                    </div>
                    <p>{proposal.rationale}</p>
                    <p className="muted">Proposed by {proposal.proposer} · v{proposal.version} ({proposal.id}){proposal.reviewedBy ? ` · Reviewed by ${proposal.reviewedBy}` : ''}</p>
                    {proposal.reviewNote && <p className="muted">Note: {proposal.reviewNote}</p>}
                    {onSaveTaxonomyProposal && (
                      <button type="button" className="button secondary compact" disabled={disabled} onClick={() => { setTaxDraft(taxonomyDraft(proposal)); setMessage(''); setDiagnostics([]); }}>
                        Review / revise proposal
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </details>
          )}
          {!!vault.legacyAliases?.length && (
            <details>
              <summary>Persisted legacy ID migration ledger · {vault.legacyAliases.length} mappings</summary>
              <div className="table-scroll">
                <table className="bom-table">
                  <thead><tr><th>Kind</th><th>Legacy ID</th><th>Canonical ID</th><th>Migrated</th></tr></thead>
                  <tbody>
                    {vault.legacyAliases.map((alias, idx) => (
                      <tr key={idx}><td>{alias.kind}</td><td><code>{alias.legacyId}</code></td><td><code>{alias.canonicalId}</code></td><td>{alias.migratedAt.slice(0, 10)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {!entries.length && (
            <div className="empty-state">
              <h3>{query || categoryFilter || stateFilter ? 'No matching terms' : 'A shared vocabulary starts here'}</h3>
              <p>{query || categoryFilter || stateFilter ? 'Try another name, category, or identifier.' : 'Propose the materials and tools your human-authored procedure needs.'}</p>
            </div>
          )}
          {entries.map(entry => {
            const defStale = staleSet.has(`${entry.revisionId}:definition`);
            const pendingPaths = pendingByRevision.get(entry.revisionId) ?? [];

            return (
              <article className="card stack" key={entry.revisionId}>
                <div className="row between">
                  <div className="row">
                    <h3>{entry.name}</h3>
                    <span className="badge">{entry.category}</span>
                    <span className="badge">{entry.state}{entry.archived ? ' · archived' : ''}</span>
                    {pendingPaths.length > 0 && <span className="badge ai-pending">{pendingPaths.length} AI claim{pendingPaths.length === 1 ? '' : 's'} pending</span>}
                  </div>
                </div>
                <p className="muted">{entry.id} · v{entry.version}{entry.reviewedBy ? ` · Maintainer: ${entry.reviewedBy}` : ''}</p>
                <ClaimView label="Definition" claim={entry.definition} sources={vault.sources} staleAcceptance={defStale} />
                {!!entry.aliases.length && <p><strong>Aliases:</strong> {entry.aliases.join(', ')}</p>}
                {!!entry.regionalVariants.length && <p><strong>Regional variants:</strong> {entry.regionalVariants.join(', ')}</p>}
                {entry.substitutions.map((claim, index) => (
                  <ClaimView key={index} label={`Substitution ${index + 1}`} claim={claim} sources={vault.sources} staleAcceptance={staleSet.has(`${entry.revisionId}:substitutions[${index}]`)} />
                ))}
                {pendingPaths.length > 0 && (IS_DEMO ? (
                  <p className="muted small">Accepting claims is turned off in the public demo.</p>
                ) : (
                  <div className="card stack" style={{ padding: '12px' }}>
                    <p className="muted">Accept a definition or substitution only after checking it against its cited source, and say what you checked. This records human review of the claim, separately from the term&apos;s proposal state ({entry.state}).</p>
                    {pendingPaths.map(item => {
                      const key = `${entry.id}:${item.path}`;
                      const note = checkNotes[key] ?? '';
                      return (
                        <div className="row" key={item.path}>
                          <input
                            className="inline-input"
                            aria-label={`What you checked for the ${item.label} of ${entry.id}`}
                            value={note}
                            disabled={disabled}
                            onChange={e => setCheckNotes(prev => ({ ...prev, [key]: e.target.value }))}
                            placeholder={`What you checked for the ${item.label}`}
                          />
                          <button
                            type="button"
                            className="button secondary compact"
                            disabled={disabled || !reviewer || note.trim().length < MIN_CHECK_NOTE}
                            onClick={() => void acceptGlossaryClaim(entry, item.path, item.label)}
                          >
                            Accept {item.label}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
                <button
                  type="button"
                  className="button secondary"
                  disabled={disabled}
                  onClick={() => {
                    const keys = pendingPaths.map(item => `${entry.id}:${item.path}`);
                    if (keys.some(key => checkNotes[key])) {
                      if (!window.confirm('Discard the unsaved review notes for this term and revise it?')) return;
                      setCheckNotes(previous => {
                        const rest = { ...previous };
                        for (const key of keys) delete rest[key];
                        return rest;
                      });
                    }
                    setBaselineEntry(entry);
                    setDraft(glossaryDraft(vault, entry));
                    setMessage('');
                    setDiagnostics([]);
                  }}
                >
                  Revise {entry.name}
                </button>
                <details>
                  <summary>Immutable history</summary>
                  <div className="stack">
                    {vault.glossary.filter(item => item.id === entry.id).sort((a, b) => b.version - a.version).map(item => (
                      <article className="card" key={item.revisionId}>
                        <h4>Version {item.version} · {item.name}</h4>
                        <p className="muted">{item.createdAt} · {item.state}{item.archived ? ' · archived' : ''}</p>
                        <p>{item.changeNote}</p>
                        <ClaimView label="Definition" claim={item.definition} sources={vault.sources} />
                        {!!item.aliases.length && <p>Aliases: {item.aliases.join(', ')}</p>}
                        {!!item.regionalVariants.length && <p>Regional variants: {item.regionalVariants.join(', ')}</p>}
                        {item.substitutions.map((claim, index) => <ClaimView key={index} label={`Substitution ${index + 1}`} claim={claim} sources={vault.sources} />)}
                      </article>
                    ))}
                  </div>
                </details>
              </article>
            );
          })}
        </>
      )}
    </section>
  );
}

function newSource(): SourceRecord {
  return { id: `source-${crypto.randomUUID()}`, title: '', url: '', kind: 'paper', authors: '', locator: '', license: '', rights: 'unknown', accessedAt: new Date().toISOString(), notes: '' };
}

function SourceCatalog({ vault, busy, onSaveSource, initialSearch, onDirtyChange }: Pick<CatalogPanelProps, 'vault' | 'busy' | 'onSaveSource' | 'initialSearch' | 'onDirtyChange'>) {
  const [draft, setDraft] = useState<SourceRecord | null>(null);
  const [query, setQuery] = useState(initialSearch ?? '');
  const [rightsFilter, setRightsFilter] = useState('');
  const [message, setMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [saving, setSaving] = useState(false);

  useUnsavedChanges(!!draft, onDirtyChange);
  const disabled = saving || busy;
  const sources = vault.sources.filter(source => (!rightsFilter || source.rights === rightsFilter) && `${source.id} ${source.title} ${source.authors} ${source.locator} ${source.notes}`.toLowerCase().includes(query.toLowerCase()));
  const patch = (value: Partial<SourceRecord>) => { if (draft) setDraft({ ...draft, ...value }); };

  const citationCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (ids: string[]) => { for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1); };
    for (const n of latestNodes(vault, true)) {
      bump(n.summary.sourceIds); bump(n.outputSpecification.sourceIds);
      n.inputs.forEach(r => bump(r.specification.sourceIds));
      n.outputs.forEach(r => bump(r.specification.sourceIds));
      n.safety.forEach(c => bump(c.sourceIds));
      n.successCriteria.forEach(c => bump(c.sourceIds));
      n.steps.forEach(s => {
        bump(s.instructions.sourceIds);
        Object.values(s.cues).forEach(c => c && bump(c.sourceIds));
        s.failures.forEach(f => { bump(f.description.sourceIds); bump(f.cause.sourceIds); bump(f.resolution.sourceIds); });
      });
    }
    for (const g of latestGlossary(vault, true)) {
      bump(g.definition.sourceIds);
      g.substitutions.forEach(s => bump(s.sourceIds));
    }
    return counts;
  }, [vault]);

  async function save() {
    if (!draft) return;
    const errors = validateVault({ ...vault, sources: [...vault.sources, draft] }).filter(item => item.severity === 'error');
    setDiagnostics(errors);
    setMessage('');
    if (errors.length) return;
    setSaving(true);
    try {
      await onSaveSource(draft);
      onDirtyChange?.(false);
      setDraft(null);
      setMessage('Source saved. Attach it to individual claims using their provenance fields.');
    } catch (error) {
      onDirtyChange?.(true);
      setMessage(error instanceof Error ? error.message : 'The source could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  function downloadBibtex() {
    const bib = exportBibTeX(vault);
    const url = URL.createObjectURL(new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `human-vault-sources-${new Date().toISOString().slice(0, 10)}.bib`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`BibTeX file prepared for ${vault.sources.length} source${vault.sources.length === 1 ? '' : 's'}.`);
  }

  return (
    <section className="panel stack">
      <header className="panel-header">
        <div>
          <p className="eyebrow">BIBLIOGRAPHY</p>
          <h2>Sources</h2>
          <p className="muted">Trace each claim to retrievable evidence and a precise location.</p>
        </div>
        <div className="row">
          {vault.sources.length > 0 && <button type="button" className="button secondary" disabled={disabled || !!draft} onClick={downloadBibtex}>Export BibTeX</button>}
          <button type="button" className="button primary" disabled={disabled || !!draft} onClick={() => { setDraft(newSource()); setMessage(''); setDiagnostics([]); }}>Add source</button>
        </div>
      </header>
      {message && <p className="notice" role="status">{message}</p>}
      {draft ? (
        <form className="stack" onSubmit={event => { event.preventDefault(); void save(); }}>
          <fieldset className="stack" disabled={disabled}>
            <legend>New immutable source record</legend>
            <label className="field">Source title<input required value={draft.title} onChange={event => patch({ title: event.target.value })} /></label>
            <label className="field">Authors or responsible institution<input required value={draft.authors} onChange={event => patch({ authors: event.target.value })} /></label>
            <div className="field-grid">
              <label className="field">Source kind<select value={draft.kind} onChange={event => patch({ kind: event.target.value as SourceRecord['kind'] })}><option value="paper">Research paper</option><option value="book">Book</option><option value="video">Video</option><option value="field-report">Field report</option><option value="expert-testimony">Expert testimony</option><option value="standard">Standard</option><option value="other">Other</option></select></label>
              <label className="field">Accessed date<input type="date" value={draft.accessedAt.slice(0, 10)} onChange={event => patch({ accessedAt: event.target.value ? `${event.target.value}T00:00:00.000Z` : '' })} /></label>
            </div>
            <label className="field">Source URL<input type="url" value={draft.url} onChange={event => patch({ url: event.target.value })} placeholder="https://…" /></label>
            <label className="field">Precise locator<input required value={draft.locator} onChange={event => patch({ locator: event.target.value })} placeholder="DOI, ISBN and page, section, figure, or video timestamp" /></label>
            <div className="field-grid">
              <label className="field">Reuse status<select value={draft.rights} onChange={event => patch({ rights: event.target.value as SourceRecord['rights'] })}><option value="unknown">Unknown</option><option value="reference-only">Reference only</option><option value="reuse-permitted">Reuse permitted</option></select></label>
              <label className="field">License / permission<input value={draft.license} onChange={event => patch({ license: event.target.value })} placeholder="License name or permission reference" /></label>
            </div>
            <div className="field-grid">
              <label className="field">Checked by (optional)<input value={draft.verifiedBy ?? ''} onChange={event => patch({ verifiedBy: event.target.value, verifiedAt: event.target.value.trim() ? draft.verifiedAt || new Date().toISOString().slice(0, 10) : '' })} placeholder="Your name, if you opened the source and confirmed this record" /></label>
              <label className="field">Checked on<input type="date" value={(draft.verifiedAt ?? '').slice(0, 10)} disabled={!draft.verifiedBy?.trim()} onChange={event => patch({ verifiedAt: event.target.value })} /></label>
            </div>
            <label className="field">Source notes<textarea rows={4} value={draft.notes} onChange={event => patch({ notes: event.target.value })} placeholder="Scope, limitations, edition, source quality, or corrections to another source record" /></label>
            <p className="muted">Saving a citation does not validate its claims. Source records are immutable; add a corrected record and revise claim links when needed.</p>
          </fieldset>
          <ErrorList diagnostics={diagnostics} />
          <div className="row">
            <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save source'}</button>
            <button type="button" className="button secondary" disabled={disabled} onClick={() => { onDirtyChange?.(false); setDraft(null); setDiagnostics([]); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="field-grid">
            <label className="field">Find a source<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Title, author, or locator" /></label>
            <label className="field">
              Rights filter
              <select value={rightsFilter} onChange={event => setRightsFilter(event.target.value)}>
                <option value="">All rights tiers ({vault.sources.length})</option>
                <option value="reuse-permitted">Reuse permitted (CC0 / Public Domain)</option>
                <option value="reference-only">Reference only (learn facts, write original)</option>
                <option value="unknown">Unknown rights</option>
              </select>
            </label>
          </div>
          {!sources.length && (
            <div className="empty-state">
              <h3>{query || rightsFilter ? 'No matching sources' : 'Ground each claim in evidence'}</h3>
              <p>Add primary research, technical standards, books, field reports, or documented expert testimony.</p>
            </div>
          )}
          {sources.map(source => {
            const href = safeHttpUrl(source.url);
            const refs = citationCounts.get(source.id) ?? 0;
            const titleOf = (id: string) => vault.sources.find(other => other.id === id)?.title ?? id;
            const internationalCounterparts = vault.sources.filter(other => other.counterpartOf?.includes(source.id));
            return (
              <article className="card stack" key={source.id}>
                <h3>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</h3>
                <div className="row">
                  <span className="badge">{source.kind}</span>
                  <span className={`badge ${source.rights === 'reuse-permitted' ? 'consistent' : 'draft'}`}>{source.rights}</span>
                  <span className="badge">{refs} claim link{refs === 1 ? '' : 's'}</span>
                  <span>{source.authors}</span>
                </div>
                <p><strong>Locator:</strong> {source.locator || 'Not recorded'}</p>
                <p className="muted">License: {source.license || 'Not recorded'} · {accessedLabel(source)}</p>
                <div className="row"><SourceVerification source={source} /></div>
                {!!source.counterpartOf?.length && <p><strong>International counterpart of:</strong> {source.counterpartOf.map(titleOf).join('; ')}</p>}
                {!!internationalCounterparts.length && <p><strong>International standards for the same ground:</strong> {internationalCounterparts.map(other => other.title).join('; ')}</p>}
                {source.notes && <p className="preserve-lines">{source.notes}</p>}
                <small className="muted">{source.id}</small>
              </article>
            );
          })}
        </>
      )}
    </section>
  );
}

interface AttestationFormProps {
  vault: Vault;
  nodes: VaultNode[];
  draft: ReviewRecord;
  onPatch: (patch: Partial<ReviewRecord>) => void;
  onSubmit: () => void;
  onCancel: () => void;
  diagnostics: Diagnostic[];
  disabled: boolean;
}

/** Isolated memoized form component so keystrokes never trigger workspace audit/duplicate recomputations. */
const AttestationForm = memo(function AttestationForm({
  vault,
  nodes,
  draft,
  onPatch,
  onSubmit,
  onCancel,
  diagnostics,
  disabled,
}: AttestationFormProps) {
  const targetRevision = useMemo(
    () => vault.nodes.find(n => n.revisionId === draft.revisionId) ?? null,
    [vault.nodes, draft.revisionId],
  );
  const latestOfTarget = useMemo(
    () => (targetRevision ? latestNodes(vault, true).find(n => n.id === targetRevision.id) ?? null : null),
    [vault, targetRevision],
  );

  return (
    <form className="stack" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <fieldset className="stack" disabled={disabled}>
        <legend>New local attestation</legend>
        {targetRevision ? (
          <div className="card stack" style={{ padding: '12px 14px' }} aria-label="Selected target revision">
            <div className="row between">
              <strong>Target: {targetRevision.id} · Version {targetRevision.version} · {targetRevision.title || 'Untitled'}</strong>
              <span className="badge">
                {latestOfTarget?.revisionId === targetRevision.revisionId ? 'Latest revision' : `Historical (latest is v${latestOfTarget?.version ?? '?'})`}
              </span>
            </div>
            <small className="muted">Revision ID: <code>{targetRevision.revisionId}</code> · Created {targetRevision.createdAt.slice(0, 10)}{targetRevision.archived ? ' · Archived' : ''}</small>
          </div>
        ) : (
          <p className="notice warning" role="status">No node revision is currently selected. Explicitly choose the exact node revision you assessed below.</p>
        )}
        <label className="field">
          Exact node revision
          <select required value={draft.revisionId} onChange={event => onPatch({ revisionId: event.target.value })}>
            <option value="">Choose a revision</option>
            {nodes.map(node => (
              <optgroup key={node.id} label={`${node.title || node.id} · ${node.id}`}>
                {vault.nodes.filter(item => item.id === node.id).sort((a, b) => b.version - a.version).map(item => (
                  <option key={item.revisionId} value={item.revisionId}>
                    Version {item.version} · {item.createdAt.slice(0, 10)} · {item.revisionId.slice(0, 8)}{item.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="field-grid">
          <label className="field">
            Attestation kind
            <select value={draft.kind} onChange={event => onPatch({ kind: event.target.value as ReviewRecord['kind'], outcome: event.target.value === 'expert' ? 'changes-requested' : 'unsuccessful' })}>
              <option value="expert">Expert review</option>
              <option value="replication">Physical replication</option>
            </select>
          </label>
          <label className="field">
            Outcome
            <select value={draft.outcome} onChange={event => onPatch({ outcome: event.target.value as ReviewRecord['outcome'] })}>
              {draft.kind === 'expert' ? (
                <><option value="changes-requested">Changes requested</option><option value="approved">Approved</option></>
              ) : (
                <><option value="unsuccessful">Unsuccessful</option><option value="successful">Successful under recorded conditions</option></>
              )}
            </select>
          </label>
        </div>
        <div className="field-grid">
          <label className="field">Reviewer / experimenter name<input required value={draft.reviewer} onChange={event => onPatch({ reviewer: event.target.value })} /></label>
          <label className="field">Actual observation / review date<input type="date" value={(draft.observedAt ?? '').slice(0, 10)} onChange={event => onPatch({ observedAt: event.target.value })} /></label>
        </div>
        <label className="field">
          Relevant qualifications and experience
          <textarea required rows={3} value={draft.qualification} onChange={event => onPatch({ qualification: event.target.value })} placeholder="Specific expertise, relevant practice, credentials and how they relate to this procedure" />
        </label>
        <label className="field">
          Optional contextual ORCID iD (does not verify identity)
          <input value={draft.orcid ?? ''} onChange={event => onPatch({ orcid: event.target.value })} placeholder="0000-0000-0000-0000" />
        </label>
        <label className="row">
          <input type="checkbox" checked={draft.independent} onChange={event => onPatch({ independent: event.target.checked })} />
          {' '}I declare this review or replication independent of the node&apos;s authorship.
        </label>
        {!draft.independent && <p className="muted">Non-independent reports are retained as evidence but cannot raise an evidence tier.</p>}
        <label className="field">
          Findings and limitations
          <textarea required rows={4} value={draft.notes} onChange={event => onPatch({ notes: event.target.value })} placeholder="Claims assessed, discrepancies, unresolved uncertainty, and reasons for the outcome" />
        </label>
        {draft.kind === 'replication' && (
          <>
            <p className="notice">A complete, independent expert approval must already be recorded for this exact revision before a replication report can be saved.</p>
            <label className="field">Conditions and materials<textarea required rows={3} value={draft.conditions} onChange={event => onPatch({ conditions: event.target.value })} placeholder="Environment, material properties, tools, operators, substitutions, and sample size" /></label>
            <label className="field">Measurements and results<textarea required rows={3} value={draft.measurements} onChange={event => onPatch({ measurements: event.target.value })} placeholder="Measured values, units, methods, and success criteria" /></label>
            <label className="field">Measurement uncertainty<input value={draft.uncertainty ?? ''} onChange={event => onPatch({ uncertainty: event.target.value })} placeholder="Error bars, tolerance, sample variance, or calibration limits" /></label>
            <label className="field">Deviations from this revision<textarea required rows={3} value={draft.deviations} onChange={event => onPatch({ deviations: event.target.value })} placeholder="Document deviations, or explicitly state that none occurred" /></label>
          </>
        )}
        <label className="field">
          Evidence URL
          <input type="url" required={draft.kind === 'replication'} value={draft.evidenceUrl} onChange={event => onPatch({ evidenceUrl: event.target.value })} placeholder="https://… (report, dataset, recording, or review)" />
        </label>
        <p className="muted">A successful attempt supports replication under the recorded conditions. It does not establish universal validity or certify safety. This record is immutable after saving.</p>
      </fieldset>
      <ErrorList diagnostics={diagnostics} />
      <div className="row">
        <button type="submit" className="button primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save local attestation'}</button>
        <button type="button" className="button secondary" disabled={disabled} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
});

const QUEUE_PAGE_SIZE = 20;

function ReviewCatalog({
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

  const [localCurationState, setLocalCurationState] = useState<CurationQueueViewState>({ scope: 'all', query: '', page: 1 });
  const qState = curationState ?? localCurationState;
  const setQState = (patchState: Partial<CurationQueueViewState>) => {
    const next = { ...qState, ...patchState };
    if (onCurationStateChange) onCurationStateChange(next);
    else setLocalCurationState(next);
  };

  useUnsavedChanges(!!draft, onDirtyChange);
  const disabled = saving || busy;
  const nodes = useMemo(() => latestNodes(vault, true), [vault]);

  // Memoize expensive audit, queue, duplicate, and global diagnostic passes against saved vault collections.
  const audit = useMemo(
    () => getAuditSummary(vault),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vault.nodes, vault.glossary, vault.sources, vault.reviews, vault.taxonomyProposals],
  );
  const queue = useMemo(
    () => getPendingReviewItems(vault),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vault.nodes, vault.glossary, vault.taxonomyProposals],
  );
  const duplicates = useMemo(
    () => detectNearDuplicates(vault),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vault.nodes, vault.glossary],
  );
  const globalDiagnostics = useMemo(
    () => validateVault(vault).filter(d => d.severity === 'error' || !d.path.startsWith('nodes[')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vault.nodes, vault.glossary, vault.sources, vault.reviews, vault.taxonomyProposals, vault.legacyAliases],
  );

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

  const nodeAiClaims = queue.aiClaims.filter(c => c.entityType === 'node');
  const glossaryAiClaims = queue.aiClaims.filter(c => c.entityType === 'glossary');
  const totalQueueTasks = queue.aiClaims.length + queue.proposedGlossary.length + queue.proposedTaxonomy.length;

  const filteredReviews = useMemo(() => {
    const q = reviewQuery.toLowerCase().trim();
    const list = [...vault.reviews].reverse();
    if (!q) return list;
    return list.filter(r => {
      const target = vault.nodes.find(n => n.revisionId === r.revisionId);
      return `${r.id} ${r.reviewer} ${r.notes} ${target?.id ?? ''} ${target?.title ?? ''}`.toLowerCase().includes(q);
    });
  }, [vault.reviews, vault.nodes, reviewQuery]);

  // Build unified reachable queue items for the selected scope.
  const qLower = qState.query.toLowerCase().trim();
  const nodeAiGroups = useMemo(() => {
    const byNode = new Map<string, { entityId: string; entityTitle: string; count: number; staleCount: number }>();
    for (const item of nodeAiClaims) {
      const existing = byNode.get(item.entityId) ?? { entityId: item.entityId, entityTitle: item.entityTitle, count: 0, staleCount: 0 };
      existing.count += 1;
      if (item.staleAcceptance) existing.staleCount += 1;
      byNode.set(item.entityId, existing);
    }
    return [...byNode.values()].filter(g => !qLower || `${g.entityId} ${g.entityTitle}`.toLowerCase().includes(qLower));
  }, [nodeAiClaims, qLower]);

  const glossaryAiGroups = useMemo(() => {
    const byTerm = new Map<string, { entityId: string; entityTitle: string; count: number; paths: string[] }>();
    for (const item of glossaryAiClaims) {
      const existing = byTerm.get(item.entityId) ?? { entityId: item.entityId, entityTitle: item.entityTitle, count: 0, paths: [] };
      existing.count += 1;
      existing.paths.push(item.claimPath);
      byTerm.set(item.entityId, existing);
    }
    return [...byTerm.values()].filter(g => !qLower || `${g.entityId} ${g.entityTitle}`.toLowerCase().includes(qLower));
  }, [glossaryAiClaims, qLower]);

  const filteredProposedTerms = useMemo(
    () => queue.proposedGlossary.filter(t => !qLower || `${t.id} ${t.name}`.toLowerCase().includes(qLower)),
    [queue.proposedGlossary, qLower],
  );
  const filteredProposedTax = useMemo(
    () => queue.proposedTaxonomy.filter(p => !qLower || `${p.id} ${p.value} ${p.kind}`.toLowerCase().includes(qLower)),
    [queue.proposedTaxonomy, qLower],
  );

  const pageOffset = (qState.page - 1) * QUEUE_PAGE_SIZE;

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
          {(audit.totalActiveNodes > 0 || totalQueueTasks > 0 || duplicates.length > 0 || globalDiagnostics.length > 0) && (
            <details open>
              <summary>
                Workspace integrity &amp; curation queue · {totalQueueTasks} tasks ({nodeAiClaims.length} node AI · {glossaryAiClaims.length} glossary AI · {queue.proposedGlossary.length} proposed terms · {queue.proposedTaxonomy.length} taxonomy)
              </summary>
              <div className="stack">
                <div className="audit-grid">
                  <div className="card"><strong>{audit.tierCounts.Draft}</strong><span className="muted">Draft nodes</span></div>
                  <div className="card"><strong>{audit.tierCounts['Internally consistent']}</strong><span className="muted">Internally consistent</span></div>
                  <div className="card"><strong>{audit.tierCounts['Expert reviewed']}</strong><span className="muted">Expert reviewed</span></div>
                  <div className="card"><strong>{audit.tierCounts['Physically replicated']}</strong><span className="muted">Physically replicated</span></div>
                  <div className="card"><strong>{audit.sourcedClaims} / {audit.totalClaims - audit.explicitUnknowns}</strong><span className="muted">Asserted node claims sourced</span></div>
                  <div className="card"><strong>{audit.explicitUnknowns}</strong><span className="muted">Explicit unknowns</span></div>
                  <div className="card"><strong>{nodeAiClaims.length}</strong><span className="muted">Node AI claims awaiting review</span></div>
                  <div className="card"><strong>{glossaryAiClaims.length}</strong><span className="muted">Glossary AI claims awaiting review</span></div>
                  <div className="card"><strong>{queue.proposedGlossary.length}</strong><span className="muted">Proposed glossary terms</span></div>
                  <div className="card"><strong>{queue.proposedTaxonomy.length}</strong><span className="muted">Proposed taxonomy items</span></div>
                  <div className="card"><strong>{audit.sourceRightsCounts['reuse-permitted']}</strong><span className="muted">Reuse-permitted sources</span></div>
                </div>

                <div className="stack">
                  <div className="row between">
                    <div className="tabs" role="tablist" aria-label="Curation queue scopes">
                      <button type="button" className={`button compact ${qState.scope === 'all' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'all', page: 1 })}>All ({totalQueueTasks})</button>
                      <button type="button" className={`button compact ${qState.scope === 'node-ai' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'node-ai', page: 1 })}>Node AI ({nodeAiClaims.length})</button>
                      <button type="button" className={`button compact ${qState.scope === 'glossary-ai' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'glossary-ai', page: 1 })}>Glossary AI ({glossaryAiClaims.length})</button>
                      <button type="button" className={`button compact ${qState.scope === 'terms' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'terms', page: 1 })}>Terms ({queue.proposedGlossary.length})</button>
                      <button type="button" className={`button compact ${qState.scope === 'taxonomy' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'taxonomy', page: 1 })}>Taxonomy ({queue.proposedTaxonomy.length})</button>
                      <button type="button" className={`button compact ${qState.scope === 'duplicates' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'duplicates', page: 1 })}>Duplicates ({duplicates.length})</button>
                      <button type="button" className={`button compact ${qState.scope === 'warnings' ? 'primary' : 'secondary'}`} onClick={() => setQState({ scope: 'warnings', page: 1 })}>Workspace audit ({globalDiagnostics.length})</button>
                    </div>
                  </div>
                  <label className="field">
                    Filter queue items
                    <input type="search" value={qState.query} onChange={e => setQState({ query: e.target.value, page: 1 })} placeholder="Filter by ID, title, or term name" />
                  </label>
                </div>

                {(qState.scope === 'all' || qState.scope === 'node-ai') && nodeAiGroups.length > 0 && (
                  <section className="stack">
                    <h4>Pending node AI-inferred claims ({nodeAiClaims.length} claims across {nodeAiGroups.length} nodes)</h4>
                    <div className="row">
                      {nodeAiGroups.slice(pageOffset, pageOffset + QUEUE_PAGE_SIZE).map(item => (
                        <button key={item.entityId} type="button" className="button secondary compact" onClick={() => onOpenNode?.(item.entityId)}>
                          {item.entityId} · {item.entityTitle} ({item.count}{item.staleCount ? `, ${item.staleCount} edited` : ''})
                        </button>
                      ))}
                    </div>
                    {nodeAiGroups.length > QUEUE_PAGE_SIZE && (
                      <div className="row">
                        <button type="button" className="button secondary compact" disabled={qState.page <= 1} onClick={() => setQState({ page: qState.page - 1 })}>Previous</button>
                        <span className="muted">Page {qState.page} of {Math.ceil(nodeAiGroups.length / QUEUE_PAGE_SIZE)}</span>
                        <button type="button" className="button secondary compact" disabled={pageOffset + QUEUE_PAGE_SIZE >= nodeAiGroups.length} onClick={() => setQState({ page: qState.page + 1 })}>Next</button>
                      </div>
                    )}
                  </section>
                )}

                {(qState.scope === 'all' || qState.scope === 'glossary-ai') && glossaryAiGroups.length > 0 && (
                  <section className="stack">
                    <h4>Pending glossary AI-inferred definitions &amp; substitutions ({glossaryAiClaims.length} claims across {glossaryAiGroups.length} terms)</h4>
                    <div className="row">
                      {glossaryAiGroups.slice(0, 40).map(item => (
                        <button key={item.entityId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(item.entityId)}>
                          {item.entityId} · {item.entityTitle} ({item.count}: {item.paths.join(', ')})
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {(qState.scope === 'all' || qState.scope === 'terms') && filteredProposedTerms.length > 0 && (
                  <section className="stack">
                    <h4>Proposed glossary terms awaiting maintainer decision ({filteredProposedTerms.length})</h4>
                    <div className="row">
                      {filteredProposedTerms.slice(0, 40).map(term => (
                        <button key={term.revisionId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(term.id)}>
                          {term.id} · {term.name} ({term.category})
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {(qState.scope === 'all' || qState.scope === 'taxonomy') && filteredProposedTax.length > 0 && (
                  <section className="stack">
                    <h4>Proposed taxonomy changes ({filteredProposedTax.length})</h4>
                    <div className="row">
                      {filteredProposedTax.map(prop => (
                        <button key={prop.revisionId} type="button" className="button secondary compact" onClick={() => onOpenGlossaryTerm?.(prop.id)}>
                          {prop.kind}{prop.branch ? ` (${prop.branch})` : ''}: {prop.value}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {(qState.scope === 'all' || qState.scope === 'duplicates') && duplicates.length > 0 && (
                  <section className="stack">
                    <h4>Near-duplicate check ({duplicates.length})</h4>
                    <ul className="source-links">
                      {duplicates.slice(0, 20).map((dup, idx) => (
                        <li key={idx}>
                          <strong>{dup.kind}</strong>:{' '}
                          <button type="button" className="link-btn" onClick={() => dup.kind === 'node' ? onOpenNode?.(dup.leftId) : onOpenGlossaryTerm?.(dup.leftId)}>
                            {dup.leftName} ({dup.leftId})
                          </button>
                          {' ↔ '}
                          <button type="button" className="link-btn" onClick={() => dup.kind === 'node' ? onOpenNode?.(dup.rightId) : onOpenGlossaryTerm?.(dup.rightId)}>
                            {dup.rightName} ({dup.rightId})
                          </button>
                          {' · '}{Math.round(dup.similarity * 100)}% overlap
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {(qState.scope === 'warnings') && (
                  <section className="stack">
                    <h4>Workspace-level audit findings ({globalDiagnostics.length})</h4>
                    {!globalDiagnostics.length ? <p className="muted">No workspace-level errors or non-node warnings.</p> : (
                      <ul className="diagnostics" style={{ maxHeight: '260px', overflow: 'auto' }}>
                        {globalDiagnostics.slice(0, 120).map((d, idx) => <li key={idx} className={d.severity}><strong>{d.severity}</strong> · {d.path}: {d.message}</li>)}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            </details>
          )}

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

export default function CatalogPanel(props: CatalogPanelProps) {
  if (props.tab === 'glossary') {
    return (
      <GlossaryCatalog
        vault={props.vault}
        busy={props.busy}
        onSaveGlossary={props.onSaveGlossary}
        onSaveTaxonomyProposal={props.onSaveTaxonomyProposal}
        initialSearch={props.initialSearch}
        onDirtyChange={props.onDirtyChange}
      />
    );
  }
  if (props.tab === 'sources') {
    return (
      <SourceCatalog
        vault={props.vault}
        busy={props.busy}
        onSaveSource={props.onSaveSource}
        initialSearch={props.initialSearch}
        onDirtyChange={props.onDirtyChange}
      />
    );
  }
  return (
    <ReviewCatalog
      vault={props.vault}
      busy={props.busy}
      onSaveReview={props.onSaveReview}
      onOpenNode={props.onOpenNode}
      onOpenGlossaryTerm={props.onOpenGlossaryTerm}
      selectedRevisionId={props.selectedRevisionId}
      initialSearch={props.initialSearch}
      curationState={props.curationState}
      onCurationStateChange={props.onCurationStateChange}
      onDirtyChange={props.onDirtyChange}
    />
  );
}
