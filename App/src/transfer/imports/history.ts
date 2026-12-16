import type { GlossaryEntry, SourceRecord, TaxonomyProposal, Vault, VaultNode } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import { remapNodeSources, remapGlossarySources } from './remapSources.ts';

export type VersionedRecord = VaultNode | GlossaryEntry | TaxonomyProposal;
export type VersionedKind = 'node' | 'glossary' | 'taxonomy-proposal';

interface Collision<T> {
  incoming: T;
  local: T;
  key: string;
  branch: boolean;
}

export interface VersionHistory<T> {
  localByVersion: Map<string, T>;
  latestById: Map<string, T>;
  incomingById: Map<string, T[]>;
  identicalByRev: Map<string, T>;
  collisionByRev: Map<string, Collision<T>>;
}

function stripConflictNote(note: string): string {
  return note.replace(/\s*(?:·\s*)?\[(?:Adopted from import conflict on v\d+ as v\d+|Bound pinned dependency .*?)\]/g, '').trim();
}

function normalizedSourceMatch(existing: SourceRecord, incoming: SourceRecord): boolean {
  return sameRecord({ ...existing, id: '' }, { ...incoming, id: '' });
}

function comparableContent(record: VersionedRecord) {
  const copy = { ...record, revisionId: '', version: 0, createdAt: '' };
  if ('changeNote' in copy) copy.changeNote = stripConflictNote(copy.changeNote);
  else copy.reviewNote = stripConflictNote(copy.reviewNote);
  return copy;
}

function isAdoptionCandidate(candidate: VersionedRecord, incoming: VersionedRecord, local: VersionedRecord) {
  // The same version counts too: a new record whose citations were redirected to an
  // adopted source copy was written at its own version under a fresh revision ID.
  if (local.id === incoming.id) return candidate.version >= local.version;

  // A reused revision ID can belong to another history. Its version gives no lower bound here.
  const note = 'changeNote' in candidate ? candidate.changeNote : candidate.reviewNote;
  return note.includes(appendConflictNote('', incoming.version, candidate.version));
}

function groupById<T extends VersionedRecord>(records: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const group = groups.get(record.id);
    if (group) group.push(record);
    else groups.set(record.id, [record]);
  }
  return groups;
}

/** Match each incoming revision once, including copies adopted on a previous import. */
function compareHistory<T extends VersionedRecord>(
  kind: VersionedKind,
  current: T[],
  incoming: T[],
  remapSources: (record: T) => T,
): VersionHistory<T> {
  const localByRev = new Map(current.map(r => [r.revisionId, r]));
  const localByVersion = new Map(current.map(r => [`${r.id}@${r.version}`, r]));
  const localById = groupById(current);
  const latestById = new Map<string, T>();
  for (const record of current) {
    if ((latestById.get(record.id)?.version ?? 0) < record.version) latestById.set(record.id, record);
  }

  const incomingById = groupById(incoming);
  for (const records of incomingById.values()) records.sort((a, b) => a.version - b.version);
  const identicalByRev = new Map<string, T>();
  const collisionByRev = new Map<string, Collision<T>>();
  for (const record of incoming) {
    const { id, version, revisionId } = record;
    const sameRevision = localByRev.get(revisionId);
    const local = sameRevision ?? localByVersion.get(`${id}@${version}`);
    if (!local) continue;
    if (sameRevision && sameRecord(local, record)) {
      identicalByRev.set(revisionId, local);
      continue;
    }
    const candidates = localById.get(id)?.filter(r => isAdoptionCandidate(r, record, local)) ?? [];
    const expected = candidates.length ? comparableContent(remapSources(record)) : undefined;
    const adopted = candidates.find(candidate => sameRecord(comparableContent(candidate), expected));
    if (adopted) {
      identicalByRev.set(revisionId, adopted);
      continue;
    }
    const key = sameRevision
      ? `${kind}-rev:${revisionId}`
      : `${kind}-branch:${id}@${version}:${revisionId}`;
    collisionByRev.set(revisionId, { incoming: record, local, key, branch: !sameRevision });
  }
  return { localByVersion, latestById, incomingById, identicalByRev, collisionByRev };
}

export function compareVaults(current: Vault, incoming: Vault) {
  const alreadyCopiedSources = new Map<string, string>();
  const existingSources = new Map(current.sources.map(s => [s.id, s]));
  for (const src of incoming.sources) {
    const existing = existingSources.get(src.id);
    if (!existing || sameRecord(existing, src)) continue;
    const matchCopy = current.sources.find(c => c.id !== src.id && normalizedSourceMatch(c, src));
    if (matchCopy) alreadyCopiedSources.set(src.id, matchCopy.id);
  }
  return {
    alreadyCopiedSources,
    existingSources,
    existingReviews: new Map(current.reviews.map(review => [review.id, review])),
    nodeIdByRev: new Map([...incoming.nodes, ...current.nodes].map(node => [node.revisionId, node.id])),
    nodes: compareHistory('node', current.nodes, incoming.nodes, n => remapNodeSources(n, alreadyCopiedSources).record),
    glossary: compareHistory('glossary', current.glossary, incoming.glossary, g => remapGlossarySources(g, alreadyCopiedSources).record),
    taxonomy: compareHistory('taxonomy-proposal', current.taxonomyProposals ?? [], incoming.taxonomyProposals ?? [], t => t),
  };
}

export type Comparison = ReturnType<typeof compareVaults>;

export function nextTimestampIso(incomingIso: string, previousMaxMs: number): string {
  const incomingMs = Date.parse(incomingIso);
  const floorMs = Number.isFinite(previousMaxMs) ? previousMaxMs : 0;
  const safeMs = Math.max(Date.now(), Number.isFinite(incomingMs) ? incomingMs : 0, floorMs > 0 ? floorMs + 1 : 0);
  return new Date(safeMs).toISOString();
}

export function appendConflictNote(existingNote: string, originalVersion: number, nextVersion: number): string {
  const suffix = `[Adopted from import conflict on v${originalVersion} as v${nextVersion}]`;
  return existingNote.trim() ? `${existingNote.trim()} · ${suffix}` : suffix;
}

export function appendRebindNote(existingNote: string, detail: string): string {
  const suffix = `[${detail}]`;
  return existingNote.trim() ? `${existingNote.trim()} · ${suffix}` : suffix;
}
