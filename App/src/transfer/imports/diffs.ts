import type {
  Claim,
  Dependency,
  GlossaryEntry,
  LegacyAlias,
  MediaRef,
  ProcedureStep,
  ResourceAmount,
  ReviewRecord,
  SourceRecord,
  TaxonomyProposal,
  VaultNode,
} from '../../model.ts';
import { SENSES } from '../../model.ts';
import { sameRecord } from '../../repository.ts';
import type { ConflictFieldDiff } from './types.ts';

function formatClaim(claim: Claim | undefined): string {
  if (!claim) return '(none)';
  const base = claim.text?.trim() ? claim.text.trim() : `Unknown (${claim.unknownReason || 'no reason'})`;
  const parts = [`origin: ${claim.origin}`, `confidence: ${claim.confidence}`];
  if (claim.confidenceRationale?.trim()) parts.push(`rationale: ${claim.confidenceRationale.trim()}`);
  if (claim.contributor.trim()) parts.push(`contributor: ${claim.contributor.trim()}`);
  if (claim.modelVersion.trim()) parts.push(`model: ${claim.modelVersion.trim()}`);
  if (claim.sourceIds.length) parts.push(`sources: ${claim.sourceIds.join(', ')}`);
  if (claim.acceptedBy.trim()) parts.push(`accepted by: ${claim.acceptedBy.trim()}`);
  return `${base}\n[${parts.join(' · ')}]`;
}

function diffClaims(field: string, existing: Claim | undefined, incoming: Claim | undefined, diffs: ConflictFieldDiff[]): void {
  if (sameRecord(existing, incoming)) return;
  const subChanges: string[] = [];
  if (existing && incoming) {
    if ((existing.text ?? null) !== (incoming.text ?? null)) subChanges.push('text');
    if (existing.unknownReason !== incoming.unknownReason) subChanges.push('unknown reason');
    if (existing.origin !== incoming.origin) subChanges.push('origin');
    if (existing.confidence !== incoming.confidence) subChanges.push('confidence');
    if ((existing.confidenceRationale ?? '') !== (incoming.confidenceRationale ?? '')) subChanges.push('confidence rationale');
    if (!sameRecord(existing.sourceIds, incoming.sourceIds)) subChanges.push('sources');
    if (existing.contributor !== incoming.contributor) subChanges.push('contributor');
    if (existing.modelVersion !== incoming.modelVersion) subChanges.push('model version');
    if (existing.acceptedBy !== incoming.acceptedBy || existing.acceptanceId !== incoming.acceptanceId)
      subChanges.push('human acceptance');
  }
  diffs.push({
    field,
    existingValue: formatClaim(existing),
    incomingValue: formatClaim(incoming),
    note: subChanges.length ? `Changed: ${subChanges.join(', ')}` : undefined,
  });
}

function formatResourceList(items: ResourceAmount[]): string {
  if (!items.length) return '(none)';
  return items.map(item => `${item.glossaryId}: ${item.quantity || '?'} ${item.unit || ''} — ${formatClaim(item.specification)}`.trim()).join('\n');
}

function formatDependencies(deps: Dependency[]): string {
  if (!deps.length) return '(none)';
  return deps.map(d => `${d.type} -> ${d.nodeId}${d.version === null ? ' (latest)' : ` (v${d.version})`}`).join('\n');
}

function formatMedia(media: MediaRef[]): string {
  if (!media.length) return '(none)';
  return media.map(m => `${m.type}: ${m.ref} @${m.timestampSeconds}s`).join('\n');
}

function pushTextDiff(diffs: ConflictFieldDiff[], field: string, existing: string, incoming: string, note?: string): void {
  if (existing !== incoming) diffs.push({ field, existingValue: existing || '(empty)', incomingValue: incoming || '(empty)', note });
}

