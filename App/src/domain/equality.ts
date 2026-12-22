import type { Vault } from '../model.ts';

// Record identity must not depend on JSON object property insertion order or omitted undefined optional keys.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .filter((key) => object[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(object[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

export function sameRecord(left: unknown, right: unknown): boolean {
  return canonical(left) === canonical(right);
}

export function vaultsSemanticallyEqual(left: Vault, right: Vault): boolean {
  return (
    sameRecord(left.nodes, right.nodes) &&
    sameRecord(left.glossary, right.glossary) &&
    sameRecord(left.sources, right.sources) &&
    sameRecord(left.sourceChecks ?? [], right.sourceChecks ?? []) &&
    sameRecord(left.reviews, right.reviews) &&
    sameRecord(left.positions, right.positions) &&
    sameRecord(left.taxonomyProposals ?? [], right.taxonomyProposals ?? []) &&
    sameRecord(left.legacyAliases ?? [], right.legacyAliases ?? [])
  );
}
