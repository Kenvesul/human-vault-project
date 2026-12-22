import type { VaultNode } from '../model';

export interface StoredPrivateDraft {
  workspaceId: string;
  creating: boolean;
  baseRevisionId: string | null;
  baseVersion: number | null;
  savedAt: string;
  draft: VaultNode;
}

/** Each open editor writes to its own slot, so one unsaved draft can never replace another. */
export interface PrivateDraft extends StoredPrivateDraft {
  slot: string;
}

/** The unnumbered key held the only draft until December 2026. It reads as a slot with an empty name. */
function privateDraftKey(workspaceId: string, slot = ''): string {
  return `human-vault-private-draft:${workspaceId}${slot && `:${slot}`}`;
}

function parseDraft(raw: string | null, workspaceId: string): StoredPrivateDraft | null {
  try {
    const parsed = JSON.parse(raw ?? 'null') as StoredPrivateDraft | null;
    return parsed && parsed.workspaceId === workspaceId && parsed.draft && typeof parsed.draft.id === 'string' && typeof parsed.savedAt === 'string'
      ? parsed : null;
  } catch {
    return null;
  }
}

/** Every unsaved draft this browser kept for the workspace, newest first. */
export function readStoredPrivateDrafts(workspaceId: string): PrivateDraft[] {
  const single = privateDraftKey(workspaceId);
  const drafts: PrivateDraft[] = [];
  try {
    for (let index = 0; index < window.localStorage.length; index++) {
      const key = window.localStorage.key(index);
      if (key !== single && !key?.startsWith(`${single}:`)) continue;
      const stored = parseDraft(window.localStorage.getItem(key), workspaceId);
      if (stored) drafts.push({ ...stored, slot: key.slice(single.length + 1) });
    }
  } catch { /* Storage may be unavailable. Then no draft was kept either. */ }
  return drafts.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Returns false when the browser refused the write, so the caller can say the draft is not kept. */
export function writeStoredPrivateDraft(data: StoredPrivateDraft, slot: string): boolean {
  try {
    window.localStorage.setItem(privateDraftKey(data.workspaceId, slot), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function removeStoredPrivateDraft(workspaceId: string, slot: string): void {
  try {
    window.localStorage.removeItem(privateDraftKey(workspaceId, slot));
  } catch { /* Nothing could be stored, so nothing is left behind. */ }
}
