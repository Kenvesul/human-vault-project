import { latestGlossary, latestNodes } from '../../domain.ts';
import { claimsOf } from '../../domain/claims.ts';
import type { Vault } from '../../model.ts';

export interface SourceUse {
  kind: 'node' | 'term';
  id: string;
  title: string;
  archived: boolean;
  count: number;
}

/** Count claim links once per latest record, including archived records for traceability. */
export function sourceUsage(vault: Vault) {
  const uses = new Map<string, SourceUse[]>();
  for (const record of [...latestNodes(vault, true), ...latestGlossary(vault, true)]) {
    const links = new Map<string, number>();
    for (const [, claim] of claimsOf(record)) {
      for (const id of claim.sourceIds) links.set(id, (links.get(id) ?? 0) + 1);
    }
    for (const [id, count] of links) {
      const usage: SourceUse = {
        kind: 'title' in record ? 'node' : 'term',
        id: record.id, title: 'title' in record ? record.title : record.name,
        archived: record.archived, count,
      };
      const entries = uses.get(id);
      if (entries) entries.push(usage);
      else uses.set(id, [usage]);
    }
  }
  return uses;
}
