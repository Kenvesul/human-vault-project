import { latestNodes } from '../domain';
import type { Vault } from '../model';
import type { StoredPrivateDraft } from './privateDrafts';

interface Props {
  vault: Vault;
  parkedDraft: StoredPrivateDraft | null;
  recoverablePrivateDraft: StoredPrivateDraft | null;
  resumeParkedDraft: () => void;
  restorePrivateDraft: () => void;
  onDiscard: () => void;
}

export default function DraftPrompts({ vault, parkedDraft, recoverablePrivateDraft, resumeParkedDraft, restorePrivateDraft, onDiscard }: Props) {
  const latest = recoverablePrivateDraft && !recoverablePrivateDraft.creating
    ? latestNodes(vault, true).find(n => n.id === recoverablePrivateDraft.draft.id) : undefined;
  const stalePrivateBase = latest?.revisionId !== recoverablePrivateDraft?.baseRevisionId ? latest : null;
  return (
    <>
      {parkedDraft && (
        <div role="status" className="banner warning">
          <span>
            Node draft <strong>{parkedDraft.draft.title || parkedDraft.draft.id}</strong> is parked privately while adding supporting records.
          </span>
          <div className="row">
            <button type="button" className="button secondary compact" onClick={resumeParkedDraft}>Return to node draft</button>
            <button
              type="button"
              className="button secondary compact"
              onClick={onDiscard}
            >
              Discard parked draft
            </button>
          </div>
        </div>
      )}

      {recoverablePrivateDraft && !parkedDraft && (
        <div role="status" className="banner warning">
          <span>
            Uncommitted private draft found for <strong>{recoverablePrivateDraft.draft.title || recoverablePrivateDraft.draft.id}</strong> ({recoverablePrivateDraft.savedAt.slice(0, 16).replace('T', ' ')} UTC).
            {stalePrivateBase ? ` Warning: saved workspace moved to v${stalePrivateBase.version} since this draft started.` : ''}
          </span>
          <div className="row">
            <button type="button" className="button secondary compact" onClick={restorePrivateDraft}>
              {stalePrivateBase ? `Compare & rebase onto v${stalePrivateBase.version}` : 'Restore private draft'}
            </button>
            <button
              type="button"
              className="button secondary compact"
              onClick={onDiscard}
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </>
  );
}
