import { NODE_ID } from './domain/revisions.ts';

/** A link to one record, e.g. #/node/PA000002, or #/node/PA000002/v3 for one version. */
export interface NodeRoute { id: string; version: number | null }

const NODE_ROUTE = /^#\/node\/([^/]+)(?:\/v(\d+))?$/;

export function parseNodeRoute(hash: string): NodeRoute | null {
  const match = NODE_ROUTE.exec(decodeURIComponent(hash));
  if (!match || !NODE_ID.test(match[1])) return null;
  const version = match[2] ? Number(match[2]) : null;
  return { id: match[1], version: version && version > 0 ? version : null };
}

export const nodeRoute = (id: string, version: number | null = null) => `#/node/${id}${version ? `/v${version}` : ''}`;

/** The plain app address. Other fragments, such as #main-content from the skip link, are not routes. */
export const isHomeRoute = (hash: string) => hash === '' || hash === '#' || hash === '#/';

export function nodeLink(id: string, version: number | null = null) {
  return `${window.location.origin}${window.location.pathname}${window.location.search}${nodeRoute(id, version)}`;
}
