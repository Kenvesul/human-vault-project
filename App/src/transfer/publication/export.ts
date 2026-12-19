import type { SourceRecord, Vault, VaultNode } from '../../model.ts';
import { SCHEMA_VERSION } from '../../model.ts';
import { formatCitation, validateVault } from '../../domain.ts';
import { VaultValidationError } from '../../repository.ts';
import { measureUtf8Bytes } from '../encoding.ts';
import { collectSourceIds, withCounterparts } from '../citations.ts';
import type { PublicationOptions, PublicationNodeManifest, PublicationPreview } from './types.ts';
import {
  hasUnacceptedAiClaim,
  sanitizeNodeForPublication,
  sanitizeGlossaryForPublication,
  sanitizeSourceForPublication,
  sanitizeReviewForPublication,
} from './filters.ts';
import type { PublicationSelection } from './selection.ts';
import { selectPublicationContent } from './selection.ts';

function buildManifests(nodes: VaultNode[], selection: PublicationSelection): PublicationNodeManifest[] {
  const { tiers, publicationVersion, glossaryMap, includedNodeRevs, includedGlossaryMap, resolveDependency } = selection;
  return nodes.map(node => {
    const nodeGlossaryIds = new Set([...node.inputs.map(r => r.glossaryId), ...node.outputs.map(r => r.glossaryId), ...node.tools]);
    return {
      nodeId: node.id,
      version: node.version,
      revisionId: node.revisionId,
      title: node.title,
      tier: tiers.get(node.revisionId) ?? 'Draft',
      citation: formatCitation(node),
      dependencyContext: node.dependencies.map(dep => {
        const target = resolveDependency(dep);
        const included = Boolean(target && includedNodeRevs.has(target.revisionId));
        return {
          nodeId: dep.nodeId,
          type: dep.type,
          pinnedVersion: dep.version,
          resolvedVersion: target?.version ?? null,
          resolvedRevisionId: target?.revisionId ?? null,
          ...(publicationVersion === 2 ? { included } : {}),
        };
      }),
      glossaryContext: [...nodeGlossaryIds].map(glossaryId => {
        const term = glossaryMap.get(glossaryId);
        const included = includedGlossaryMap.has(glossaryId);
        return {
          glossaryId,
          resolvedVersion: term?.version ?? null,
          resolvedRevisionId: term?.revisionId ?? null,
          state: term?.state ?? null,
          ...(publicationVersion === 2 ? { included } : {}),
        };
      }),
    };
  });
}

