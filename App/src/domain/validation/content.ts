import type { Claim, Diagnostic, SourceRecord, Vault, VaultNode } from '../../model.ts';
import { latestGlossary } from '../revisions.ts';
import { awaitsAcceptance, claimsOf } from '../claims.ts';
import type { ProvenancePolicy } from './provenance.ts';
import { provenanceDiagnostics } from './provenance.ts';

/** Reuse the same lookups for every claim in a validation or evidence pass. */
export function indexContent(vault: Vault, policy: ProvenancePolicy = 'workspace') {
  const sources = new Map<string, SourceRecord>();
  for (const source of vault.sources) {
    // The first record is used for diagnostics even if another check finds duplicate IDs.
    if (!sources.has(source.id)) sources.set(source.id, source);
  }
  const glossary = new Map(latestGlossary(vault, true).map((entry) => [entry.id, entry]));
  return { sources, glossary, policy };
}

export type ContentIndex = ReturnType<typeof indexContent>;

export function claimDiagnostics(
  claim: Claim,
  index: ContentIndex,
  path: string,
  reportUnknown = true,
  staleAccepted = false,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const warn = (message: string) => diagnostics.push({ severity: 'warning', path, message });
  for (const id of claim.sourceIds)
    if (!index.sources.has(id))
      diagnostics.push({ severity: 'error', path: `${path}.sourceIds`, message: `Source ${id} does not exist.` });
  if (new Set(claim.sourceIds).size !== claim.sourceIds.length)
    diagnostics.push({ severity: 'error', path: `${path}.sourceIds`, message: 'Source references must be unique.' });
  diagnostics.push(...provenanceDiagnostics(claim, path, index.policy, staleAccepted));
  const needsAcceptance = awaitsAcceptance(claim, staleAccepted);
  if (!claim.text?.trim()) {
    if (reportUnknown) warn(`Unknown: ${claim.unknownReason || 'No content provided'}.`);
    if (needsAcceptance) warn('AI-inferred content needs a model version and named human acceptance.');
    return diagnostics;
  }
  if (!claim.sourceIds.length) warn('This claim has no supporting source.');
  if (!claim.contributor.trim()) warn('Record the contributor responsible for this claim.');
  if (claim.confidence === 'unknown') warn('Record the confidence in this claim.');
  if (claim.origin === 'legacy') warn('Legacy content has not been reviewed and re-authored with provenance.');
  if (claim.origin === 'ai-inferred' && (needsAcceptance || !claim.modelVersion.trim()))
    warn('AI-inferred content needs a model version and named human acceptance.');
  for (const id of claim.sourceIds) {
    const source = index.sources.get(id);
    if (
      source &&
      (!source.title.trim() ||
        !source.authors.trim() ||
        !source.locator.trim() ||
        (!source.url && source.kind !== 'book'))
    )
      warn(`Source ${id} needs a title, authors, locator, and retrievable reference.`);
  }
  return diagnostics;
}

export function contentDiagnostics(
  node: VaultNode,
  index: ContentIndex,
  reportUnknown = true,
  staleSet?: ReadonlySet<string>,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const warn = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  if (!node.title.trim()) warn('title', 'Give this node a descriptive title.');
  if (!node.author.trim()) warn('author', 'Record the author of this revision.');
  if (!node.tags.length) warn('tags', 'Choose at least one approved tag.');
  if (!node.steps.length) warn('steps', 'Document at least one procedure step.');
  if (!node.outputs.length) warn('outputs', 'Document at least one output.');
  if (!node.safety.length) warn('safety', 'Document safety considerations or explain why none apply.');
  if (!node.successCriteria.length) warn('successCriteria', 'Document measurable success criteria.');
  for (const [path, claim] of claimsOf(node))
    diagnostics.push(
      ...claimDiagnostics(claim, index, path, reportUnknown, Boolean(staleSet?.has(`${node.revisionId}:${path}`))),
    );
  node.steps.forEach((step, index) => {
    if (!step.title.trim()) warn(`steps[${index}].title`, 'Name this procedure step.');
    if (!Object.keys(step.cues).length)
      warn(`steps[${index}].cues`, 'Document sensory observations or their limitations.');
    if (!step.failures.length) warn(`steps[${index}].failures`, 'Document failure modes or their limitations.');
  });
  for (const kind of ['inputs', 'outputs'] as const)
    node[kind].forEach((resource, index) => {
      if (!resource.quantity.trim() || !resource.unit.trim())
        warn(`${kind}[${index}]`, 'Record a quantity and unit, or explicitly state not applicable.');
    });
  const { glossary } = index;
  const ids = [
    ...node.inputs.map((item) => item.glossaryId),
    ...node.outputs.map((item) => item.glossaryId),
    ...node.tools,
  ];
  for (const id of new Set(ids)) {
    const entry = glossary.get(id);
    if (entry?.state === 'proposed') warn('glossary', `Glossary term ${id} is awaiting review.`);
    if (entry) {
      diagnostics.push(
        ...claimDiagnostics(
          entry.definition,
          index,
          `glossary.${id}.definition`,
          reportUnknown,
          Boolean(staleSet?.has(`${entry.revisionId}:definition`)),
        ),
      );
      if (entry.state === 'accepted' && !entry.reviewedBy.trim())
        warn('glossary', `Glossary term ${id} has no recorded reviewer.`);
    }
  }
  return diagnostics;
}
