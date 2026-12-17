import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { VaultNode } from '../../../model';
import { getRevisionChanges, type RevisionChange } from '../../../domain/revisionChanges';
import { highlights, type TextRun } from './highlights';

interface Props {
  earlier: VaultNode;
  later: VaultNode;
  stale: ReadonlySet<string>;
  draft?: boolean;
}

function Value({ version, value, runs, side }: {
  version: string;
  value: string | null;
  runs: TextRun[];
  side: 'before' | 'after';
}) {
  const Mark = side === 'before' ? 'del' : 'ins';
  return (
    <div className={'revision-value ' + side}>
      <span className="revision-side">{version}</span>
      {value ? (
        <p>{runs.map((part, index) => part.changed ? <Mark key={index}>{part.text}</Mark> : part.text)}</p>
      ) : <em className="muted">{value === null ? 'Absent' : 'Empty'}</em>}
    </div>
  );
}

function ChangeRow({ change, earlier, later }: { change: RevisionChange; earlier: string; later: string }) {
  const { label, earlierLabel, before, after } = change;
  const [left, right] = useMemo(() => highlights(before ?? '', after ?? ''), [before, after]);
  const action = before === null ? 'Added' : after === null ? 'Removed' : 'Edited';
  return (
    <li>
      <div className="revision-field">
        <h4>{earlierLabel && <>{earlierLabel} → </>}{label}</h4>
        <span className={'revision-status ' + action.toLowerCase()}>{action}</span>
      </div>
      <div className="revision-values">
        <Value version={earlier} value={before} runs={left} side="before" />
        <Value version={later} value={after} runs={right} side="after" />
      </div>
    </li>
  );
}

export default function Changes({ earlier, later, stale, draft = false }: Props) {
  const [section, setSection] = useState('');
  const [query, setQuery] = useState('');
  const changes = useMemo(() => getRevisionChanges(earlier, later, stale).map(change =>
    change.section === change.label ? { ...change, section: 'Record details' } : change), [earlier, later, stale]);
  const sections = [...new Set(changes.map(change => change.section))];
  const words = query.trim().toLowerCase();
  const visible = changes.filter(change => (!section || section === change.section) &&
    [change.label, change.earlierLabel, change.section, change.before, change.after].some(value => value?.toLowerCase().includes(words)));
  const groups = new Map<string, RevisionChange[]>();
  for (const change of visible) {
    const group = groups.get(change.section) ?? [];
    group.push(change);
    groups.set(change.section, group);
  }

  if (!changes.length) return (
    <p className="revision-empty">
      {draft
        ? 'No content changes. A revision note alone can still be saved as a new version.'
        : 'The stored content matches. See Review history for notes and attestations on each version.'}
    </p>
  );

  return (
    <div className="revision-changes">
      <div className="revision-filters">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search changes" value={query} placeholder="Search changes"
            onChange={event => setQuery(event.target.value)} />
        </label>
        <label className="field">
          <span className="sr-only">Filter changes by section</span>
          <select value={section} onChange={event => setSection(event.target.value)}>
            <option value="">All sections</option>
            {sections.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="row between">
        <p className="muted" role="status">{visible.length} of {changes.length} changed {changes.length === 1 ? 'field' : 'fields'}</p>
        <div className="revision-key"><span>{draft ? 'Saved' : 'Earlier text'}</span><span>{draft ? 'Draft' : 'Later text'}</span></div>
      </div>
      {!visible.length && (
        <div className="revision-empty">
          <p>No changes match those filters.</p>
          <button type="button" className="link-btn" onClick={() => { setQuery(''); setSection(''); }}>Clear filters</button>
        </div>
      )}
      {[...groups].map(([name, group]) => (
        <section className="revision-group" key={name}>
          <h3>{name}<span>{group.length}</span></h3>
          <ul>
            {group.map((change, index) => (
              <ChangeRow key={index} change={change} earlier={`v${earlier.version}`} later={draft ? 'Draft' : `v${later.version}`} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
