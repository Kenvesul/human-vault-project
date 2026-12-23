import type { ClaimRec, ClaimRevision, ForgeState } from '../core/types.ts';

/**
 * Plans how one node or term in the ledger follows new app data. Positions in the app move
 * whenever a step is added or split, and the app's own step ids are derived from positions too,
 * so claims are matched by content: a claim keeps its id while its text stays the same, wherever
 * it moves. Text written by an agent or a person is never changed or withdrawn here.
 */

export interface AppClaim { path: string; kind: string; context: string; text: string | null; unknownReason: string; sourceIds: string[]; origin: string; attributedModel: string; legacy: Record<string, string> }
export interface SyncedClaim { claimId: string; path: string; context: string; set?: { text: string | null; unknownReason: string; sourceIds: string[]; origin: string; attributedModel: string; legacy: Record<string, string> } }
export interface Conflict { claimId: string; subject: string; path: string; reason: string }
export interface SyncPlan { claims: SyncedClaim[]; removed: string[]; add: AppClaim[]; conflicts: Conflict[]; moved: number; revised: number }

const DETACHED = /^detached\[\d+\]\./;
export const isDetached = (path: string) => DETACHED.test(path);

/** The field a path belongs to, without positions: `steps[3].cues.visual` → `steps[].cues.visual`. */
const slotOf = (path: string) => path.replace(DETACHED, '').replace(/\[\d+\]/g, '[]');

/** Text identity. Explicit unknowns are compared by their reason. */
export const contentKey = (c: { text: string | null; unknownReason: string }) => (c.text === null ? `?${c.unknownReason}` : `=${c.text}`);

/** A claim's context without its position, so "Step 2: Dry" and "Step 5: Dry" are the same setting. */
const setting = (context: string) => context.replace(/^(Step|Safety warning|Success criterion) \d+/, '$1').replace(/(\): failure) \d+/, '$1').replace(/^(Substitute for .*) \(\d+\)$/, '$1');

const sameSources = (a: string[], b: string[]) => JSON.stringify([...new Set(a)].sort()) === JSON.stringify([...new Set(b)].sort());

export function planSync(st: ForgeState, subject: string, app: AppClaim[]): SyncPlan {
  const plan: SyncPlan = { claims: [], removed: [], add: [], conflicts: [], moved: 0, revised: 0 };
  const live = (st.bySubject.get(subject) ?? []).map((id) => st.claims.get(id)!).filter((c) => !c.withdrawn);
  const bySystem = (r: ClaimRevision) => st.runs.get(r.by)?.role === 'system';
  const importLed = (c: ClaimRec) => bySystem(c.history[c.history.length - 1]);
  const conflict = (c: ClaimRec, reason: string) => { plan.conflicts.push({ claimId: c.id, subject, path: c.path, reason }); };

  // 1. Pair app claims with ledger claims. Unmoved ones first, so identical texts never swap places.
  const pairs = new Map<AppClaim, ClaimRec>();
  const free = new Set(live);
  const pass = (matches: (a: AppClaim, c: ClaimRec) => boolean) => {
    for (const a of app) {
      if (pairs.has(a)) continue;
      const slot = slotOf(a.path);
      for (const c of free) if (slotOf(c.path) === slot && matches(a, c)) { pairs.set(a, c); free.delete(c); break; }
    }
  };
  pass((a, c) => a.path === c.path && contentKey(a) === contentKey(c) && setting(a.context) === setting(c.context));
  pass((a, c) => contentKey(a) === contentKey(c) && setting(a.context) === setting(c.context));
  pass((a, c) => contentKey(a) === contentKey(c));
  pass((a, c) => c.history.some((h) => contentKey(h) === contentKey(a)));
  // A field that exists once per record (summary, definition, …) stays the same claim when reworded.
  pass((a) => !a.path.includes('['));

  // 2. Follow the app for each pair.
  const paths = new Map<string, { path: string; context: string; set?: SyncedClaim['set'] }>();
  const taken = new Set(app.map((a) => a.path));
  const stepMoves = new Map<string, string>();
  for (const a of app) {
    const c = pairs.get(a);
    if (!c) { plan.add.push(a); continue; }
    if (slotOf(a.path) === 'steps[].instructions') stepMoves.set(c.path.replace(/\.instructions$/, ''), a.path.replace(/\.instructions$/, ''));
    const next: { path: string; context: string; set?: SyncedClaim['set'] } = { path: a.path, context: a.context };
    const newSetting = setting(a.context) !== setting(c.context);
    if (importLed(c)) {
      if (contentKey(a) !== contentKey(c) || newSetting || !sameSources(a.sourceIds, c.sourceIds)) {
        next.set = { text: a.text, unknownReason: a.unknownReason, sourceIds: a.sourceIds, origin: a.origin, attributedModel: a.attributedModel, legacy: a.legacy };
        plan.revised++;
      }
    } else {
      const lastImport = [...c.history].reverse().find(bySystem);
      if (contentKey(a) !== contentKey(c) && !(lastImport && contentKey(a) === contentKey(lastImport) && sameSources(a.sourceIds, lastImport.sourceIds))) conflict(c, 'the app changed this claim after an agent or person revised it');
      else if (newSetting && lastImport) conflict(c, 'the step or field around this revised claim changed in the app');
      if (newSetting) next.context = c.context;
    }
    paths.set(c.id, next);
  }

  // 3. The app no longer has these. Imported text goes; agents' and people's work stays.
  let detached = 0;
  const detachedPath = (path: string) => {
    if (isDetached(path) && !taken.has(path)) return path;
    const field = path.replace(DETACHED, '');
    while (taken.has(`detached[${detached}].${field}`)) detached++;
    return `detached[${detached}].${field}`;
  };
  for (const c of free) {
    if (importLed(c)) { plan.removed.push(c.id); continue; }
    const wasImported = c.history.some(bySystem);
    let path = c.path;
    const step = path.match(/^steps\[\d+\](?=\.)/)?.[0];
    if (wasImported) path = detachedPath(path);
    else if (step && live.some((x) => x.path === `${step}.instructions` && x !== c)) {
      const to = stepMoves.get(step);
      path = to ? to + path.slice(step.length) : detachedPath(path);
    }
    if (taken.has(path)) {
      const list = path.match(/^([^[\]]+)\[\d+\]$/)?.[1];
      if (list) { let i = 0; while (taken.has(`${list}[${i}]`)) i++; path = `${list}[${i}]`; }
      else path = detachedPath(path);
    }
    if (isDetached(path)) conflict(c, wasImported ? 'the app removed a claim that an agent or person had revised' : 'the app no longer has the place this added claim belongs to');
    taken.add(path);
    paths.set(c.id, { path, context: c.context });
  }

  for (const [claimId, next] of paths) {
    const c = st.claims.get(claimId)!;
    if (next.path !== c.path) plan.moved++;
    if (next.path !== c.path || next.context !== c.context || next.set) plan.claims.push({ claimId, ...next });
  }
  return plan;
}
