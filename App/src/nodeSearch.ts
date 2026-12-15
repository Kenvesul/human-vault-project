import { MAJORS, type VaultNode } from './model.ts';

type SearchRecord = Pick<VaultNode, 'id' | 'title' | 'tags' | 'epoch'> & Partial<Pick<VaultNode, 'summary'>>;

// Build once per collection. Query tokens may match different fields, in any order.
export function indexNodes<T extends SearchRecord>(nodes: T[]) {
  return nodes.map(node => ({
    node,
    text: [node.id, node.title, MAJORS[node.id[0] as keyof typeof MAJORS], node.epoch,
      ...node.tags, node.summary?.text].join(' ').toLowerCase(),
  }));
}

export function searchNodes<T>(index: { node: T; text: string }[], query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return index.filter(({ text }) => terms.every(term => text.includes(term))).map(({ node }) => node);
}