function diffStepsByStableId(existingSteps: ProcedureStep[], incomingSteps: ProcedureStep[], diffs: ConflictFieldDiff[]): void {
  const existingById = new Map(existingSteps.map((s, idx) => [s.id, { step: s, index: idx }]));
  const incomingById = new Map(incomingSteps.map((s, idx) => [s.id, { step: s, index: idx }]));

  incomingSteps.forEach((inc, incIdx) => {
    const prevEntry = existingById.get(inc.id);
    if (!prevEntry) {
      diffs.push({
        field: `Step ${incIdx + 1} (${inc.id})`,
        existingValue: '(not present)',
        incomingValue: `${inc.title || '(untitled)'}\n${formatClaim(inc.instructions)}`,
      });
      return;
    }
    const ex = prevEntry.step;
    const stepPrefix = `Step ${incIdx + 1}${prevEntry.index !== incIdx ? ` (was #${prevEntry.index + 1})` : ''} · ${inc.title || ex.title || inc.id}`;
    if (prevEntry.index !== incIdx) {
      diffs.push({ field: `${stepPrefix} · Order`, existingValue: `Position ${prevEntry.index + 1}`, incomingValue: `Position ${incIdx + 1}` });
    }
    pushTextDiff(diffs, `${stepPrefix} · Title`, ex.title, inc.title);
    diffClaims(`${stepPrefix} · Instructions`, ex.instructions, inc.instructions, diffs);

    const senses = new Set([...Object.keys(ex.cues), ...Object.keys(inc.cues)]) as Set<typeof SENSES[number]>;
    for (const sense of senses) {
      diffClaims(`${stepPrefix} · Cue (${sense})`, ex.cues[sense], inc.cues[sense], diffs);
    }

    const exFailures = new Map(ex.failures.map(f => [f.id, f]));
    const incFailures = new Map(inc.failures.map(f => [f.id, f]));
    inc.failures.forEach((f, fIdx) => {
      const exF = exFailures.get(f.id);
      const fLabel = `${stepPrefix} · Failure ${fIdx + 1} (${f.id})`;
      if (!exF) {
        diffs.push({ field: fLabel, existingValue: '(not present)', incomingValue: `[${f.severity}] ${formatClaim(f.description)}` });
        return;
      }
      pushTextDiff(diffs, `${fLabel} · Severity`, exF.severity, f.severity);
      diffClaims(`${fLabel} · Description`, exF.description, f.description, diffs);
      diffClaims(`${fLabel} · Cause`, exF.cause, f.cause, diffs);
      diffClaims(`${fLabel} · Resolution`, exF.resolution, f.resolution, diffs);
    });
    ex.failures.forEach((exF, fIdx) => {
      if (!incFailures.has(exF.id)) {
        diffs.push({ field: `${stepPrefix} · Failure ${fIdx + 1} (${exF.id})`, existingValue: `[${exF.severity}] ${formatClaim(exF.description)}`, incomingValue: '(removed)' });
      }
    });

    if (!sameRecord(ex.media, inc.media)) {
      diffs.push({ field: `${stepPrefix} · Media`, existingValue: formatMedia(ex.media), incomingValue: formatMedia(inc.media) });
    }
  });

  existingSteps.forEach((ex, exIdx) => {
    if (!incomingById.has(ex.id)) {
      diffs.push({
        field: `Step ${exIdx + 1} (${ex.id})`,
        existingValue: `${ex.title || '(untitled)'}\n${formatClaim(ex.instructions)}`,
        incomingValue: '(removed)',
      });
    }
  });
}

function ensureFallbackDiff(diffs: ConflictFieldDiff[], existing: unknown, incoming: unknown): ConflictFieldDiff[] {
  if (diffs.length > 0 || sameRecord(existing, incoming)) return diffs;
  return [{
    field: 'Record metadata / full JSON',
    existingValue: JSON.stringify(existing, null, 2),
    incomingValue: JSON.stringify(incoming, null, 2),
    note: 'Difference outside summarized fields',
  }];
}

export function diffNodes(existing: VaultNode, incoming: VaultNode): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Title', existing.title, incoming.title);
  pushTextDiff(diffs, 'Epoch', existing.epoch, incoming.epoch);
  pushTextDiff(diffs, 'Author', existing.author, incoming.author);
  if (existing.archived !== incoming.archived) {
    diffs.push({ field: 'Archive state', existingValue: existing.archived ? 'Archived' : 'Active', incomingValue: incoming.archived ? 'Archived' : 'Active' });
  }
  if (!sameRecord(existing.tags, incoming.tags)) {
    diffs.push({ field: 'Tags', existingValue: existing.tags.join(', ') || '(none)', incomingValue: incoming.tags.join(', ') || '(none)' });
  }
  diffClaims('Summary', existing.summary, incoming.summary, diffs);
  if (!sameRecord(existing.inputs, incoming.inputs)) {
    diffs.push({ field: 'Inputs', existingValue: formatResourceList(existing.inputs), incomingValue: formatResourceList(incoming.inputs) });
  }
  if (!sameRecord(existing.outputs, incoming.outputs)) {
    diffs.push({ field: 'Outputs', existingValue: formatResourceList(existing.outputs), incomingValue: formatResourceList(incoming.outputs) });
  }
  if (!sameRecord(existing.tools, incoming.tools)) {
    diffs.push({ field: 'Tools', existingValue: existing.tools.join(', ') || '(none)', incomingValue: incoming.tools.join(', ') || '(none)' });
  }
  diffClaims('Output specification', existing.outputSpecification, incoming.outputSpecification, diffs);
  if (!sameRecord(existing.steps, incoming.steps)) {
    diffStepsByStableId(existing.steps, incoming.steps, diffs);
  }
  if (!sameRecord(existing.safety, incoming.safety)) {
    const count = Math.max(existing.safety.length, incoming.safety.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Safety claim ${i + 1}`, existing.safety[i], incoming.safety[i], diffs);
  }
  if (!sameRecord(existing.successCriteria, incoming.successCriteria)) {
    const count = Math.max(existing.successCriteria.length, incoming.successCriteria.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Success criterion ${i + 1}`, existing.successCriteria[i], incoming.successCriteria[i], diffs);
  }
  if (!sameRecord(existing.dependencies, incoming.dependencies)) {
    diffs.push({ field: 'Dependencies', existingValue: formatDependencies(existing.dependencies), incomingValue: formatDependencies(incoming.dependencies) });
  }
  if (!sameRecord(existing.media, incoming.media)) {
    diffs.push({ field: 'Media', existingValue: formatMedia(existing.media), incomingValue: formatMedia(incoming.media) });
  }
  pushTextDiff(diffs, 'Change note', existing.changeNote, incoming.changeNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  if (existing.revisionId !== incoming.revisionId) {
    pushTextDiff(diffs, 'Revision ID', existing.revisionId, incoming.revisionId);
  }
  return ensureFallbackDiff(diffs, existing, incoming);
}

export function diffGlossary(existing: GlossaryEntry, incoming: GlossaryEntry): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Name', existing.name, incoming.name);
  pushTextDiff(diffs, 'Category', existing.category, incoming.category);
  pushTextDiff(diffs, 'State', existing.state, incoming.state);
  pushTextDiff(diffs, 'Maintainer', existing.reviewedBy, incoming.reviewedBy);
  if (existing.archived !== incoming.archived) {
    diffs.push({ field: 'Archive state', existingValue: existing.archived ? 'Archived' : 'Active', incomingValue: incoming.archived ? 'Archived' : 'Active' });
  }
  diffClaims('Definition', existing.definition, incoming.definition, diffs);
  if (!sameRecord(existing.aliases, incoming.aliases)) {
    diffs.push({ field: 'Aliases', existingValue: existing.aliases.join(', ') || '(none)', incomingValue: incoming.aliases.join(', ') || '(none)' });
  }
  if (!sameRecord(existing.regionalVariants, incoming.regionalVariants)) {
    diffs.push({ field: 'Regional variants', existingValue: existing.regionalVariants.join(', ') || '(none)', incomingValue: incoming.regionalVariants.join(', ') || '(none)' });
  }
  if (!sameRecord(existing.substitutions, incoming.substitutions)) {
    const count = Math.max(existing.substitutions.length, incoming.substitutions.length);
    for (let i = 0; i < count; i += 1) diffClaims(`Substitution ${i + 1}`, existing.substitutions[i], incoming.substitutions[i], diffs);
  }
  pushTextDiff(diffs, 'Change note', existing.changeNote, incoming.changeNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  if (existing.revisionId !== incoming.revisionId) {
    pushTextDiff(diffs, 'Revision ID', existing.revisionId, incoming.revisionId);
  }
  return ensureFallbackDiff(diffs, existing, incoming);
}

export function diffSources(existing: SourceRecord, incoming: SourceRecord): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Title', existing.title, incoming.title);
  pushTextDiff(diffs, 'Authors', existing.authors, incoming.authors);
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'URL', existing.url, incoming.url);
  pushTextDiff(diffs, 'Locator', existing.locator, incoming.locator);
  pushTextDiff(diffs, 'Reuse rights', existing.rights, incoming.rights);
  pushTextDiff(diffs, 'License', existing.license, incoming.license);
  pushTextDiff(diffs, 'Accessed date', existing.accessedAt, incoming.accessedAt);
  pushTextDiff(diffs, 'Checked by', existing.verifiedBy ?? '', incoming.verifiedBy ?? '');
  pushTextDiff(diffs, 'Checked on', existing.verifiedAt ?? '', incoming.verifiedAt ?? '');
  pushTextDiff(diffs, 'International counterpart of', (existing.counterpartOf ?? []).join(', '), (incoming.counterpartOf ?? []).join(', '));
  pushTextDiff(diffs, 'Notes', existing.notes, incoming.notes);
  return ensureFallbackDiff(diffs, existing, incoming);
}

