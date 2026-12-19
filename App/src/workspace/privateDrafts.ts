import type { VaultNode } from '../model';

export interface StoredPrivateDraft {
  workspaceId: string;
  creating: boolean;
  baseRevisionId: string | null;
  baseVersion: number | null;
  savedAt: string;
  draft: VaultNode;
}

function privateDraftKey(workspaceId: string): string {
  return `human-vault-private-draft:${workspaceId}`;
}

export function readStoredPrivateDraft(workspaceId: string): StoredPrivateDraft | null {
  try {
    const raw = window.localStorage.getItem(privateDraftKey(workspaceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPrivateDraft;
    if (parsed && parsed.workspaceId === workspaceId && parsed.draft && typeof parsed.draft.id === 'string' && typeof parsed.savedAt === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refused the write, so the caller can say the draft is not kept. */
export function writeStoredPrivateDraft(data: StoredPrivateDraft | null, workspaceId: string): boolean {
  try {
    if (!data) window.localStorage.removeItem(privateDraftKey(workspaceId));
    else window.localStorage.setItem(privateDraftKey(workspaceId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
