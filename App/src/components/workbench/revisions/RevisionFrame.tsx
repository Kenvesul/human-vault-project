import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { VaultNode } from '../../../model';
import './revisions.css';

interface Props {
  node: VaultNode;
  heading: string;
  context: string;
  closeLabel: string;
  onDismiss: () => void;
  children: ReactNode;
}

export default function RevisionFrame({ node, heading, context, closeLabel, onDismiss, children }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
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
            <span className="record-id">{node.id}</span>
            <span className="muted">{context}</span>
          </div>
          <h2 id="revision-heading">{heading}</h2>
          <p className="muted revision-subtitle" title={node.title}>{node.title || 'Untitled draft'}</p>
        </div>
        <button type="button" className="icon-button" aria-label={closeLabel} onClick={onDismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
