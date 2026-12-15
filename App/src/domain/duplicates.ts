import type { Vault } from '../model.ts';
import { latestNodes, latestGlossary } from './revisions.ts';

export interface DuplicateCandidate {
  kind: 'node' | 'glossary';
  leftId: string;
  leftName: string;
  rightId: string;
  rightName: string;
  similarity: number;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((token) => token.length > 2),
  );
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (!left.size || !right.size) return 0;
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  let intersection = 0;
  for (const token of small) if (large.has(token)) intersection++;
  return intersection / (left.size + right.size - intersection);
}

/** Deterministic near-duplicate detection across active nodes and glossary terms (pre-tokenized). */
export function detectNearDuplicates(vault: Vault, threshold = 0.5): DuplicateCandidate[] {
  const results: DuplicateCandidate[] = [];
  const activeNodes = latestNodes(vault);
  const nodeTokens = activeNodes.map((n) => tokenize(`${n.title} ${n.summary.text ?? ''}`));
  for (let i = 0; i < activeNodes.length; i++) {
    const leftTokens = nodeTokens[i];
    if (!leftTokens.size) continue;
    for (let j = i + 1; j < activeNodes.length; j++) {
      const rightTokens = nodeTokens[j];
      if (!rightTokens.size) continue;
      if (
        threshold > 0 &&
        Math.min(leftTokens.size, rightTokens.size) < threshold * Math.max(leftTokens.size, rightTokens.size)
      )
        continue;
      const similarity = jaccard(leftTokens, rightTokens);
      if (similarity >= threshold)
        results.push({
          kind: 'node',
          leftId: activeNodes[i].id,
          leftName: activeNodes[i].title,
          rightId: activeNodes[j].id,
          rightName: activeNodes[j].title,
          similarity: Math.round(similarity * 100) / 100,
        });
    }
  }
  const activeTerms = latestGlossary(vault);
  const termNames = activeTerms.map(
    (t) => new Set([t.name, ...t.aliases].map((s) => s.toLowerCase().trim()).filter(Boolean)),
  );
  const termTokens = activeTerms.map((t) => tokenize([t.name, ...t.aliases].join(' ')));
  for (let i = 0; i < activeTerms.length; i++) {
    const leftNames = termNames[i];
    const leftTokens = termTokens[i];
    for (let j = i + 1; j < activeTerms.length; j++) {
      const rightNames = termNames[j];
      let exactOverlap = false;
      for (const name of leftNames)
        if (rightNames.has(name)) {
          exactOverlap = true;
          break;
        }
      const rightTokens = termTokens[j];
      if (
        !exactOverlap &&
        (!leftTokens.size ||
          !rightTokens.size ||
          (threshold > 0 &&
            Math.min(leftTokens.size, rightTokens.size) < threshold * Math.max(leftTokens.size, rightTokens.size)))
      )
        continue;
      const similarity = exactOverlap ? 1 : jaccard(leftTokens, rightTokens);
      if (similarity >= threshold)
        results.push({
          kind: 'glossary',
          leftId: activeTerms[i].id,
          leftName: activeTerms[i].name,
          rightId: activeTerms[j].id,
          rightName: activeTerms[j].name,
          similarity: Math.round(similarity * 100) / 100,
        });
    }
  }
  return results.sort((a, b) => b.similarity - a.similarity);
}
