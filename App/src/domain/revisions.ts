import type { GlossaryEntry, TaxonomyProposal, Vault, VaultNode } from '../model.ts';
import { emptyClaim } from './claims.ts';

export const NODE_ID = /^[PAFMCES][A-Z](?:\d{6}|[A-Z]\d{5})$/;
export const GLOSSARY_ID = /^G-\d{5,}$/;

export const now = () => new Date().toISOString();
export const uniqueId = () => crypto.randomUUID();

export function nodeSerial(id: string): number {
  const suffix = id.slice(2);
  return /^\d{6}$/.test(suffix)
    ? Number(suffix)
    : 1_000_000 + (suffix.charCodeAt(0) - 65) * 100_000 + Number(suffix.slice(1));
}

export function nextNodeId(nodes: VaultNode[], prefix = 'PA'): string {
  if (!/^[PAFMCES][A-Z]$/.test(prefix)) throw new Error('Choose a valid two-letter node prefix.');
  let next = 1;
  for (const node of nodes)
    if (NODE_ID.test(node.id) && node.id.startsWith(prefix)) next = Math.max(next, nodeSerial(node.id) + 1);
  if (next > 3_599_999) throw new Error(`Node prefix ${prefix} has no remaining identifiers.`);
  if (next < 1_000_000) return prefix + String(next).padStart(6, '0');
  const overflow = next - 1_000_000;
  return (
    prefix + String.fromCharCode(65 + Math.floor(overflow / 100_000)) + String(overflow % 100_000).padStart(5, '0')
  );
}

function latest<T extends { id: string; version: number }>(records: T[]): T[] {
  const entries = new Map<string, T>();
  for (const record of records)
    if (!entries.has(record.id) || entries.get(record.id)!.version < record.version) entries.set(record.id, record);
  return [...entries.values()];
}

export function latestNodes(vault: Vault, includeArchived = false): VaultNode[] {
  return latest(vault.nodes).filter((node) => includeArchived || !node.archived);
}

export function latestGlossary(vault: Vault, includeRejected = false): GlossaryEntry[] {
  return latest(vault.glossary).filter((entry) => includeRejected || (!entry.archived && entry.state !== 'rejected'));
}

export function latestTaxonomyProposals(vault: Vault): TaxonomyProposal[] {
  return latest(vault.taxonomyProposals ?? []);
}

export function resolveNodeRevision(vault: Vault, nodeId: string, version: number | null): VaultNode | undefined {
  if (version === null) {
    let latestMatch: VaultNode | undefined;
    for (const node of vault.nodes) {
      if (node.id === nodeId && (!latestMatch || node.version > latestMatch.version)) latestMatch = node;
    }
    return latestMatch;
  }
  return vault.nodes.find((node) => node.id === nodeId && node.version === version);
}

/** Group copies of the arrays so sorting histories never reorders a workspace. */
export function historiesById<T extends { id: string; version: number }>(records: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const entry of records) {
    const group = groups.get(entry.id);
    if (group) group.push(entry);
    else groups.set(entry.id, [entry]);
  }
  for (const history of groups.values()) history.sort((a, b) => a.version - b.version);
  return groups;
}

/** Resolve floating references to the newest revision and pins to their exact version. */
export function indexNodes(vault: Vault) {
  const latestById = new Map(latestNodes(vault, true).map((node) => [node.id, node]));
  const byVersion = new Map(vault.nodes.map((node) => [`${node.id}@${node.version}`, node]));
  const resolve = (nodeId: string, version: number | null) =>
    version === null ? latestById.get(nodeId) : byVersion.get(`${nodeId}@${version}`);
  return { latestById, resolve };
}

export function createNode(vault: Vault, prefix = 'PA'): VaultNode {
  return {
    id: nextNodeId(vault.nodes, prefix),
    revisionId: uniqueId(),
    version: 1,
    title: '',
    epoch: 'Paleolithic',
    tags: [],
    summary: emptyClaim(),
    inputs: [],
    outputs: [],
    tools: [],
    steps: [],
    safety: [],
    successCriteria: [],
    outputSpecification: emptyClaim(),
    dependencies: [],
    media: [],
    author: '',
    archived: false,
    createdAt: now(),
    changeNote: 'Initial draft',
  };
}

export function reviseNode(node: VaultNode, changeNote = ''): VaultNode {
  return {
    ...structuredClone(node),
    revisionId: uniqueId(),
    version: node.version + 1,
    createdAt: now(),
    changeNote,
  };
}

