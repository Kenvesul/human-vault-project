import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, GitBranch, GitCompareArrows, History, X } from 'lucide-react';
import type { Vault, VaultNode } from '../../../model';
import Changes from './Changes';
import Impact from './Impact';
import ReviewTimeline from './ReviewTimeline';
import './revisions.css';

interface Props {
  vault: Vault;
  shown: VaultNode;
  history: VaultNode[];
  stale: ReadonlySet<string>;
  onRead: (target: VaultNode) => void;
  onDismiss: () => void;
}

function VersionPicker({ label, node, options, onPick, onRead }: Pick<Props, 'onRead'> & {
  label: string;
  node: VaultNode;
  options: VaultNode[];
  onPick: (next: VaultNode) => void;
}) {
  return (
    <div className="revision-picker">
      <div className="row between">
        <strong>{label}</strong>
        <button type="button" className="link-btn" onClick={() => onRead(node)}>Read v{node.version}</button>
      </div>
      <label className="field">
        <span className="sr-only">{label}</span>
        <select value={node.version} onChange={event => onPick(options[event.target.selectedIndex])}>
          {options.map(item => (
            <option key={item.revisionId} value={item.version}>
              v{item.version} · {item.createdAt.slice(0, 10)}{item.archived ? ' · Archived' : ''}
            </option>
          ))}
        </select>
      </label>
      <span className="revision-note" title={node.changeNote}>{node.changeNote || 'No change note'}</span>
    </div>
  );
}

const sections = [
  { id: 'changes', name: 'Changes', icon: GitCompareArrows },
  { id: 'impact', name: 'Dependency impact', icon: GitBranch },
  { id: 'history', name: 'Review history', icon: History },
] as const;

export default function RevisionDialog({ vault, shown, history, stale, onRead, onDismiss }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const canCompare = history.length > 1;
  const [section, setSection] = useState<typeof sections[number]['id']>(canCompare ? 'changes' : 'impact');
  const [earlier, setEarlier] = useState(() => history.find(item => item.version < shown.version) ?? shown);
  const [later, setLater] = useState(shown.version === 1 ? history[0] : shown);
  const comparing = canCompare && section !== 'history';

  useLayoutEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={modal} aria-labelledby="revision-heading" className="revision-dialog"
      onCancel={event => { event.preventDefault(); onDismiss(); }}>
      <header className="revision-heading">
        <div>
          <div className="row">
            <span className="record-id">{shown.id}</span>
            <span className="muted">Reading v{shown.version} of {history.length}</span>
          </div>
          <h2 id="revision-heading">{canCompare ? 'Compare revisions' : 'Revision details'}</h2>
          <p className="muted revision-subtitle" title={shown.title}>{shown.title || 'Untitled draft'}</p>
        </div>
        <button type="button" className="icon-button" aria-label="Close revision details" onClick={onDismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="revision-sections" role="group" aria-label="Revision views">
        {sections.map(({ id, name, icon: Icon }) => (canCompare || id !== 'changes') && (
          <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}>
            <Icon size={16} aria-hidden="true" />{name}
          </button>
        ))}
      </div>
      <div key={section} className="revision-scroll" tabIndex={0} role="region" aria-label="Revision results">
        {comparing && (
          <div className="revision-pair">
            <VersionPicker label="Earlier revision" node={earlier} onPick={setEarlier} onRead={onRead}
              options={history.filter(item => item.version < later.version)} />
            <ArrowRight size={20} aria-hidden="true" />
            <VersionPicker label="Later revision" node={later} onPick={setLater} onRead={onRead}
              options={history.filter(item => item.version > earlier.version)} />
          </div>
        )}
        {!canCompare && <p className="muted">One revision saved. A comparison will be available after the next revision.</p>}
        {section === 'changes' && <Changes key={`${earlier.version}-${later.version}`} earlier={earlier} later={later} stale={stale} />}
        {section === 'impact' && <Impact vault={vault} earlier={canCompare ? earlier : null} later={later} onRead={onRead} />}
        {section === 'history' && <ReviewTimeline vault={vault} shown={shown} stale={stale} onRead={onRead} />}
      </div>
    </dialog>
  );
}
