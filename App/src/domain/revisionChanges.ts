import type { Claim, MediaRef, VaultNode } from '../model.ts';
import { claimPathLabel } from '../claimLabels.ts';
import { lineageClaims } from './claims.ts';

export interface RevisionChange {
  section: string;
  label: string;
  earlierLabel?: string;
  before: string | null;
  after: string | null;
}

interface Field {
  section: string;
  label: string;
  value: string;
}

function claimSection(path: string): string {
  if (path.startsWith('steps[')) return 'Procedure';
  if (path.startsWith('inputs[')) return 'Inputs';
  if (path.startsWith('outputs[')) return 'Outputs';
  if (path.startsWith('safety[')) return 'Safety';
  if (path.startsWith('successCriteria[')) return 'Success criteria';
  return path === 'summary' ? 'Summary & provenance' : 'Output specification';
}

function claimFields(claim: Claim, stale: boolean) {
  return {
    Text: claim.text ?? 'Unknown',
    'Reason unknown': claim.unknownReason,
    Sources: claim.sourceIds.join('\n'),
    Origin: claim.origin,
    Confidence: claim.confidence,
    Rationale: claim.confidenceRationale,
    Contributor: claim.contributor,
    Model: claim.modelVersion,
    'Accepted by': stale ? `${claim.acceptedBy} (renewal required)` : claim.acceptedBy,
    'Acceptance ID': claim.acceptanceId,
  };
}

/** Compare stored values. Exclude revision bookkeeping and match nested records using the same keys as claim review. */
function fields(node: VaultNode, stale: ReadonlySet<string>) {
  const result = new Map<string, Field>();
  function add(key: string[], section: string, label: string, value: string) {
    result.set(JSON.stringify(key), { section, label, value });
  }
  function media(items: MediaRef[], step?: { id: string; label: string }) {
    items.forEach((item, i) => {
      add(['media', step?.id ?? '', String(i)], 'Media', `${step ? step.label + ' · ' : ''}Media ${i + 1}`,
        `${item.type} · ${item.ref} · ${item.timestampSeconds}s`);
    });
  }
  for (const [name, value] of [
    ['Title', node.title], ['Author', node.author], ['Epoch', node.epoch],
    ['Archive state', node.archived ? 'Archived' : 'Active'], ['Tags', node.tags.join(', ')],
  ]) add([name], name, name, value);

  for (const { key, path, claim } of lineageClaims(node)) {
    const label = claimPathLabel(path);
    const values = claimFields(claim, stale.has(`${node.revisionId}:${path}`));
    for (const [field, value] of Object.entries(values)) {
      if (value || field === 'Text') {
        add(['claim', key, field], claimSection(path), field === 'Text' ? label : label + ' · ' + field, value ?? '');
      }
    }
  }
  for (const kind of ['inputs', 'outputs'] as const) {
    const section = kind === 'inputs' ? 'Inputs' : 'Outputs';
    node[kind].forEach((resource, i) => {
      const key = [kind, resource.glossaryId];
      const label = resource.glossaryId + ' · ';
      add([...key, 'position'], section, label + 'Position', String(i + 1));
      add([...key, 'quantity'], section, label + 'Quantity', resource.quantity);
      add([...key, 'unit'], section, label + 'Unit', resource.unit);
    });
  }
  add(['tools'], 'Tools', 'Tool references', node.tools.join('\n'));
  node.steps.forEach((step, i) => {
    const label = `Step ${i + 1}`;
    add(['step', step.id, 'title'], 'Procedure', label + ' · Title', step.title);
    add(['step', step.id, 'position'], 'Procedure', 'Position · ' + (step.title || step.id), label);
    step.failures.forEach((failure, j) => {
      const location = `${label}, failure ${j + 1}`;
      add(['failure', failure.id, 'position'], 'Procedure', 'Failure position · ' + failure.id, location);
      add(['failure', failure.id, 'severity'], 'Procedure', location + ' · Severity', failure.severity);
    });
    media(step.media, { id: step.id, label });
  });
  for (const dep of node.dependencies) {
    const kind = dep.type === 'prerequisite' ? 'Prerequisite' : 'Improves';
    add(['dependency', dep.nodeId, dep.type], 'Dependencies', `${kind} · ${dep.nodeId}`,
      dep.version === null ? 'Follows latest' : `Pinned to v${dep.version}`);
  }
  media(node.media);
  return result;
}

export function getRevisionChanges(
  earlier: VaultNode, later: VaultNode, stale: ReadonlySet<string> = new Set(),
): RevisionChange[] {
  if (earlier.id !== later.id) throw new Error('Choose two revisions of the same node.');
  const left = fields(earlier, stale);
  const right = fields(later, stale);
  const changes: RevisionChange[] = [];
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(key), b = right.get(key);
    if (a?.value === b?.value) continue;
    const { section, label } = (b ?? a)!;
    changes.push({
      section, label, before: a?.value ?? null, after: b?.value ?? null,
      ...(a && a.label !== label ? { earlierLabel: a.label } : {}),
    });
  }
  // Preserve a pure ordering change without treating every subsequent link as edited after an insertion.
  if (!changes.some(change => change.section === 'Dependencies')) {
    const order = (node: VaultNode) => node.dependencies.map(dep => dep.nodeId + ' · ' + dep.type).join('\n');
    const before = order(earlier), after = order(later);
    if (before !== after) changes.push({ section: 'Dependencies', label: 'Link order', before, after });
  }
  return changes;
}

export interface RevisionDiffEntry {
  section: string;
  summary: string;
}

/** The compact reader summary and the comparison dialog use the same field matching. */
export function getRevisionDiff(previous: VaultNode, current: VaultNode): RevisionDiffEntry[] {
  const groups = new Map<string, string[]>();
  for (const change of getRevisionChanges(previous, current)) {
    const { section, label, before, after } = change;
    const items = groups.get(section) ?? [];
    if (section === label && ['Title', 'Author', 'Epoch', 'Archive state', 'Tags'].includes(section)) {
      items.push(`${before || '(none)'} → ${after || '(none)'}`);
    } else {
      const action = before === null ? 'added' : after === null ? 'removed' : 'edited';
      items.push(`${label} ${action}`);
    }
    groups.set(section, items);
  }
  return [...groups].map(([section, items]) => ({
    section, summary: items.length <= 2 ? items.join(' · ') : `${items.length} fields changed`,
  }));
}