export interface RevisionDiffEntry {
  section: string;
  summary: string;
}

export function getRevisionDiff(previous: VaultNode, current: VaultNode): RevisionDiffEntry[] {
  const diffs: RevisionDiffEntry[] = [];
  if (previous.title !== current.title)
    diffs.push({ section: 'Title', summary: `"${previous.title}" → "${current.title}"` });
  if (previous.epoch !== current.epoch)
    diffs.push({ section: 'Epoch', summary: `${previous.epoch} → ${current.epoch}` });
  if (previous.author !== current.author)
    diffs.push({ section: 'Author', summary: `${previous.author || '(none)'} → ${current.author || '(none)'}` });
  if (previous.archived !== current.archived)
    diffs.push({
      section: 'Archive state',
      summary: current.archived ? 'Archived' : 'Restored to active collection',
    });
  if (JSON.stringify(previous.tags) !== JSON.stringify(current.tags)) {
    const added = current.tags.filter((t) => !previous.tags.includes(t));
    const removed = previous.tags.filter((t) => !current.tags.includes(t));
    diffs.push({
      section: 'Tags',
      summary:
        [added.length ? `+${added.join(', ')}` : '', removed.length ? `-${removed.join(', ')}` : '']
          .filter(Boolean)
          .join(' · ') || 'Reordered',
    });
  }
  if (JSON.stringify(previous.summary) !== JSON.stringify(current.summary))
    diffs.push({
      section: 'Summary & provenance',
      summary:
        previous.summary.text !== current.summary.text
          ? 'Summary text changed'
          : 'Summary provenance or acceptance updated',
    });
  if (JSON.stringify(previous.inputs) !== JSON.stringify(current.inputs))
    diffs.push({ section: 'Inputs', summary: `${previous.inputs.length} → ${current.inputs.length} input records` });
  if (JSON.stringify(previous.outputs) !== JSON.stringify(current.outputs))
    diffs.push({
      section: 'Outputs',
      summary: `${previous.outputs.length} → ${current.outputs.length} output records`,
    });
  if (JSON.stringify(previous.tools) !== JSON.stringify(current.tools))
    diffs.push({ section: 'Tools', summary: `${previous.tools.length} → ${current.tools.length} tool references` });
  if (JSON.stringify(previous.outputSpecification) !== JSON.stringify(current.outputSpecification))
    diffs.push({ section: 'Output specification', summary: 'Specification or provenance updated' });
  if (JSON.stringify(previous.steps) !== JSON.stringify(current.steps)) {
    const prevIds = new Set(previous.steps.map((s) => s.id));
    const currIds = new Set(current.steps.map((s) => s.id));
    const added = current.steps.filter((s) => !prevIds.has(s.id)).length;
    const removed = previous.steps.filter((s) => !currIds.has(s.id)).length;
    const modified = current.steps.filter(
      (s) => prevIds.has(s.id) && JSON.stringify(s) !== JSON.stringify(previous.steps.find((p) => p.id === s.id)),
    ).length;
    diffs.push({
      section: 'Procedure',
      summary: [
        `${current.steps.length} steps`,
        added ? `+${added} added` : '',
        removed ? `-${removed} removed` : '',
        modified ? `${modified} modified` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    });
  }
  if (JSON.stringify(previous.safety) !== JSON.stringify(current.safety))
    diffs.push({ section: 'Safety', summary: `${previous.safety.length} → ${current.safety.length} safety claims` });
  if (JSON.stringify(previous.successCriteria) !== JSON.stringify(current.successCriteria))
    diffs.push({
      section: 'Success criteria',
      summary: `${previous.successCriteria.length} → ${current.successCriteria.length} criteria`,
    });
  if (JSON.stringify(previous.dependencies) !== JSON.stringify(current.dependencies))
    diffs.push({
      section: 'Dependencies',
      summary: `${previous.dependencies.length} → ${current.dependencies.length} links`,
    });
  if (JSON.stringify(previous.media) !== JSON.stringify(current.media))
    diffs.push({ section: 'Media', summary: `${previous.media.length} → ${current.media.length} media references` });
  return diffs;
}

export function formatCitation(node: VaultNode, backupFilename?: string): string {
  const suffix = backupFilename ? `, ${backupFilename}` : '';
  return `Human Vault: ${node.id} ("${node.title || 'Untitled'}"), version ${node.version}, revisionId ${node.revisionId}${suffix}`;
}