/** Preview and serialize a FAIR publication package with explicit filtering, exact-revision manifests, and privacy controls. */
export function previewPublicationExport(vault: Vault, requested: PublicationOptions = {}): PublicationPreview {
  // Acceptance notes include the reviewer name and optional ORCID in free text.
  // Apply this rule at export time too, so callers cannot bypass the dialog's privacy settings.
  const options = requested.redactPersonalIdentifiers ? { ...requested, includePrivateNotes: false } : requested;
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export a publication package from an invalid workspace');

  const selection = selectPublicationContent(vault, options);
  const {
    publicationVersion, packageMode, tiers, staleSet, includedNodeRevs, includedGlossaryMap,
    excludedRoots, externalContext,
  } = selection;
  const includeArchived = Boolean(options.includeArchived);
  const excludeUnacceptedAi = Boolean(options.excludeUnacceptedAi);
  const rawIncludedNodes = [...includedNodeRevs.values()].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);
  const rawIncludedGlossary = [...includedGlossaryMap.values()].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);

  const includedSourceIds = collectSourceIds(rawIncludedNodes, rawIncludedGlossary);
  const rawIncludedSources = withCounterparts(vault.sources, includedSourceIds);
  const rawIncludedReviews = vault.reviews.filter(r => includedNodeRevs.has(r.revisionId));

  const emittedNodes = rawIncludedNodes.map(n => sanitizeNodeForPublication(n, options, staleSet));
  const emittedGlossary = rawIncludedGlossary.map(g => sanitizeGlossaryForPublication(g, options, staleSet));
  // Keep local check details private. Avoid exporting an old confirmation on a disputed citation.
  const disputed = new Set(vault.sourceChecks?.filter(check => check.outcome === 'mismatch').map(check => check.sourceId));
  const emittedSources = rawIncludedSources.map(source => {
    const copy = sanitizeSourceForPublication(source, options);
    if (disputed.has(source.id)) {
      delete copy.verifiedBy;
      delete copy.verifiedAt;
    }
    return copy;
  });
  const emittedReviews = rawIncludedReviews.map(r => sanitizeReviewForPublication(r, options));
  const manifests = buildManifests(emittedNodes, selection);

  const rightsCounts: Record<SourceRecord['rights'], number> = { 'reuse-permitted': 0, 'reference-only': 0, unknown: 0 };
  for (const s of emittedSources) rightsCounts[s.rights]++;

  let draftNodeCount = 0;
  let pendingAiClaimCount = 0;
  for (const n of rawIncludedNodes) {
    if ((tiers.get(n.revisionId) ?? 'Draft') === 'Draft') draftNodeCount++;
    if (hasUnacceptedAiClaim(n, staleSet)) pendingAiClaimCount++;
  }
  for (const g of rawIncludedGlossary) {
    if (hasUnacceptedAiClaim(g, staleSet)) pendingAiClaimCount++;
  }

  const disclosures: string[] = [];
  const disputedCount = emittedSources.filter(source => disputed.has(source.id)).length;
  if (disputedCount) disclosures.push(`${disputedCount} included citation(s) have reported discrepancies. Review them in Sources before sharing. Local check histories stay private.`);
  if (draftNodeCount > 0) disclosures.push(`${draftNodeCount} included node revision(s) have Draft evidence tier.`);
  if (pendingAiClaimCount > 0) disclosures.push(`${pendingAiClaimCount} included record(s) contain unaccepted AI-inferred claims.`);
  if (rightsCounts['reference-only'] > 0 || rightsCounts.unknown > 0) {
    disclosures.push(`Source rights: ${rightsCounts['reuse-permitted']} reuse-permitted, ${rightsCounts['reference-only']} reference-only, ${rightsCounts.unknown} unknown. Human rights review is required before redistribution.`);
  }
  if (!options.includePrivateNotes) disclosures.push('Source notes and revision change notes stripped by distribution allowlist.');
  if (options.redactPersonalIdentifiers) disclosures.push('Names, ORCID iDs and the free text in review records (qualifications, notes, conditions, deviations) are redacted. Check the remaining text and links for personal details before sharing.');
  if (options.redactPersonalIdentifiers && options.includeEvidenceUrls && emittedReviews.some(review => review.evidenceUrl)) {
    disclosures.push('Evidence URLs are included and may lead to a reviewer. Clear that option to leave them out.');
  }
  if (!options.includeEvidenceUrls) disclosures.push('External evidence URLs omitted from review records.');

  const payload = publicationVersion === 1
    ? {
        format: 'human-vault-publication',
        publicationVersion: 1,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: options.exportedAt ?? new Date().toISOString(),
        license: {
          contentLicense: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          commercialNotice: 'Original content is licensed under CC BY 4.0: any use, including commercial use, is allowed with attribution to the Human Vault contributors. Third-party material keeps its own licence (FOUNDATION.md §8).',
        },
        filter: {
          minTier: options.minTier ?? 'Draft',
          includeArchived,
          excludeUnacceptedAi,
        },
        validation: {
          scope: 'Snapshot of selected latest revisions with exact dependency and glossary revision manifests. Local evidence attestations are unauthenticated and do not certify safety or universal validity.',
          includedNodeCount: emittedNodes.length,
          includedGlossaryCount: emittedGlossary.length,
          includedSourceCount: emittedSources.length,
          includedReviewCount: emittedReviews.length,
          workspaceWarningCount: diagnostics.filter(d => d.severity === 'warning').length,
        },
        manifest: manifests,
        nodes: emittedNodes,
        glossary: emittedGlossary,
        sources: emittedSources,
        reviews: emittedReviews,
      }
    : {
        format: 'human-vault-publication',
        publicationVersion: 2,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: options.exportedAt ?? new Date().toISOString(),
        packageMode,
        privacy: {
          redactPersonalIdentifiers: Boolean(options.redactPersonalIdentifiers),
          includePrivateNotes: Boolean(options.includePrivateNotes),
          includeEvidenceUrls: Boolean(options.includeEvidenceUrls),
        },
        license: {
          contentLicense: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          rightsSummary: rightsCounts,
          commercialNotice: 'Original content is licensed under CC BY 4.0: any use, including commercial use, is allowed with attribution to the Human Vault contributors. Third-party material keeps its own licence (FOUNDATION.md §8). Source rights flags do not substitute for human legal permissions review.',
        },
        filter: {
          minTier: options.minTier ?? 'Draft',
          includeArchived,
          excludeUnacceptedAi,
        },
        validation: {
          scope: 'FAIR publication package with exact prerequisite revision closure, glossary context manifests, and privacy allowlist filtering. Local evidence attestations are unauthenticated and do not certify safety or universal validity.',
          includedNodeCount: emittedNodes.length,
          includedGlossaryCount: emittedGlossary.length,
          includedSourceCount: emittedSources.length,
          includedReviewCount: emittedReviews.length,
          excludedRootCount: excludedRoots.length,
          externalContextCount: externalContext.length,
          workspaceWarningCount: diagnostics.filter(d => d.severity === 'warning').length,
        },
        manifest: manifests,
        excludedRoots,
        externalContext,
        nodes: emittedNodes,
        glossary: emittedGlossary,
        sources: emittedSources,
        reviews: emittedReviews,
      };

  const json = JSON.stringify(payload, null, 2);
  return {
    json,
    byteLength: measureUtf8Bytes(json),
    publicationVersion,
    packageMode,
    includedNodeCount: emittedNodes.length,
    includedGlossaryCount: emittedGlossary.length,
    includedSourceCount: emittedSources.length,
    includedReviewCount: emittedReviews.length,
    draftNodeCount,
    pendingAiClaimCount,
    excludedRoots,
    externalContext,
    rightsCounts,
    disclosures,
  };
}

/** Separate FAIR publication package with reproducible context manifest and license metadata. */
export function serializePublicationExport(vault: Vault, options: PublicationOptions = {}): string {
  return previewPublicationExport(vault, options).json;
}
