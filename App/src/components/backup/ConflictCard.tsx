import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { ImportConflict, ConflictResolutionAction } from '../../transfer';
import { inspectLabel, conflictKindLabel, resolutionCopy } from './conflictLabels';

function ExpandableDiffValue({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = value.length > 360;
  const shown = !long || expanded ? value : `${value.slice(0, 359)}…`;
  return (
    <div className="stack" style={{ gap: '6px' }}>
      <p className="preserve-lines">{shown}</p>
      {long && (
        <button type="button" className="link-btn" onClick={() => setExpanded(e => !e)}>
          {expanded ? 'Collapse text' : `Show full text (${value.length} chars)`}
        </button>
      )}
    </div>
  );
}

interface Props {
  conflict: ImportConflict;
  expanded: boolean;
  chosen?: ConflictResolutionAction;
  onChoose: (action: ConflictResolutionAction) => void;
  onInspect?: () => void;
}

export default function ConflictCard({ conflict, expanded, chosen, onChoose, onInspect }: Props) {
  const jumpLabel = inspectLabel(conflict);
  return (
    <article className="conflict-card stack">
      <div className="conflict-header">
        <div className="stack" style={{ gap: '6px' }}>
          <div className="row">
            <h4>{conflict.displayName}</h4>
            <span className="badge">{conflict.entityType}</span>
            <span className="badge draft">{conflictKindLabel(conflict.kind)}</span>
          </div>
        </div>
        {jumpLabel && onInspect && (
          <button
            type="button"
            className="button secondary compact"
              onClick={onInspect}
          >
            {jumpLabel} <ArrowUpRight size={14} />
          </button>
        )}
      </div>

      <p className="conflict-reason"><strong>Why it conflicts:</strong> {conflict.reason}</p>

      <div className="conflict-meta-grid">
        <div className="conflict-meta-box">
          <span className="eyebrow">CURRENT IN WORKSPACE</span>
          <p>
            {conflict.existingMeta.version ? `v${conflict.existingMeta.version} · ` : ''}
            {conflict.existingMeta.state ? `${conflict.existingMeta.state} · ` : ''}
            {conflict.existingMeta.author || 'Unknown author'}
            {conflict.existingMeta.createdAt ? ` · ${conflict.existingMeta.createdAt.slice(0, 10)}` : ''}
          </p>
          {conflict.existingMeta.changeNote && <p className="muted">Note: {conflict.existingMeta.changeNote}</p>}
        </div>
        <div className="conflict-meta-box">
          <span className="eyebrow">PROPOSED IN ARCHIVE</span>
          <p>
            {conflict.incomingMeta.version ? `v${conflict.incomingMeta.version} · ` : ''}
            {conflict.incomingMeta.state ? `${conflict.incomingMeta.state} · ` : ''}
            {conflict.incomingMeta.author || 'Unknown author'}
            {conflict.incomingMeta.createdAt ? ` · ${conflict.incomingMeta.createdAt.slice(0, 10)}` : ''}
          </p>
          {conflict.incomingMeta.changeNote && <p className="muted">Note: {conflict.incomingMeta.changeNote}</p>}
        </div>
      </div>

      {conflict.diffs.length > 0 && (
        <details open={expanded}>
          <summary>Compare field differences ({conflict.diffs.length} {conflict.diffs.length === 1 ? 'field' : 'fields'})</summary>
          <div className="diff-list">
            {conflict.diffs.map((d, idx) => (
              <div key={idx} className="diff-item">
                <div className="row">
                  <strong>{d.field}</strong>
                  {d.note && <span className="muted">({d.note})</span>}
                </div>
                <div className="diff-columns">
                  <div className="diff-pane existing">
                    <span className="eyebrow">CURRENT WORKSPACE</span>
                    <ExpandableDiffValue value={d.existingValue} />
                  </div>
                  <div className="diff-pane incoming">
                    <span className="eyebrow">PROPOSED INCOMING</span>
                    <ExpandableDiffValue value={d.incomingValue} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      <div className="resolution-options" role="radiogroup" aria-label={`Resolution for ${conflict.displayName}`}>
        {conflict.allowedResolutions.map(action => {
          const copy = resolutionCopy(action, conflict);
          const selected = chosen === action;
          return (
            <label key={action} className={`resolution-option${selected ? ' selected' : ''}`}>
              <span className="resolution-option-head">
                <input
                  type="radio"
                  name={`resolution-${conflict.key}`}
                  checked={selected}
                  onChange={() => onChoose(action)}
                />
                <strong>{copy.label}</strong>
              </span>
              <span>{copy.hint}</span>
            </label>
          );
        })}
      </div>
    </article>
  );
}
