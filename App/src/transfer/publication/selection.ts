import type { Dependency, EvidenceTier, GlossaryEntry, Vault, VaultNode } from '../../model.ts';
import { findStaleAcceptedClaims, getRecordedTiers, latestGlossary, latestNodes } from '../../domain.ts';
import type { PublicationOptions, PublicationExcludedRoot, PublicationExternalContext } from './types.ts';
import { hasUnacceptedAiClaim, glossaryHasUnacceptedAiClaim } from './filters.ts';

const TIER_RANK: Record<EvidenceTier, number> = {
  Draft: 0,
  'Internally consistent': 1,
  'Expert reviewed': 2,
  'Physically replicated': 3,
};

/** Select eligible roots and follow exact prerequisite versions before applying redaction. */
export function selectPublicationContent(vault: Vault, options: PublicationOptions) {
  const publicationVersion: 1 | 2 = options.publicationVersion ?? 1;
  const packageMode: 'self-contained' | 'manifest-only' = options.packageMode ?? (publicationVersion === 2 ? 'self-contained' : 'manifest-only');
  const minRank = TIER_RANK[options.minTier ?? 'Draft'];
  const includeArchived = Boolean(options.includeArchived);
  const excludeUnacceptedAi = Boolean(options.excludeUnacceptedAi);
  const tiers = getRecordedTiers(vault);
  const staleSet = findStaleAcceptedClaims(vault);
  const glossaryMap = new Map(latestGlossary(vault, true).map(g => [g.id, g]));
  const latest = latestNodes(vault, true);
  const latestById = new Map(latest.map(node => [node.id, node]));
  const byVersion = new Map(vault.nodes.map(node => [`${node.id}@${node.version}`, node]));
  const resolveDependency = (dep: Dependency) => dep.version === null
    ? latestById.get(dep.nodeId)
    : byVersion.get(`${dep.nodeId}@${dep.version}`);

  const nodeEligible = (node: VaultNode, isPinnedHistorical = false): string | null => {
    if (!includeArchived && node.archived) return 'Archived node excluded by filter';
    if (!includeArchived && !isPinnedHistorical && latestById.get(node.id)?.archived) {
      return 'Archived node excluded by filter';
    }
    const tier = tiers.get(node.revisionId) ?? 'Draft';
    if (TIER_RANK[tier] < minRank) return `Evidence tier ${tier} is below minimum ${options.minTier ?? 'Draft'}`;
    if (excludeUnacceptedAi && hasUnacceptedAiClaim(node, staleSet)) return 'Contains unaccepted AI-inferred claims';
    return null;
  };

  const glossaryEligible = (term: GlossaryEntry | undefined, glossaryId: string): string | null => {
    if (!term) return `Missing glossary term ${glossaryId}`;
    if (term.archived || term.state === 'rejected') return `Glossary term ${glossaryId} is ${term.archived ? 'archived' : 'rejected'}`;
    if (excludeUnacceptedAi && glossaryHasUnacceptedAiClaim(term, staleSet)) return `Referenced glossary term ${glossaryId} (${term.name}) contains unaccepted AI-inferred claims`;
    return null;
  };

  const candidates = includeArchived ? latest : latest.filter(n => !n.archived);
  const excludedRoots: PublicationExcludedRoot[] = [];
  const includedNodeRevs = new Map<string, VaultNode>();
  const includedGlossaryMap = new Map<string, GlossaryEntry>();
  const externalContextMap = new Map<string, PublicationExternalContext>();

  for (const root of candidates) {
    const rootReason = nodeEligible(root, false);
    if (rootReason) {
      excludedRoots.push({ nodeId: root.id, version: root.version, revisionId: root.revisionId, title: root.title || root.id, reason: rootReason });
      continue;
    }

    // Iteratively resolve exact prerequisite graph and collect glossary dependencies.
    const chainRevs = new Map<string, VaultNode>([[root.revisionId, root]]);
    const stack: VaultNode[] = [root];
    const neededTerms = new Map<string, GlossaryEntry>();

    const checkTermsFor = (n: VaultNode): string | null => {
      const ids = new Set([...n.inputs.map(r => r.glossaryId), ...n.outputs.map(r => r.glossaryId), ...n.tools]);
      for (const gid of ids) {
        const term = glossaryMap.get(gid);
        const gErr = glossaryEligible(term, gid);
        if (gErr) {
          if (packageMode === 'self-contained') return gErr;
          externalContextMap.set(`glossary:${gid}`, { kind: 'glossary', id: gid, version: term?.version ?? null, revisionId: term?.revisionId ?? null, reason: gErr });
        } else if (term) {
          neededTerms.set(gid, term);
        }
      }
      return null;
    };

    let chainBlockReason: string | null = checkTermsFor(root);
    while (stack.length > 0 && !chainBlockReason) {
      const current = stack.pop()!;
      for (const dep of current.dependencies) {
        if (dep.type !== 'prerequisite') continue;
        const target = resolveDependency(dep);
        if (!target) {
          chainBlockReason = `Missing prerequisite ${dep.nodeId}${dep.version !== null ? ` v${dep.version}` : ''}`;
          break;
        }
        const depErr = nodeEligible(target, dep.version !== null);
        if (depErr) {
          if (packageMode === 'self-contained') {
            chainBlockReason = `Prerequisite ${target.id} v${target.version}: ${depErr}`;
            break;
          }
          externalContextMap.set(`node:${target.revisionId}`, { kind: 'node', id: target.id, version: target.version, revisionId: target.revisionId, reason: depErr });
          continue;
        }
        if (!chainRevs.has(target.revisionId)) {
          chainRevs.set(target.revisionId, target);
          const tErr = checkTermsFor(target);
          if (tErr) { chainBlockReason = tErr; break; }
          stack.push(target);
        }
      }
    }

    if (chainBlockReason) {
      excludedRoots.push({ nodeId: root.id, version: root.version, revisionId: root.revisionId, title: root.title || root.id, reason: chainBlockReason });
      continue;
    }

    if (packageMode === 'self-contained') {
      for (const [revId, nodeRev] of chainRevs) includedNodeRevs.set(revId, nodeRev);
    } else {
      includedNodeRevs.set(root.revisionId, root);
    }
    for (const [gid, term] of neededTerms) includedGlossaryMap.set(gid, term);
  }

  // Record any external `improves` targets referenced by included nodes without ever looping or pulling ineligible targets.
  for (const node of includedNodeRevs.values()) {
    for (const dep of node.dependencies) {
      if (dep.type !== 'improves') continue;
      const target = resolveDependency(dep);
      if (target && !includedNodeRevs.has(target.revisionId)) {
        externalContextMap.set(`node:${target.revisionId}`, {
          kind: 'node',
          id: target.id,
          version: target.version,
          revisionId: target.revisionId,
          reason: 'Improvement feedback link points outside the selected package nodes',
        });
      }
    }
  }

  return {
    publicationVersion,
    packageMode,
    tiers,
    staleSet,
    glossaryMap,
    resolveDependency,
    excludedRoots,
    includedNodeRevs,
    includedGlossaryMap,
    externalContext: [...externalContextMap.values()],
  };
}

export type PublicationSelection = ReturnType<typeof selectPublicationContent>;
