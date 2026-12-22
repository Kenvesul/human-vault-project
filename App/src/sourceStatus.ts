import type { SourceCheck, SourceRecord } from './model.ts';

/** A citation counts as checked only when a named person recorded opening it. */
export function isSourceVerified(source: Pick<SourceRecord, 'verifiedBy' | 'verifiedAt'>): boolean {
  return Boolean(source.verifiedBy?.trim() && source.verifiedAt?.trim());
}

export function accessedLabel(source: Pick<SourceRecord, 'accessedAt'>): string {
  return source.accessedAt ? `Accessed ${source.accessedAt.slice(0, 10)}` : 'Access date not recorded';
}

export function hasDoiOrIsbn(source: Pick<SourceRecord, 'url' | 'locator'>): boolean {
  return /\b10\.\d{4,9}\/|ISBN/i.test(`${source.url} ${source.locator}`);
}

export function indexSourceChecks(checks: readonly SourceCheck[] = []) {
  const index = new Map<string, SourceCheck[]>();
  for (const check of checks) {
    const history = index.get(check.sourceId);
    if (history) history.push(check);
    else index.set(check.sourceId, [check]);
  }
  for (const history of index.values()) history.sort((a, b) => b.checkedOn.localeCompare(a.checkedOn));
  return index;
}

export type SourceStatus = 'unchecked' | 'matched' | 'mismatch';

/** Any discrepancy stays visible on the original citation, even after a positive recheck. */
export function sourceStatus(source: SourceRecord, history: readonly SourceCheck[] = []): SourceStatus {
  if (history.some(check => check.outcome === 'mismatch')) return 'mismatch';
  return history.length || isSourceVerified(source) ? 'matched' : 'unchecked';
}
