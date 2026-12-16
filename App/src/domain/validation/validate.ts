import type { Diagnostic, Vault, VaultNode } from '../../model.ts';
import { claimsOf } from '../claims.ts';
import { shapeDiagnostics } from './shape.ts';
import { indexContent, claimDiagnostics } from './content.ts';
import { checkRevisionHistories, checkTaxonomyHistory } from './history.ts';
import { checkNodeGraph } from './graph.ts';
import { checkReviews } from './reviews.ts';
import type { ProvenancePolicy } from './provenance.ts';

export interface ValidationOptions {
  /** `reference` turns the AI provenance rules into errors for release data. Defaults to `workspace`. */
  policy?: ProvenancePolicy;
}

function checkAliases(vault: Vault, diagnostics: Diagnostic[]) {
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const warning = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  if (vault.legacyAliases?.length) {
    const aliasKeys = new Set<string>();
    const byLegacyKey = new Map<string, Set<string>>();
    const allNodeIds = new Set(vault.nodes.map((n) => n.id));
    const allGlossaryIds = new Set(vault.glossary.map((g) => g.id));
    vault.legacyAliases.forEach((alias, index) => {
      const key = `${alias.kind}:${alias.legacyId}->${alias.canonicalId}`;
      if (aliasKeys.has(key)) error(`legacyAliases[${index}]`, 'Legacy alias mappings must be unique.');
      aliasKeys.add(key);
      const legKey = `${alias.kind}:${alias.legacyId}`;
      const targets = byLegacyKey.get(legKey) ?? new Set<string>();
      targets.add(alias.canonicalId);
      byLegacyKey.set(legKey, targets);
      const validTarget =
        alias.kind === 'node' ? allNodeIds.has(alias.canonicalId) : allGlossaryIds.has(alias.canonicalId);
      if (!validTarget)
        warning(
          `legacyAliases[${index}]`,
          `Legacy alias target ${alias.canonicalId} (${alias.kind}) is absent from this workspace.`,
        );
    });
    for (const [legKey, targets] of byLegacyKey) {
      if (targets.size > 1)
        warning(
          'legacyAliases',
          `Legacy identifier ${legKey} maps ambiguously to multiple targets: ${[...targets].join(', ')}.`,
        );
    }
  }
}

function semanticDiagnostics(vault: Vault, staleSet: Set<string>, policy: ProvenancePolicy): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const warning = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  const seen = checkRevisionHistories(vault, diagnostics, staleSet);
  for (const [collection, records] of [
    ['sources', vault.sources],
    ['reviews', vault.reviews],
  ] as const) {
    const ids = new Set<string>();
    records.forEach((item, index) => {
      if (ids.has(item.id)) error(`${collection}[${index}].id`, 'Identifiers must be unique within this collection.');
      ids.add(item.id);
    });
  }
  vault.sources.forEach((source, index) => {
    const counterparts = source.counterpartOf ?? [];
    counterparts.forEach((id, position) => {
      const at = `sources[${index}].counterpartOf[${position}]`;
      if (id === source.id) error(at, 'A source cannot be its own counterpart.');
      else if (!vault.sources.some(other => other.id === id)) error(at, `Source ${id} does not exist.`);
    });
    if (new Set(counterparts).size !== counterparts.length)
      error(`sources[${index}].counterpartOf`, 'Counterpart references must be unique.');
  });
  const content = indexContent(vault, policy);
  const { latestNodeMap, nodeRevisionMap } = checkNodeGraph(vault, content, diagnostics, staleSet);
  vault.glossary.forEach((entry, index) => {
    for (const [path, claim] of claimsOf(entry)) {
      const stale = staleSet.has(`${entry.revisionId}:${path}`);
      diagnostics.push(...claimDiagnostics(claim, content, `glossary[${index}].${path}`, true, stale));
    }
    if (!entry.name.trim()) warning(`glossary[${index}].name`, 'Name this glossary term.');
    if (entry.state === 'accepted' && !entry.reviewedBy.trim())
      warning(`glossary[${index}].reviewedBy`, 'Accepted terms need a recorded human reviewer.');
  });
  checkReviews(vault.reviews, nodeRevisionMap, diagnostics);
  for (const id of Object.keys(vault.positions))
    if (!latestNodeMap.has(id)) error(`positions.${id}`, 'The positioned node does not exist.');
  if (vault.taxonomyProposals?.length) checkTaxonomyHistory(vault.taxonomyProposals, seen, diagnostics);
  checkAliases(vault, diagnostics);
  return diagnostics;
}

/** Keep the lineage analysis for callers computing evidence from the same snapshot. */
export function inspectVault(
  value: unknown,
  options: ValidationOptions = {},
): { diagnostics: Diagnostic[]; staleSet: Set<string> } {
  const staleSet = new Set<string>();
  try {
    const structural = shapeDiagnostics(value);
    const diagnostics = structural.length
      ? structural
      : semanticDiagnostics(value as Vault, staleSet, options.policy ?? 'workspace');
    return { diagnostics, staleSet };
  } catch {
    return {
      diagnostics: [{ severity: 'error', path: 'vault', message: 'The supplied data could not be read safely.' }],
      staleSet,
    };
  }
}

export function validateVault(value: unknown, options: ValidationOptions = {}): Diagnostic[] {
  return inspectVault(value, options).diagnostics;
}

export function validateNode(node: VaultNode, vault: Vault): Diagnostic[] {
  try {
    const existing = vault.nodes.findIndex((item) => item.revisionId === node.revisionId);
    const nodes =
      existing < 0 ? [...vault.nodes, node] : vault.nodes.map((item, index) => (index === existing ? node : item));
    const index = existing < 0 ? nodes.length - 1 : existing;
    const prefix = `nodes[${index}].`;
    return validateVault({ ...vault, nodes })
      .filter(
        (diagnostic) =>
          diagnostic.path.startsWith(prefix) ||
          diagnostic.path === 'nodes' ||
          (!diagnostic.path.startsWith('nodes[') && diagnostic.severity === 'error'),
      )
      .map((diagnostic) => ({
        ...diagnostic,
        path: diagnostic.path.startsWith(prefix) ? diagnostic.path.slice(prefix.length) : diagnostic.path,
      }));
  } catch {
    return [{ severity: 'error', path: 'node', message: 'The node could not be read safely.' }];
  }
}
