import type { Diagnostic, GlossaryEntry, ReviewRecord, SourceRecord, VaultNode } from '../../model.ts';
import { SCHEMA_VERSION } from '../../model.ts';
import { checkCounterparts } from '../../domain/validation/counterparts.ts';
import { isObject } from '../encoding.ts';
import { collectSourceIds } from '../citations.ts';
import type { PublicationNodeManifest } from './types.ts';
import { hasUnacceptedAiClaim, glossaryHasUnacceptedAiClaim } from './filters.ts';

/** Validate a FAIR publication package's internal references, counts, and filter compliance. */
export function validatePublicationPackage(value: unknown): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const err = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  if (!isObject(value)) {
    err('publication', 'Publication package must be a JSON object.');
    return diagnostics;
  }
  if (value.format !== 'human-vault-publication' || ![1, 2].includes(Number(value.publicationVersion))) {
    err('publication.format', 'Expected format "human-vault-publication" with publicationVersion 1 or 2.');
    return diagnostics;
  }
  if (value.schemaVersion !== SCHEMA_VERSION) {
    err('publication.schemaVersion', `Unsupported schema version ${String(value.schemaVersion)}.`);
  }
  const nodes = Array.isArray(value.nodes) ? value.nodes as VaultNode[] : null;
  const glossary = Array.isArray(value.glossary) ? value.glossary as GlossaryEntry[] : null;
  const sources = Array.isArray(value.sources) ? value.sources as SourceRecord[] : null;
  const reviews = Array.isArray(value.reviews) ? value.reviews as ReviewRecord[] : null;
  const manifest = Array.isArray(value.manifest) ? value.manifest as PublicationNodeManifest[] : null;
  if (!nodes || !glossary || !sources || !reviews || !manifest) {
    err('publication', 'Missing required arrays (manifest, nodes, glossary, sources, reviews).');
    return diagnostics;
  }

  const validation = isObject(value.validation) ? value.validation : null;
  if (validation) {
    if (validation.includedNodeCount !== nodes.length) err('validation.includedNodeCount', `Expected ${nodes.length}, found ${String(validation.includedNodeCount)}.`);
    if (validation.includedGlossaryCount !== glossary.length) err('validation.includedGlossaryCount', `Expected ${glossary.length}, found ${String(validation.includedGlossaryCount)}.`);
    if (validation.includedSourceCount !== sources.length) err('validation.includedSourceCount', `Expected ${sources.length}, found ${String(validation.includedSourceCount)}.`);
    if (validation.includedReviewCount !== reviews.length) err('validation.includedReviewCount', `Expected ${reviews.length}, found ${String(validation.includedReviewCount)}.`);
  } else {
    err('validation', 'Missing validation summary.');
  }

  const nodeByRev = new Map(nodes.map(n => [n.revisionId, n]));
  const glossaryById = new Map(glossary.map(g => [g.id, g]));
  const sourceById = new Map(sources.map(s => [s.id, s]));
  const isSelfContained = value.packageMode === 'self-contained';
  const filter = isObject(value.filter) ? value.filter : {};
  const excludeUnacceptedAi = Boolean(filter.excludeUnacceptedAi);

  for (let i = 0; i < manifest.length; i++) {
    const entry = manifest[i];
    if (!nodeByRev.has(entry.revisionId)) err(`manifest[${i}].revisionId`, `Manifest revision ${entry.revisionId} is absent from nodes payload.`);
    for (const dep of entry.dependencyContext ?? []) {
      if (dep.type === 'prerequisite' && isSelfContained && (!dep.resolvedRevisionId || !nodeByRev.has(dep.resolvedRevisionId))) {
        err(`manifest[${i}].dependencyContext`, `Self-contained package missing prerequisite revision ${dep.nodeId}${dep.pinnedVersion !== null ? ` v${dep.pinnedVersion}` : ''}.`);
      }
      if (dep.included === true && (!dep.resolvedRevisionId || !nodeByRev.has(dep.resolvedRevisionId))) {
        err(`manifest[${i}].dependencyContext`, `Dependency ${dep.nodeId} marked included but absent from nodes.`);
      }
    }
    for (const gc of entry.glossaryContext ?? []) {
      if (isSelfContained && !glossaryById.has(gc.glossaryId)) {
        err(`manifest[${i}].glossaryContext`, `Self-contained package missing glossary term ${gc.glossaryId}.`);
      }
      if (gc.included === true && !glossaryById.has(gc.glossaryId)) {
        err(`manifest[${i}].glossaryContext`, `Glossary term ${gc.glossaryId} marked included but absent from glossary.`);
      }
    }
  }

  for (const sid of collectSourceIds(nodes, glossary)) {
    if (!sourceById.has(sid)) err('sources', `Cited source ${sid} is missing from publication sources.`);
  }
  checkCounterparts(sources, err);
  for (let i = 0; i < reviews.length; i++) {
    if (!nodeByRev.has(reviews[i].revisionId)) err(`reviews[${i}].revisionId`, `Review target revision ${reviews[i].revisionId} is absent from publication nodes.`);
  }

  if (excludeUnacceptedAi) {
    const emptySet = new Set<string>();
    nodes.forEach((n, i) => {
      if (hasUnacceptedAiClaim(n, emptySet)) err(`nodes[${i}]`, `Node ${n.id} v${n.version} contains unaccepted AI-inferred claims despite excludeUnacceptedAi filter.`);
    });
    glossary.forEach((g, i) => {
      if (glossaryHasUnacceptedAiClaim(g, emptySet)) err(`glossary[${i}]`, `Glossary term ${g.id} v${g.version} contains unaccepted AI-inferred claims despite excludeUnacceptedAi filter.`);
    });
  }

  return diagnostics;
}
