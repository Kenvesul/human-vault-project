import type { SourceRecord } from './model.ts';

/** A citation counts as checked only when a named person recorded opening it. */
export function isSourceVerified(source: Pick<SourceRecord, 'verifiedBy' | 'verifiedAt'>): boolean {
  return Boolean(source.verifiedBy?.trim() && source.verifiedAt?.trim());
}

export function accessedLabel(source: Pick<SourceRecord, 'accessedAt'>): string {
  return source.accessedAt ? `Accessed ${source.accessedAt.slice(0, 10)}` : 'Access date not recorded';
}
