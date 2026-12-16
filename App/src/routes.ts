import { NODE_ID, nodeSerial, resolveNodeRevision } from './domain/revisions.ts';
import type { Vault, VaultNode } from './model.ts';

/** A link to one record, e.g. #/node/PA000002, or #/node/PA000002/v3 for one version. */
export interface NodeRoute { id: string; version: number | null }

const NODE_ROUTE = /^#\/node\/([^/]+)(?:\/v([1-9]\d*))?$/;

export function parseNodeRoute(hash: string): NodeRoute | null {
  let decoded: string;
  try { decoded = decodeURIComponent(hash); } catch { return null; }
  const match = NODE_ROUTE.exec(decoded);
  if (!match || !NODE_ID.test(match[1]) || !nodeSerial(match[1])) return null;
  const version = match[2] ? Number(match[2]) : null;
  if (version !== null && !Number.isSafeInteger(version)) return null;
  return { id: match[1], version };
}

export type PendingNodeLink =
  | { kind: 'offer'; route: NodeRoute; title: string }
  | { kind: 'missing'; route: NodeRoute; latest?: number }
  | { kind: 'invalid' };

export type Destination = PendingNodeLink | { kind: 'open'; route: NodeRoute } | { kind: 'home' };

/** Only an unversioned link may follow a move. A missing pin must never fall back to latest. */
export function resolveNodeLink(
  link: NodeRoute,
  vault: Vault,
  records: Pick<VaultNode, 'id' | 'title' | 'version'>[],
  aliases: { legacyId: string; canonicalId: string }[],
): Destination {
  let { id } = link;
  const { version } = link;
  const local = resolveNodeRevision(vault, id, null);
  if (version === null && (!local || local.archived)) {
    const move = vault.legacyAliases?.find(alias => alias.kind === 'node' && alias.legacyId === id)
      ?? aliases.find(alias => alias.legacyId === id);
    if (move) id = move.canonicalId;
  }
  const latest = id === link.id ? local : resolveNodeRevision(vault, id, null);
  const route = { id, version };
  if (latest) {
    if (version !== null && !resolveNodeRevision(vault, id, version)) return { kind: 'missing', route, latest: latest.version };
    // A moved record's archived head needs a pin too, or a reload would follow the move.
    if (latest.archived && version === null) route.version = latest.version;
    return { kind: 'open', route };
  }
  const reference = records.find(node => node.id === id);
  // The release validator requires consecutive versions starting at 1.
  if (reference && (version === null || version <= reference.version)) {
    return { kind: 'offer', route, title: reference.title };
  }
  return { kind: 'missing', route };
}

export const nodeRoute = (id: string, version: number | null = null) => `#/node/${id}${version ? `/v${version}` : ''}`;

/** The plain app address. Other fragments, such as #main-content from the skip link, are not routes. */
export const isHomeRoute = (hash: string) => hash === '' || hash === '#' || hash === '#/';

export function nodeLink(id: string, version: number | null = null) {
  return `${window.location.origin}${window.location.pathname}${window.location.search}${nodeRoute(id, version)}`;
}
