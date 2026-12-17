import { useContext, useMemo, useState } from 'react';
import { IS_DEMO } from '../../demo';
import type { SourceCheck } from '../../model';
import { hasDoiOrIsbn, sourceStatus, type SourceStatus } from '../../sourceStatus';
import { exportBibTeX } from '../../transfer';
import { SourceChecksContext } from '../sourceChecks';
import { useUnsavedChanges } from '../useUnsavedChanges';
import NewSourceForm from './NewSourceForm';
import SourceCard from './SourceCard';
import { sourceUsage } from './sourceUsage';
import type { CatalogPanelProps } from './types';

const filters = [
  ['all', 'All'],
  ['unchecked', 'To check'],
  ['matched', 'Checked'],
  ['mismatch', 'Needs attention'],
] as const;

export default function SourceCatalog({
  vault, busy, onSaveSource, onSaveSourceCheck, onOpenNode, onOpenGlossaryTerm, initialSearch, onDirtyChange,
}: CatalogPanelProps) {
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [filter, setFilter] = useState<SourceStatus | 'all'>('all');
  const [identifiersOnly, setIdentifiersOnly] = useState(false);
  const [query, setQuery] = useState(initialSearch ?? '');
  const [rightsFilter, setRightsFilter] = useState('');
  const [message, setMessage] = useState('');
  const checks = useContext(SourceChecksContext);
  const usage = useMemo(() => sourceUsage(vault), [vault]);
  const { rows, sourceTitles, counterparts } = useMemo(() => {
    const sourceTitles = new Map(vault.sources.map(source => [source.id, source.title]));
    const counterparts = new Map<string, string[]>();
    const rows = vault.sources.map(source => {
      for (const id of source.counterpartOf ?? []) {
        const titles = counterparts.get(id) ?? [];
        titles.push(source.title);
        counterparts.set(id, titles);
      }
      const history = checks.get(source.id) ?? [];
      const searchable = [source.id, source.title, source.authors, source.locator, source.url, source.notes].join(' ').toLowerCase();
      return { source, history, searchable, status: sourceStatus(source, history), identifier: hasDoiOrIsbn(source) };
    });
    return { rows, sourceTitles, counterparts };
  }, [vault.sources, checks]);

  useUnsavedChanges(adding || !!checking, onDirtyChange);
  const disabled = busy || adding || !!checking;
  const search = query.trim().toLowerCase();
  const exact = initialSearch && query === initialSearch && sourceTitles.has(query);
  const matches = rows.filter(({ source, searchable }) =>
    (!rightsFilter || source.rights === rightsFilter) && (exact ? source.id === query : searchable.includes(search)));
  const identifiers = matches.filter(row => row.identifier);
  const candidates = identifiersOnly ? identifiers : matches;
  const sources = filter === 'all' ? candidates : candidates.filter(row => row.status === filter);
  const filtered = search || rightsFilter || identifiersOnly || filter !== 'all';

  function clearFilters() {
    setQuery('');
    setRightsFilter('');
    setIdentifiersOnly(false);
    setFilter('all');
  }

  async function saveCheck(check: SourceCheck) {
    await onSaveSourceCheck(check);
    setChecking(null);
    setMessage(`Source check saved for ${check.sourceId}. The citation and claim reviews are unchanged.`);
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
          <h2>Sources <span className="count">{vault.sources.length}</span></h2>
          <p className="muted">{IS_DEMO
            ? 'Explore citations and the claims that use them. Record source checks in the local edition.'
            : 'Check a citation against the original work. Review the claims it supports separately.'}</p>
        </div>
        <div className="row">
          {vault.sources.length > 0 && <button type="button" className="button secondary" disabled={disabled} onClick={downloadBibtex}>Export BibTeX</button>}
          <button type="button" className="button primary" disabled={disabled} onClick={() => { setAdding(true); setMessage(''); }}>Add source</button>
        </div>
      </header>
      {message && <p className="notice success" role="status">{message}</p>}
      {adding ? (
        <NewSourceForm
          vault={vault}
          busy={busy}
          onSaveSource={onSaveSource}
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            clearFilters();
            setMessage('Source saved. Attach it to individual claims using their provenance fields.');
          }}
        />
      ) : (
        <>
          <div className="field-grid">
            <label className="field">Find a source<input type="search" disabled={disabled} value={query} onChange={event => setQuery(event.target.value)} placeholder="Title, author, URL or locator" /></label>
            <label className="field">
              Rights filter
              <select disabled={disabled} value={rightsFilter} onChange={event => setRightsFilter(event.target.value)}>
                <option value="">All rights tiers ({vault.sources.length})</option>
                <option value="reuse-permitted">Reuse permitted (CC0 / Public Domain)</option>
                <option value="reference-only">Reference only (learn facts, write original)</option>
                <option value="unknown">Unknown rights</option>
              </select>
            </label>
          </div>
          <div className="row between">
            <div className="segmented source-filters" role="group" aria-label="Source check status">
              {filters.map(([value, label]) => (
                <button type="button" key={value} disabled={disabled} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                  {label} <span>{value === 'all' ? candidates.length : candidates.filter(row => row.status === value).length}</span>
                </button>
              ))}
            </div>
            <label className="check-label">
              <input type="checkbox" disabled={disabled} checked={identifiersOnly} onChange={event => setIdentifiersOnly(event.target.checked)} />
              DOI or ISBN ({identifiers.length})
            </label>
          </div>
          <div className="row between">
            <span className="muted" aria-live="polite">Showing {sources.length} of {vault.sources.length} sources</span>
            {filtered && <button type="button" className="link-btn" disabled={disabled} onClick={clearFilters}>Clear filters</button>}
          </div>
          {!sources.length && (
            <div className="empty-state">
              <h3>{filtered ? 'No matching sources' : 'Ground each claim in evidence'}</h3>
              <p>{filtered ? 'Try a different search or clear the filters.' : 'Add primary research, technical standards, books, field reports or expert testimony.'}</p>
            </div>
          )}
          {sources.map(({ source, history }) => (
            <SourceCard
              key={source.id}
              source={source}
              history={history}
              sourceTitles={sourceTitles}
              counterparts={counterparts.get(source.id) ?? []}
              uses={usage.get(source.id) ?? []}
              checking={checking}
              busy={busy}
              onCheck={id => { setChecking(id); setMessage(''); }}
              onSaveSourceCheck={saveCheck}
              onOpenNode={onOpenNode}
              onOpenGlossaryTerm={onOpenGlossaryTerm}
            />
          ))}
        </>
      )}
    </section>
  );
}
