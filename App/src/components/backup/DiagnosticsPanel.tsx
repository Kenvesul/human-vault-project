import { useState } from 'react';
import type { Diagnostic } from '../../model';

const NOTES_PER_PAGE = 25;

export default function DiagnosticsPanel({
  title,
  diagnostics,
  defaultOpen = false,
}: {
  title: string;
  diagnostics: Diagnostic[];
  defaultOpen?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | 'errors' | 'warnings'>('all');
  const [page, setPage] = useState(1);

  const errors = diagnostics.filter(d => d.severity === 'error');
  const warnings = diagnostics.filter(d => d.severity === 'warning');
  const filtered = filter === 'errors' ? errors : filter === 'warnings' ? warnings : diagnostics;
  const totalPages = Math.max(1, Math.ceil(filtered.length / NOTES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * NOTES_PER_PAGE, safePage * NOTES_PER_PAGE);

  if (!diagnostics.length) return null;
  return (
    <details open={defaultOpen || errors.length > 0}>
      <summary>{title} ({errors.length} error{errors.length === 1 ? '' : 's'} · {warnings.length} warning{warnings.length === 1 ? '' : 's'})</summary>
      <div className="stack">
        <div className="row">
          <button type="button" className="button secondary compact" onClick={() => { setFilter('all'); setPage(1); }}>All ({diagnostics.length})</button>
          <button type="button" className="button secondary compact" onClick={() => { setFilter('errors'); setPage(1); }}>Errors ({errors.length})</button>
          <button type="button" className="button secondary compact" onClick={() => { setFilter('warnings'); setPage(1); }}>Warnings ({warnings.length})</button>
        </div>
        <ul className="diagnostics">
          {slice.map((d, i) => <li key={i} className={d.severity}><strong>{d.path}</strong>: {d.message}</li>)}
        </ul>
        {totalPages > 1 && (
          <div className="row">
            <button type="button" className="button secondary compact" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button>
            <span className="muted">Page {safePage} of {totalPages}</span>
            <button type="button" className="button secondary compact" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Next</button>
          </div>
        )}
      </div>
    </details>
  );
}
