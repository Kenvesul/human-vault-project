import { latestNodes } from '../domain';
import type { Vault } from '../model';
import type { PrivateDraft } from './privateDrafts';

interface Props {
  vault: Vault;
  parkedDraft: PrivateDraft | null;
  recoverableDrafts: PrivateDraft[];
  onRestore: (draft: PrivateDraft) => void;
  onDiscard: (draft: PrivateDraft) => void;
}

export default function DraftPrompts({ vault, parkedDraft, recoverableDrafts, onRestore, onDiscard }: Props) {
  if (parkedDraft) {
    return (
      <div role="status" className="banner warning">
        <span>
          Node draft <strong>{parkedDraft.draft.title || parkedDraft.draft.id}</strong> is parked privately while adding supporting records.
        </span>
        <div className="row">
          <button type="button" className="button secondary compact" onClick={() => onRestore(parkedDraft)}>Return to node draft</button>
          <button type="button" className="button secondary compact" onClick={() => onDiscard(parkedDraft)}>Discard parked draft</button>
        </div>
      </div>
    );
  }
  const latest = recoverableDrafts.length ? new Map(latestNodes(vault, true).map(node => [node.id, node])) : null;
  return recoverableDrafts.map(item => {
    const saved = item.creating ? undefined : latest?.get(item.draft.id);
    const movedOn = saved && saved.revisionId !== item.baseRevisionId ? saved : null;
    return (
      <div role="status" className="banner warning" key={item.slot}>
        <span>
          Uncommitted private draft found for <strong>{item.draft.title || item.draft.id}</strong> ({item.savedAt.slice(0, 16).replace('T', ' ')} UTC).
          {movedOn ? ` Warning: saved workspace moved to v${movedOn.version} since this draft started.` : ''}
        </span>
        <div className="row">
          <button type="button" className="button secondary compact" onClick={() => onRestore(item)}>
            {movedOn ? `Compare & rebase onto v${movedOn.version}` : 'Restore private draft'}
          </button>
          <button type="button" className="button secondary compact" onClick={() => onDiscard(item)}>Discard</button>
        </div>
      </div>
    );
  });
}
