import { useMemo } from 'react';
import { GitBranch, ClipboardCheck } from 'lucide-react';
import type { Vault, VaultNode } from '../../../model';
import { previewNodeRevision } from '../../../domain/revisionPreview';
import Changes from './Changes';
import RevisionFrame from './RevisionFrame';

interface Props {
  vault: Vault;
  saved: VaultNode;
  draft: VaultNode;
  errors: number;
  onDismiss: () => void;
}

export default function DraftPreview({ vault, saved, draft, errors, onDismiss }: Props) {
  const { candidate, stale, review, following, pinned } = useMemo(
    () => previewNodeRevision(vault, saved, draft), [vault, saved, draft],
  );
  const { renewals, pending, carried } = review;
  return (
    <RevisionFrame node={candidate} heading="Preview changes" context={`Saved v${saved.version} → Unsaved v${candidate.version}`}
      closeLabel="Close draft preview" onDismiss={onDismiss}>
      <div className="revision-scroll draft-preview" tabIndex={0} role="region" aria-label="Draft comparison">
        {errors > 0 && (
          <p className="notice error" role="alert">Resolve {errors} validation {errors === 1 ? 'error' : 'errors'} in the editor before saving.</p>
        )}
        {candidate.changeNote.trim() && <p className="draft-note"><strong>Revision note</strong> {candidate.changeNote}</p>}
        <div className="draft-effects">
          <div>
            <h3><ClipboardCheck size={17} aria-hidden="true" /> Claim review</h3>
            <p>{pending} pending AI {pending === 1 ? 'claim' : 'claims'} · {carried} retained {carried === 1 ? 'acceptance' : 'acceptances'}</p>
            {renewals.length > 0 && (
              <div className="draft-renewals">
                <strong>{renewals.length} {renewals.length === 1 ? 'claim needs' : 'claims need'} renewed review</strong>
                <ul>{renewals.map(label => <li key={label}>{label}</li>)}</ul>
              </div>
            )}
            <p className="muted">Existing attestations stay with the revisions they cover.</p>
          </div>
          <div>
            <h3><GitBranch size={17} aria-hidden="true" /> Dependency impact</h3>
            <p>{following.length} active {following.length === 1 ? 'record follows' : 'records follow'} the latest version · {pinned.length} direct {pinned.length === 1 ? 'pin' : 'pins'}</p>
            {following.length || pinned.length ? (
              <details>
                <summary>See affected records</summary>
                <ul>
                  {following.map(({ node, via }) => (
                    <li key={node.id}><strong>{node.id}</strong> · {node.title}
                      <span className="muted">{via ? `Via ${via.id} v${via.version}` : 'Follows latest directly'}</span>
                    </li>
                  ))}
                  {pinned.map(({ node, pinnedVersion }) => (
                    <li key={'pin-' + node.id}><strong>{node.id}</strong> · {node.title}
                      <span className="muted">Stays pinned to v{pinnedVersion}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : <p className="muted">No active record depends on this node.</p>}
          </div>
        </div>
        <Changes earlier={saved} later={candidate} stale={stale} draft />
      </div>
      <footer className="draft-preview-actions">
        <span className="muted">Preview only. Save from the editor.</span>
        <button type="button" className="button primary compact" onClick={onDismiss}>Back to editing</button>
      </footer>
    </RevisionFrame>
  );
}
