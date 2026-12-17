import { getAuditSummary, getPendingReviewItems, detectNearDuplicates } from '../../domain.ts';
import { assessRecordedEvidence } from '../../domain/evidence.ts';
import type { Vault } from '../../model.ts';
import { indexSourceChecks, sourceStatus } from '../../sourceStatus.ts';
import type { CurationQueueViewState } from './types.ts';

type Scope = CurationQueueViewState['scope'];
type Task = 'node-ai' | 'glossary-ai' | 'terms' | 'taxonomy';

export const queueLabels: Record<Scope, string> = {
  all: 'All tasks',
  'node-ai': 'Node AI',
  'glossary-ai': 'Glossary AI',
  terms: 'Terms',
  taxonomy: 'Taxonomy',
  sources: 'Source checks',
  duplicates: 'Duplicates',
  warnings: 'Workspace audit',
};

type RecordTarget = { id: string; title: string; kind: 'node' | 'glossary' | 'source' };
export interface ReviewRow {
  scope: Exclude<Scope, 'all'>;
  id: string;
  title: string;
  detail: string;
  target?: RecordTarget;
  related?: RecordTarget;
  count: number;
  priority: number;
  keywords: string;
}

const isTask = (scope: Scope): scope is Task =>
  scope === 'node-ai' || scope === 'glossary-ai' || scope === 'terms' || scope === 'taxonomy';

function record(scope: ReviewRow['scope'], target: RecordTarget, detail: string, keywords = ''): ReviewRow {
  return {
    scope, id: target.id, title: target.title, target, detail, count: 1, priority: 0, keywords,
  };
}

/** The sidebar counts decisions. The dashboard groups those decisions by record and work type. */
export function reviewDashboard(vault: Vault) {
  const assessment = assessRecordedEvidence(vault);
  const audit = getAuditSummary(vault, assessment);
  const queue = getPendingReviewItems(vault, assessment.staleSet);
  const grouped = new Map<string, ReviewRow>();
  for (const item of queue.aiClaims) {
    const kind = item.entityType;
    const key = kind + ':' + item.entityId;
    const existing = grouped.get(key);
    const row = existing ?? record(kind === 'node' ? 'node-ai' : 'glossary-ai',
      { kind, id: item.entityId, title: item.entityTitle }, '');
    if (existing) row.count++;
    if (item.staleAcceptance) row.priority++;
    row.keywords += ' ' + item.claimPath + ' ' + item.claim.sourceIds.join(' ');
    row.detail = `${row.count} claim${row.count === 1 ? '' : 's'}`;
    if (!existing) grouped.set(key, row);
  }
  const rows = [...grouped.values()];
  for (const term of queue.proposedGlossary) {
    rows.push(record('terms', { kind: 'glossary', id: term.id, title: term.name }, term.category, term.aliases.join(' ')));
  }
  for (const proposal of queue.proposedTaxonomy) {
    rows.push(record('taxonomy', { kind: 'glossary', id: proposal.id, title: proposal.value },
      [proposal.kind, proposal.branch].filter(Boolean).join(' · ')));
  }
  const checks = indexSourceChecks(vault.sourceChecks);
  let checked = 0, flagged = 0;
  for (const source of vault.sources) {
    const status = sourceStatus(source, checks.get(source.id));
    if (status === 'matched') { checked++; continue; }
    const row = record('sources', { kind: 'source', id: source.id, title: source.title },
      status === 'mismatch' ? 'Needs attention' : 'To check', [source.authors, source.locator, source.url].join(' '));
    if (status === 'mismatch') { row.priority = 1; flagged++; }
    rows.push(row);
  }
  for (const pair of detectNearDuplicates(vault)) {
    const row = record('duplicates', { kind: pair.kind, id: pair.leftId, title: pair.leftName },
      `${Math.round(pair.similarity * 100)}% overlap`, pair.rightId + ' ' + pair.rightName);
    row.related = { kind: pair.kind, id: pair.rightId, title: pair.rightName };
    rows.push(row);
  }
  for (const item of assessment.diagnostics) {
    if (item.severity !== 'error' && item.path.startsWith('nodes[')) continue;
    rows.push({
      scope: 'warnings', id: item.path, title: item.message, detail: item.severity,
      count: 1, priority: item.severity === 'error' ? 1 : 0, keywords: '',
    });
  }
  const counts = { all: 0, 'node-ai': 0, 'glossary-ai': 0, terms: 0, taxonomy: 0, sources: 0, duplicates: 0, warnings: 0 };
  for (const row of rows) {
    counts[row.scope] += row.count;
    if (isTask(row.scope)) counts.all += row.count;
    row.keywords = [row.id, row.title, row.detail, row.keywords].join(' ').toLowerCase();
  }
  return { audit, counts, rows, checked, flagged };
}

export function reviewPage(rows: readonly ReviewRow[], state: CurationQueueViewState) {
  const query = state.query.trim().toLowerCase();
  const matching = rows.filter(row =>
    (state.scope === 'all' ? isTask(row.scope) : row.scope === state.scope) && row.keywords.includes(query));
  matching.sort((a, b) => {
    if (state.sort === 'title') return a.title.localeCompare(b.title);
    if (state.sort === 'most') return b.count - a.count;
    if (state.sort === 'fewest') return a.count - b.count;
    return b.priority - a.priority;
  });
  const size = 20;
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const page = Math.max(1, Math.min(pages, state.page));
  const start = (page - 1) * size;
  return {
    items: matching.slice(start, start + size), start, page, pages, total: matching.length,
    tasks: matching.reduce((sum, item) => sum + item.count, 0),
  };
}