export function diffReviews(existing: ReviewRecord, incoming: ReviewRecord): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Target revision ID', existing.revisionId, incoming.revisionId);
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Outcome', existing.outcome, incoming.outcome);
  pushTextDiff(diffs, 'Reviewer', existing.reviewer, incoming.reviewer);
  pushTextDiff(diffs, 'Qualification', existing.qualification, incoming.qualification);
  if (existing.independent !== incoming.independent) {
    diffs.push({ field: 'Independent', existingValue: existing.independent ? 'Yes' : 'No', incomingValue: incoming.independent ? 'Yes' : 'No' });
  }
  pushTextDiff(diffs, 'Notes', existing.notes, incoming.notes);
  pushTextDiff(diffs, 'Conditions', existing.conditions, incoming.conditions);
  pushTextDiff(diffs, 'Measurements', existing.measurements, incoming.measurements);
  pushTextDiff(diffs, 'Deviations', existing.deviations, incoming.deviations);
  pushTextDiff(diffs, 'Evidence URL', existing.evidenceUrl, incoming.evidenceUrl);
  pushTextDiff(diffs, 'ORCID', existing.orcid ?? '', incoming.orcid ?? '');
  pushTextDiff(diffs, 'Observed date', existing.observedAt ?? '', incoming.observedAt ?? '');
  pushTextDiff(diffs, 'Uncertainty', existing.uncertainty ?? '', incoming.uncertainty ?? '');
  pushTextDiff(diffs, 'Recorded timestamp', existing.createdAt, incoming.createdAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}

