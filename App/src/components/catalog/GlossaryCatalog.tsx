import { useMemo, useState } from 'react';
import { acceptAiClaimsInGlossary, emptyClaim, findStaleAcceptedClaims, latestGlossary, latestTaxonomyProposals, reconcileGlossaryAiAcceptance, validateVault } from '../../domain';
import { MAJORS } from '../../model';
import type { Diagnostic, GlossaryEntry, TaxonomyProposal } from '../../model';
import { IS_DEMO } from '../../demo';
import { MIN_CHECK_NOTE, REVIEW_CONFIDENCES, acceptanceChangeNote, acceptedRatings, startingConfidence, type ReviewConfidence } from '../../reviewerProfile';
import ClaimEditor, { ClaimView } from '../ClaimEditor';
import ReviewerProfileForm from '../ReviewerProfileForm';
import { useReviewerProfile } from '../useReviewerProfile';
import { useUnsavedChanges } from '../useUnsavedChanges';
import ErrorList from './ErrorList';
import { glossaryDraft, taxonomyDraft, pendingGlossaryClaims } from './glossaryDrafts';
import type { CatalogPanelProps } from './types';

export default function GlossaryCatalog({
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
  const [ratings, setRatings] = useState<Record<string, ReviewConfidence>>({});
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

  async function acceptGlossaryClaim(entry: GlossaryEntry, { path, label, claim }: ReturnType<typeof pendingGlossaryClaims>[number]) {
    const key = `${entry.id}:${path}`;
    const note = (checkNotes[key] ?? '').trim();
    if (IS_DEMO || !reviewer || note.length < MIN_CHECK_NOTE) {
      setMessage('Set up your reviewer profile and say what you checked before accepting a glossary claim.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const decisions = [{ path, label, note, ...(claim.text?.trim() ? { confidence: ratings[key] ?? startingConfidence(claim) } : {}) }];
      const next = acceptAiClaimsInGlossary(entry, reviewer.name, [path], acceptanceChangeNote(reviewer, decisions), staleSet, acceptedRatings(decisions));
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
                          {item.claim.text?.trim() && (
                            <select
                              aria-label={`Confidence in the ${item.label} of ${entry.id}`}
                              value={ratings[key] ?? startingConfidence(item.claim)}
                              disabled={disabled}
                              onChange={e => setRatings(prev => ({ ...prev, [key]: e.target.value as ReviewConfidence }))}
                            >
                              {REVIEW_CONFIDENCES.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)} confidence</option>)}
                            </select>
                          )}
                          <button
                            type="button"
                            className="button secondary compact"
                            disabled={disabled || !reviewer || note.trim().length < MIN_CHECK_NOTE}
                            onClick={() => void acceptGlossaryClaim(entry, item)}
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
