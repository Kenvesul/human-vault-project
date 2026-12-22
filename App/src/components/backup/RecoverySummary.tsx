import { useState } from 'react';
import { CircleCheck, CircleAlert } from 'lucide-react';
import type { RecoveryReport } from '../../transfer';
import Checksum from './Checksum';
import DiagnosticsPanel from './DiagnosticsPanel';
import { formatMiB } from './types';

interface Props {
  report: RecoveryReport;
  name: string;
  expected: string;
}

function RestoredNodes({ nodes }: Pick<RecoveryReport, 'nodes'>) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const search = query.trim().toLowerCase();
  const matches = nodes.filter(node => `${node.id} ${node.title}`.toLowerCase().includes(search));
  return (
    <details>
      <summary>Inspect restored nodes ({nodes.length})</summary>
      <div className="stack">
        <label className="field">
          Find a node by ID or title
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(20); }} />
        </label>
        {!matches.length && <p className="muted">No matching nodes.</p>}
        <ul className="recovered-nodes">
          {matches.slice(0, limit).map(node => (
            <li key={node.id}>
              <span className="record-id">{node.id}</span>
              <span>{node.title}</span>
              <span className="badge">{node.archived ? 'Archived · ' : ''}v{node.version}</span>
            </li>
          ))}
        </ul>
        {matches.length > limit && <button className="button secondary compact" type="button" onClick={() => setLimit(limit + 20)}>Show more nodes</button>}
      </div>
    </details>
  );
}

export default function RecoverySummary({ name, report, expected }: Props) {
  const { sha256, counts, nodes, terms, parts } = report;
  const archived = nodes.filter(node => node.archived).length;
  const mismatch = expected !== '' && expected !== sha256;
  const records = [
    ['Active nodes', nodes.length - archived], ['Archived nodes', archived],
    ['Glossary terms', terms], ['Sources', counts.sources],
    ['Node revisions', counts.nodes], ['Glossary revisions', counts.glossary],
    ['Reviews', counts.reviews], ['Source checks', counts.sourceChecks],
    ['Taxonomy revisions', counts.taxonomyProposals], ['Legacy aliases', counts.legacyAliases],
    ['Graph positions', counts.positions],
  ] as const;

  return (
    <section className="stack recovery-result" aria-label="Restore test result">
      <div className={`notice ${mismatch ? 'error' : 'success'}`} role={mismatch ? 'alert' : 'status'}>
        {mismatch ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
        <div>
          <strong>{mismatch ? 'Checksum check failed' : 'Restore test passed'}</strong>
          <p>{name} · {formatMiB(report.byteLength)} · {report.migrated ? 'Legacy migration' : `Revision ${report.revision}`}</p>
          {mismatch ? <p>{/^[0-9a-f]{64}$/.test(expected)
            ? 'The saved checksum differs. Check that you selected the right backup before importing it.'
            : 'Enter all 64 hexadecimal characters of the saved SHA-256 checksum.'}</p> :
            <>
              <p>Records and references validated. All history and graph positions matched after saving and reopening in memory.</p>
              {parts > 0 && <p>Manifest, {parts} {parts === 1 ? 'part' : 'parts'} and assembled checksum verified.</p>}
              {expected && <p>Saved checksum matches.</p>}
            </>}
        </div>
      </div>
      {!expected && !parts && <p className="muted">No saved checksum supplied. Paste one above to check whether this file has changed since export.</p>}
      <Checksum value={sha256} />
      {!mismatch && (
        <>
          {Object.values(counts).every(count => count === 0)
            ? <p className="notice warning">This backup is empty. It contains no records to recover.</p>
            : <dl className="recovery-counts">
                {records.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
              </dl>}
          {!!nodes.length && <RestoredNodes nodes={nodes} />}
          <DiagnosticsPanel title="Validation notes" diagnostics={report.diagnostics} />
          <p className="muted">This test checks recovery into an empty workspace. Browser storage space and conflicts with your live records are outside its scope.</p>
        </>
      )}
    </section>
  );
}