export function diffTaxonomyProposals(existing: TaxonomyProposal, incoming: TaxonomyProposal): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Kind', existing.kind, incoming.kind);
  pushTextDiff(diffs, 'Branch', existing.branch ?? '', incoming.branch ?? '');
  pushTextDiff(diffs, 'Value', existing.value, incoming.value);
  pushTextDiff(diffs, 'Proposer', existing.proposer, incoming.proposer);
  pushTextDiff(diffs, 'Rationale', existing.rationale, incoming.rationale);
  pushTextDiff(diffs, 'State', existing.state, incoming.state);
  pushTextDiff(diffs, 'Reviewer', existing.reviewedBy, incoming.reviewedBy);
  pushTextDiff(diffs, 'Review note', existing.reviewNote, incoming.reviewNote);
  pushTextDiff(diffs, 'Created timestamp', existing.createdAt, incoming.createdAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}

export function diffLegacyAliases(existing: LegacyAlias, incoming: LegacyAlias): ConflictFieldDiff[] {
  const diffs: ConflictFieldDiff[] = [];
  pushTextDiff(diffs, 'Canonical ID', existing.canonicalId, incoming.canonicalId);
  pushTextDiff(diffs, 'Migrated timestamp', existing.migratedAt, incoming.migratedAt);
  return ensureFallbackDiff(diffs, existing, incoming);
}
