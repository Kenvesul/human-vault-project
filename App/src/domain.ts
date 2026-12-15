import { EPOCHS, MAJORS, SCHEMA_VERSION, SENSES, TAGS } from './model.ts';
import type { Claim, Diagnostic, EvidenceTier, GlossaryEntry, LegacyAlias, MediaRef, ReviewRecord, TaxonomyProposal, Vault, VaultNode } from './model.ts';
import { sameRecord } from './repository.ts';

const NODE_ID = /^[PAFMCES][A-Z](?:\d{6}|[A-Z]\d{5})$/;
const GLOSSARY_ID = /^G-\d{5,}$/;
const ORCID_ID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const ISO_DATE_OR_TIMESTAMP = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const now = () => new Date().toISOString();
const uniqueId = () => crypto.randomUUID();

export function emptyClaim(reason = 'Not yet documented'): Claim {
  return { text: null, unknownReason: reason.trim() || 'Not yet documented', sourceIds: [], origin: 'human', confidence: 'unknown', contributor: '', modelVersion: '', acceptedBy: '' };
}

function nodeSerial(id: string): number {
  const suffix = id.slice(2);
  return /^\d{6}$/.test(suffix) ? Number(suffix) : 1_000_000 + (suffix.charCodeAt(0) - 65) * 100_000 + Number(suffix.slice(1));
}

export function nextNodeId(nodes: VaultNode[], prefix = 'PA'): string {
  if (!/^[PAFMCES][A-Z]$/.test(prefix)) throw new Error('Choose a valid two-letter node prefix.');
  let next = 1;
  for (const node of nodes) if (NODE_ID.test(node.id) && node.id.startsWith(prefix)) next = Math.max(next, nodeSerial(node.id) + 1);
  if (next > 3_599_999) throw new Error(`Node prefix ${prefix} has no remaining identifiers.`);
  if (next < 1_000_000) return prefix + String(next).padStart(6, '0');
  const overflow = next - 1_000_000;
  return prefix + String.fromCharCode(65 + Math.floor(overflow / 100_000)) + String(overflow % 100_000).padStart(5, '0');
}

function latest<T extends { id: string; version: number }>(records: T[]): T[] {
  const entries = new Map<string, T>();
  for (const record of records) if (!entries.has(record.id) || entries.get(record.id)!.version < record.version) entries.set(record.id, record);
  return [...entries.values()];
}

export function latestNodes(vault: Vault, includeArchived = false): VaultNode[] {
  return latest(vault.nodes).filter(node => includeArchived || !node.archived);
}

export function latestGlossary(vault: Vault, includeRejected = false): GlossaryEntry[] {
  return latest(vault.glossary).filter(entry => includeRejected || (!entry.archived && entry.state !== 'rejected'));
}

export function latestTaxonomyProposals(vault: Vault): TaxonomyProposal[] {
  return latest(vault.taxonomyProposals ?? []);
}

export function resolveNodeRevision(vault: Vault, nodeId: string, version: number | null): VaultNode | undefined {
  if (version === null) {
    let latestMatch: VaultNode | undefined;
    for (const node of vault.nodes) {
      if (node.id === nodeId && (!latestMatch || node.version > latestMatch.version)) latestMatch = node;
    }
    return latestMatch;
  }
  return vault.nodes.find(node => node.id === nodeId && node.version === version);
}

export function appendModelVersion(priorModel: string, nextModel: string): string {
  const prior = priorModel.trim();
  const next = nextModel.trim();
  if (!prior) return next;
  if (!next || prior === next) return prior;
  const parts = prior.split(' -> ').map(item => item.trim()).filter(Boolean);
  if (parts.includes(next)) return prior;
  return [...parts, next].join(' -> ');
}

function modelTokens(modelVersion: string): string[] {
  return modelVersion.split(' -> ').map(item => item.trim()).filter(Boolean);
}

export function claimMateriallyChanged(prev: Claim, next: Claim, prevContext = '', nextContext = ''): boolean {
  if ((prev.text ?? null) !== (next.text ?? null)) return true;
  if (prev.text === null && prev.unknownReason.trim() !== next.unknownReason.trim()) return true;
  if (!sameRecord(prev.sourceIds, next.sourceIds)) return true;
  if (prev.origin !== next.origin) return true;
  if (prev.contributor.trim() !== next.contributor.trim()) return true;
  if (prev.modelVersion.trim() !== next.modelVersion.trim()) return true;
  if (prev.confidence !== next.confidence) return true;
  if ((prev.confidenceRationale ?? '').trim() !== (next.confidenceRationale ?? '').trim()) return true;
  if (prevContext !== nextContext) return true;
  return false;
}

export function reconcileClaimAcceptance(prev: Claim | undefined, next: Claim, prevContext = '', nextContext = ''): Claim {
  if (next.origin !== 'ai-inferred') return next;
  if (!prev) {
    return next.acceptedBy.trim() ? { ...next, acceptedBy: '' } : next;
  }
  if (prev.acceptedBy.trim() && next.acceptedBy === prev.acceptedBy && claimMateriallyChanged(prev, next, prevContext, nextContext)) {
    return { ...next, acceptedBy: '' };
  }
  return next;
}

function claimContextForEntry(entry: VaultNode | GlossaryEntry, path: string): string {
  if (!('steps' in entry)) return '';
  const resourceMatch = /^(inputs|outputs)\[(\d+)\]\.specification$/.exec(path);
  if (resourceMatch) {
    const kind = resourceMatch[1] as 'inputs' | 'outputs';
    const item = entry[kind][Number(resourceMatch[2])];
    return `${item.glossaryId}:${item.quantity.trim()}:${item.unit.trim()}`;
  }
  const failureMatch = /^steps\[(\d+)\]\.failures\[(\d+)\]\./.exec(path);
  if (failureMatch) {
    const step = entry.steps[Number(failureMatch[1])];
    const failure = step?.failures[Number(failureMatch[2])];
    return failure ? failure.severity : '';
  }
  return '';
}

function lineageKeyMap(entry: VaultNode | GlossaryEntry): Map<string, { claim: Claim; context: string; path: string }> {
  const map = new Map<string, { claim: Claim; context: string; path: string }>();
  for (const item of lineageClaims(entry)) {
    map.set(item.key, { claim: item.claim, context: claimContextForEntry(entry, item.path), path: item.path });
  }
  return map;
}

export function reconcileNodeAiAcceptance(previous: VaultNode | undefined, next: VaultNode): VaultNode {
  if (!previous) return next;
  const prevMap = lineageKeyMap(previous);
  const updated = structuredClone(next);
  const reconcile = (key: string, claim: Claim, context = '') => {
    const prevItem = prevMap.get(key);
    return reconcileClaimAcceptance(prevItem?.claim, claim, prevItem?.context ?? '', context);
  };
  updated.summary = reconcile('summary', updated.summary);
  updated.outputSpecification = reconcile('outputSpecification', updated.outputSpecification);
  updated.inputs = updated.inputs.map(r => ({
    ...r,
    specification: reconcile(`inputs:${encodeURIComponent(r.glossaryId)}.specification`, r.specification, `${r.glossaryId}:${r.quantity.trim()}:${r.unit.trim()}`),
  }));
  updated.outputs = updated.outputs.map(r => ({
    ...r,
    specification: reconcile(`outputs:${encodeURIComponent(r.glossaryId)}.specification`, r.specification, `${r.glossaryId}:${r.quantity.trim()}:${r.unit.trim()}`),
  }));
  updated.safety = updated.safety.map((c, idx) => reconcile(`safety[${idx}]`, c));
  updated.successCriteria = updated.successCriteria.map((c, idx) => reconcile(`successCriteria[${idx}]`, c));
  updated.steps = updated.steps.map(step => {
    const stepPrefix = `steps:${encodeURIComponent(step.id)}`;
    return {
      ...step,
      instructions: reconcile(`${stepPrefix}.instructions`, step.instructions),
      cues: Object.fromEntries(Object.entries(step.cues).map(([sense, cue]) => [sense, cue ? reconcile(`${stepPrefix}.cues.${sense}`, cue) : cue])),
      failures: step.failures.map(f => {
        const fPrefix = `failures:${encodeURIComponent(f.id)}`;
        return {
          ...f,
          description: reconcile(`${fPrefix}.description`, f.description, f.severity),
          cause: reconcile(`${fPrefix}.cause`, f.cause, f.severity),
          resolution: reconcile(`${fPrefix}.resolution`, f.resolution, f.severity),
        };
      }),
    };
  });
  return updated;
}

export function reconcileGlossaryAiAcceptance(previous: GlossaryEntry | undefined, next: GlossaryEntry): GlossaryEntry {
  if (!previous) return next;
  const prevMap = lineageKeyMap(previous);
  const updated = structuredClone(next);
  const prevDef = prevMap.get('definition');
  updated.definition = reconcileClaimAcceptance(prevDef?.claim, updated.definition, prevDef?.context ?? '', '');
  updated.substitutions = updated.substitutions.map((sub, idx) => {
    const prevSub = prevMap.get(`substitutions[${idx}]`);
    return reconcileClaimAcceptance(prevSub?.claim, sub, prevSub?.context ?? '', '');
  });
  return updated;
}

export function createNode(vault: Vault, prefix = 'PA'): VaultNode {
  return { id: nextNodeId(vault.nodes, prefix), revisionId: uniqueId(), version: 1, title: '', epoch: 'Paleolithic', tags: [], summary: emptyClaim(), inputs: [], outputs: [], tools: [], steps: [], safety: [], successCriteria: [], outputSpecification: emptyClaim(), dependencies: [], media: [], author: '', archived: false, createdAt: now(), changeNote: 'Initial draft' };
}

export function reviseNode(node: VaultNode, changeNote = ''): VaultNode {
  return { ...structuredClone(node), revisionId: uniqueId(), version: node.version + 1, createdAt: now(), changeNote };
}

function safeUrl(value: string): boolean {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}

type RecordValue = Record<string, unknown>;
function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

/** Runtime validation deliberately precedes every semantic traversal. */
function shapeDiagnostics(value: unknown): Diagnostic[] {
  const result: Diagnostic[] = [];
  const error = (path: string, message: string) => { result.push({ severity: 'error', path, message }); };
  const object = (value: unknown, path: string): value is RecordValue => { if (!record(value)) { error(path, 'Expected an object.'); return false; } return true; };
  const string = (value: unknown, path: string, required = false): value is string => { if (typeof value !== 'string' || (required && !value.trim())) { error(path, required ? 'Expected a nonempty string.' : 'Expected a string.'); return false; } return true; };
  const number = (value: unknown, path: string, minimum = 0, integer = true) => { if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value)) || value < minimum) error(path, `Expected a finite ${integer ? 'safe integer' : 'number'} at least ${minimum}.`); };
  const bool = (value: unknown, path: string) => { if (typeof value !== 'boolean') error(path, 'Expected a boolean.'); };
  const enumeration = (value: unknown, options: readonly string[], path: string) => { if (typeof value !== 'string' || !options.includes(value)) error(path, `Expected one of: ${options.join(', ')}.`); };
  const array = (value: unknown, path: string, visit: (item: unknown, path: string) => void) => { if (!Array.isArray(value)) { error(path, 'Expected an array.'); return; } value.forEach((item, index) => visit(item, `${path}[${index}]`)); };
  const strings = (value: unknown, path: string) => array(value, path, (item, at) => { string(item, at, true); });
  const date = (value: unknown, path: string) => { if (string(value, path, true) && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))) error(path, 'Expected an ISO 8601 timestamp with a time zone.'); };
  const url = (value: unknown, path: string) => { if (string(value, path) && value && !safeUrl(value)) error(path, 'Use an HTTP or HTTPS URL without embedded credentials.'); };
  const claim = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    if (value.text !== null && string(value.text, `${path}.text`) && !value.text.trim()) error(`${path}.text`, 'Blank claim text must be recorded as Unknown with an explicit reason.');
    string(value.unknownReason, `${path}.unknownReason`, value.text === null);
    strings(value.sourceIds, `${path}.sourceIds`);
    enumeration(value.origin, ['human', 'ai-inferred', 'legacy'], `${path}.origin`);
    enumeration(value.confidence, ['unknown', 'low', 'medium', 'high'], `${path}.confidence`);
    if (value.confidenceRationale !== undefined) string(value.confidenceRationale, `${path}.confidenceRationale`);
    for (const key of ['contributor', 'modelVersion', 'acceptedBy']) string(value[key], `${path}.${key}`);
    if (typeof value.modelVersion === 'string' && value.modelVersion.trim() && value.origin !== 'ai-inferred') error(`${path}.origin`, 'A claim carrying model provenance must retain its AI-inferred origin.');
  };
  const media = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    enumeration(value.type, ['youtube', 'self-hosted', 'archive-org', 'partner', 'search-query'], `${path}.type`);
    if (string(value.ref, `${path}.ref`, true) && value.type !== 'search-query') {
      if (value.type === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(value.ref)) { /* Bare YouTube video identifier. */ }
      else if (!safeUrl(value.ref)) error(`${path}.ref`, 'Use a safe HTTP or HTTPS media URL.');
      else if (value.type === 'youtube') { const host = new URL(value.ref).hostname; if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(host)) error(`${path}.ref`, 'YouTube media requires a YouTube URL or video identifier.'); }
    }
    number(value.timestampSeconds, `${path}.timestampSeconds`, 0, false);
  };
  const revision = (value: RecordValue, path: string, isNode: boolean) => {
    if (string(value.id, `${path}.id`, true) && (isNode ? !NODE_ID.test(value.id) || nodeSerial(value.id) < 1 : !GLOSSARY_ID.test(value.id) || !Number.isSafeInteger(Number(value.id.slice(2))) || Number(value.id.slice(2)) < 1)) error(`${path}.id`, isNode ? 'Expected a canonical node ID, such as PA000001 or PAA00000.' : 'Expected a glossary ID, such as G-00001.');
    string(value.revisionId, `${path}.revisionId`, true); number(value.version, `${path}.version`, 1); bool(value.archived, `${path}.archived`); date(value.createdAt, `${path}.createdAt`); string(value.changeNote, `${path}.changeNote`);
  };
  const resource = (value: unknown, path: string) => { if (!object(value, path)) return; string(value.glossaryId, `${path}.glossaryId`, true); string(value.quantity, `${path}.quantity`); string(value.unit, `${path}.unit`); claim(value.specification, `${path}.specification`); };
  const node = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    revision(value, path, true); string(value.title, `${path}.title`); enumeration(value.epoch, EPOCHS, `${path}.epoch`); array(value.tags, `${path}.tags`, (tag, at) => enumeration(tag, TAGS, at));
    claim(value.summary, `${path}.summary`); claim(value.outputSpecification, `${path}.outputSpecification`); string(value.author, `${path}.author`);
    array(value.inputs, `${path}.inputs`, resource); array(value.outputs, `${path}.outputs`, resource); strings(value.tools, `${path}.tools`);
    array(value.safety, `${path}.safety`, claim); array(value.successCriteria, `${path}.successCriteria`, claim); array(value.media, `${path}.media`, media);
    array(value.dependencies, `${path}.dependencies`, (dependency, at) => { if (!object(dependency, at)) return; string(dependency.nodeId, `${at}.nodeId`, true); enumeration(dependency.type, ['prerequisite', 'improves'], `${at}.type`); if (dependency.version !== null) number(dependency.version, `${at}.version`, 1); });
    array(value.steps, `${path}.steps`, (step, at) => {
      if (!object(step, at)) return;
      string(step.id, `${at}.id`, true); string(step.title, `${at}.title`); claim(step.instructions, `${at}.instructions`); array(step.media, `${at}.media`, media);
      if (object(step.cues, `${at}.cues`)) for (const [sense, cue] of Object.entries(step.cues)) { if (!(SENSES as readonly string[]).includes(sense)) error(`${at}.cues.${sense}`, 'Unknown sensory cue.'); else claim(cue, `${at}.cues.${sense}`); }
      array(step.failures, `${at}.failures`, (failure, failureAt) => { if (!object(failure, failureAt)) return; string(failure.id, `${failureAt}.id`, true); enumeration(failure.severity, ['Low', 'Medium', 'High'], `${failureAt}.severity`); for (const key of ['description', 'cause', 'resolution']) claim(failure[key], `${failureAt}.${key}`); });
    });
  };
  if (!object(value, 'vault')) return result;
  if (value.schemaVersion !== SCHEMA_VERSION) error('schemaVersion', 'Unsupported schema version.');
  string(value.workspaceId, 'workspaceId', true); number(value.revision, 'revision'); date(value.updatedAt, 'updatedAt');
  array(value.nodes, 'nodes', node);
  array(value.glossary, 'glossary', (entry, at) => { if (!object(entry, at)) return; revision(entry, at, false); string(entry.name, `${at}.name`); enumeration(entry.category, ['Material', 'Tool', 'Process', 'Concept'], `${at}.category`); claim(entry.definition, `${at}.definition`); strings(entry.aliases, `${at}.aliases`); strings(entry.regionalVariants, `${at}.regionalVariants`); array(entry.substitutions, `${at}.substitutions`, claim); enumeration(entry.state, ['proposed', 'accepted', 'rejected'], `${at}.state`); string(entry.reviewedBy, `${at}.reviewedBy`); });
  array(value.sources, 'sources', (source, at) => { if (!object(source, at)) return; for (const key of ['id', 'title', 'authors', 'locator', 'license', 'notes']) string(source[key], `${at}.${key}`, key === 'id'); url(source.url, `${at}.url`); enumeration(source.kind, ['paper', 'book', 'video', 'field-report', 'expert-testimony', 'standard', 'other'], `${at}.kind`); enumeration(source.rights, ['unknown', 'reference-only', 'reuse-permitted'], `${at}.rights`); if (source.accessedAt !== '') date(source.accessedAt, `${at}.accessedAt`); });
  array(value.reviews, 'reviews', (review, at) => {
    if (!object(review, at)) return;
    for (const key of ['id', 'revisionId', 'reviewer', 'qualification', 'notes', 'conditions', 'measurements', 'deviations']) string(review[key], `${at}.${key}`, ['id', 'revisionId'].includes(key));
    enumeration(review.kind, ['expert', 'replication'], `${at}.kind`);
    enumeration(review.outcome, ['approved', 'changes-requested', 'successful', 'unsuccessful'], `${at}.outcome`);
    bool(review.independent, `${at}.independent`);
    date(review.createdAt, `${at}.createdAt`);
    url(review.evidenceUrl, `${at}.evidenceUrl`);
    if (review.observedAt !== undefined && review.observedAt !== '') { if (string(review.observedAt, `${at}.observedAt`, true) && (!ISO_DATE_OR_TIMESTAMP.test(review.observedAt) || !Number.isFinite(Date.parse(review.observedAt)))) error(`${at}.observedAt`, 'Expected an ISO date (YYYY-MM-DD) or ISO 8601 timestamp.'); }
    if (review.uncertainty !== undefined) string(review.uncertainty, `${at}.uncertainty`);
    if (review.orcid !== undefined && review.orcid !== '') { if (string(review.orcid, `${at}.orcid`, true) && !ORCID_ID.test(review.orcid.trim())) error(`${at}.orcid`, 'Expected an ORCID iD formatted like 0000-0000-0000-0000.'); }
  });
  if (value.taxonomyProposals !== undefined) array(value.taxonomyProposals, 'taxonomyProposals', (proposal, at) => {
    if (!object(proposal, at)) return;
    for (const key of ['id', 'revisionId', 'value', 'rationale', 'proposer', 'reviewedBy', 'reviewNote']) string(proposal[key], `${at}.${key}`, ['id', 'revisionId', 'value', 'rationale', 'proposer'].includes(key));
    number(proposal.version, `${at}.version`, 1);
    enumeration(proposal.kind, ['tag', 'epoch', 'sub-block'], `${at}.kind`);
    if (proposal.kind === 'sub-block') enumeration(proposal.branch, Object.keys(MAJORS), `${at}.branch`);
    else if (proposal.branch !== undefined) enumeration(proposal.branch, Object.keys(MAJORS), `${at}.branch`);
    enumeration(proposal.state, ['proposed', 'accepted', 'rejected'], `${at}.state`);
    date(proposal.createdAt, `${at}.createdAt`);
  });
  if (value.legacyAliases !== undefined) array(value.legacyAliases, 'legacyAliases', (alias, at) => {
    if (!object(alias, at)) return;
    string(alias.legacyId, `${at}.legacyId`, true);
    string(alias.canonicalId, `${at}.canonicalId`, true);
    enumeration(alias.kind, ['node', 'glossary'], `${at}.kind`);
    date(alias.migratedAt, `${at}.migratedAt`);
  });
  if (object(value.positions, 'positions')) for (const [id, point] of Object.entries(value.positions)) { if (!NODE_ID.test(id)) error(`positions.${id}`, 'Position key must be a node identifier.'); if (object(point, `positions.${id}`)) { number(point.x, `positions.${id}.x`, -Number.MAX_VALUE, false); number(point.y, `positions.${id}.y`, -Number.MAX_VALUE, false); } }
  return result;
}

function claimsOf(node: VaultNode): [string, Claim][] {
  const claims: [string, Claim][] = [['summary', node.summary], ['outputSpecification', node.outputSpecification]];
  for (const kind of ['inputs', 'outputs'] as const) node[kind].forEach((resource, index) => claims.push([`${kind}[${index}].specification`, resource.specification]));
  for (const kind of ['safety', 'successCriteria'] as const) node[kind].forEach((claim, index) => claims.push([`${kind}[${index}]`, claim]));
  node.steps.forEach((step, index) => { const at = `steps[${index}]`; claims.push([`${at}.instructions`, step.instructions]); for (const [sense, claim] of Object.entries(step.cues)) claims.push([`${at}.cues.${sense}`, claim]); step.failures.forEach((failure, index) => { for (const key of ['description', 'cause', 'resolution'] as const) claims.push([`${at}.failures[${index}].${key}`, failure[key]]); }); });
  return claims;
}

function claimDiagnostics(claim: Claim, vault: Vault, path: string, reportUnknown = true, staleAccepted = false): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const warn = (message: string) => diagnostics.push({ severity: 'warning', path, message });
  for (const id of claim.sourceIds) if (!vault.sources.some(source => source.id === id)) diagnostics.push({ severity: 'error', path: `${path}.sourceIds`, message: `Source ${id} does not exist.` });
  if (new Set(claim.sourceIds).size !== claim.sourceIds.length) diagnostics.push({ severity: 'error', path: `${path}.sourceIds`, message: 'Source references must be unique.' });
  if (!claim.text?.trim()) { if (reportUnknown) warn(`Unknown: ${claim.unknownReason || 'No content provided'}.`); return diagnostics; }
  if (!claim.sourceIds.length) warn('This claim has no supporting source.');
  if (!claim.contributor.trim()) warn('Record the contributor responsible for this claim.');
  if (claim.confidence === 'unknown') warn('Record the confidence in this claim.');
  if (claim.origin === 'legacy') warn('Legacy content has not been reviewed and re-authored with provenance.');
  if (claim.origin === 'ai-inferred' && (!claim.acceptedBy.trim() || !claim.modelVersion.trim() || staleAccepted)) warn('AI-inferred content needs a model version and named human acceptance.');
  for (const id of claim.sourceIds) { const source = vault.sources.find(source => source.id === id); if (source && (!source.title.trim() || !source.authors.trim() || !source.locator.trim() || (!source.url && source.kind !== 'book'))) warn(`Source ${id} needs a title, authors, locator, and retrievable reference.`); }
  return diagnostics;
}

function contentDiagnostics(node: VaultNode, vault: Vault, reportUnknown = true, staleSet?: ReadonlySet<string>): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const warn = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  if (!node.title.trim()) warn('title', 'Give this node a descriptive title.');
  if (!node.author.trim()) warn('author', 'Record the author of this revision.');
  if (!node.tags.length) warn('tags', 'Choose at least one approved tag.');
  if (!node.steps.length) warn('steps', 'Document at least one procedure step.');
  if (!node.outputs.length) warn('outputs', 'Document at least one output.');
  if (!node.safety.length) warn('safety', 'Document safety considerations or explain why none apply.');
  if (!node.successCriteria.length) warn('successCriteria', 'Document measurable success criteria.');
  for (const [path, claim] of claimsOf(node)) diagnostics.push(...claimDiagnostics(claim, vault, path, reportUnknown, Boolean(staleSet?.has(`${node.revisionId}:${path}`))));
  node.steps.forEach((step, index) => { if (!step.title.trim()) warn(`steps[${index}].title`, 'Name this procedure step.'); if (!Object.keys(step.cues).length) warn(`steps[${index}].cues`, 'Document sensory observations or their limitations.'); if (!step.failures.length) warn(`steps[${index}].failures`, 'Document failure modes or their limitations.'); });
  for (const kind of ['inputs', 'outputs'] as const) node[kind].forEach((resource, index) => { if (!resource.quantity.trim() || !resource.unit.trim()) warn(`${kind}[${index}]`, 'Record a quantity and unit, or explicitly state not applicable.'); });
  const glossary = new Map(latestGlossary(vault, true).map(entry => [entry.id, entry]));
  const ids = [...node.inputs.map(item => item.glossaryId), ...node.outputs.map(item => item.glossaryId), ...node.tools];
  for (const id of new Set(ids)) { const entry = glossary.get(id); if (entry?.state === 'proposed') warn('glossary', `Glossary term ${id} is awaiting review.`); if (entry) { diagnostics.push(...claimDiagnostics(entry.definition, vault, `glossary.${id}.definition`, reportUnknown, Boolean(staleSet?.has(`${entry.revisionId}:definition`)))); if (entry.state === 'accepted' && !entry.reviewedBy.trim()) warn('glossary', `Glossary term ${id} has no recorded reviewer.`); } }
  return diagnostics;
}

function reviewComplete(review: ReviewRecord): boolean {
  return !!(review.reviewer.trim() && review.qualification.trim() && review.notes.trim() && review.independent && (review.kind !== 'replication' || (review.conditions.trim() && review.measurements.trim() && review.deviations.trim() && safeUrl(review.evidenceUrl))));
}

/** Stable nested IDs survive reordering; list-only fields use their documented slot. */
function lineageClaims(entry: VaultNode | GlossaryEntry): { key: string; path: string; claim: Claim }[] {
  if (!('steps' in entry)) return [{ key: 'definition', path: 'definition', claim: entry.definition }, ...entry.substitutions.map((claim, index) => ({ key: `substitutions[${index}]`, path: `substitutions[${index}]`, claim }))];
  return claimsOf(entry).map(([path, claim]) => {
    let key = path;
    const stepMatch = /^steps\[(\d+)\]/.exec(path);
    if (stepMatch) {
      const step = entry.steps[Number(stepMatch[1])];
      key = path.replace(stepMatch[0], `steps:${encodeURIComponent(step.id)}`);
      const failureMatch = /\.failures\[(\d+)\]/.exec(path);
      // Failure IDs are unique across the revision, including when moved between steps.
      if (failureMatch) key = path.replace(stepMatch[0] + failureMatch[0], `failures:${encodeURIComponent(step.failures[Number(failureMatch[1])].id)}`);
    }
    const resourceMatch = /^(inputs|outputs)\[(\d+)\]/.exec(path);
    if (resourceMatch) { const kind = resourceMatch[1] as 'inputs' | 'outputs'; key = path.replace(resourceMatch[0], `${kind}:${encodeURIComponent(entry[kind][Number(resourceMatch[2])].glossaryId)}`); }
    return { key, path, claim };
  });
}

/**
 * Origin is lineage, not the identity of the latest editor. A human rewrite of
 * an AI-derived field must keep the AI label; acceptance records the human work.
 * Supporting arbitrary mixed-origin replacements needs an explicit future
 * lineage schema, so existing fields conservatively retain their ancestry.
 */
function aiLineageDiagnostics(history: (VaultNode | GlossaryEntry)[], collection: string, indices: Map<string, number>, staleSet?: Set<string>): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const byLocation = new Map<string, Claim>();
  const byLocationContext = new Map<string, string>();
  const byLocationModels = new Map<string, Set<string>>();
  const byText = new Map<string, Claim>();
  const previousClaims = new Map<string, Claim>();
  const previousAccepted = new Map<string, { claim: Claim; context: string }>();
  for (const entry of history) {
    const claims = lineageClaims(entry);
    for (const { key, path, claim } of claims) {
      // Identical wording can have independent human provenance already present
      // at this field; only newly introduced/moved text inherits another field.
      const previous = previousClaims.get(key);
      const text = claim.text?.trim();
      const inherited = byLocation.get(key) ?? (text && previous?.text?.trim() !== text ? byText.get(text) : undefined);
      const priorModels = byLocationModels.get(key);
      const currentModels = new Set(modelTokens(claim.modelVersion));
      const droppedModel = priorModels ? [...priorModels].some(m => !currentModels.has(m)) : false;
      if (inherited && (claim.origin !== 'ai-inferred' || (inherited.modelVersion.trim() && !claim.modelVersion.trim()) || droppedModel)) {
        const message = droppedModel
          ? 'AI-derived claim lineage cannot remove or overwrite prior model attribution; retain or append replacement model provenance (e.g. "prior-model -> new-model").'
          : 'AI-derived claim lineage cannot be removed in a later revision. Retain AI origin and model provenance; record human acceptance separately.';
        diagnostics.push({ severity: 'error', path: `${collection}[${indices.get(entry.revisionId)}].${path}`, message });
      }
      if (claim.origin === 'ai-inferred' && claim.text?.trim() && claim.acceptedBy.trim()) {
        const currentContext = claimContextForEntry(entry, path);
        const priorAcc = previousAccepted.get(key);
        const prevLoc = byLocation.get(key);
        const prevLocCtx = byLocationContext.get(key) ?? '';
        if (prevLoc && prevLoc.acceptedBy.trim() === claim.acceptedBy.trim() && claimMateriallyChanged(prevLoc, claim, prevLocCtx, currentContext)) {
          staleSet?.add(`${entry.revisionId}:${path}`);
          diagnostics.push({ severity: 'warning', path: `${collection}[${indices.get(entry.revisionId)}].${path}`, message: 'AI-inferred claim changed since prior acceptance; renewed human acceptance is required.' });
        } else if (!prevLoc && priorAcc && priorAcc.claim.acceptedBy.trim() === claim.acceptedBy.trim() && claimMateriallyChanged(priorAcc.claim, claim, priorAcc.context, currentContext)) {
          staleSet?.add(`${entry.revisionId}:${path}`);
          diagnostics.push({ severity: 'warning', path: `${collection}[${indices.get(entry.revisionId)}].${path}`, message: 'AI-derived claim lineage changed since prior acceptance; renewed human acceptance is required.' });
        }
      }
    }
    for (const { key, path, claim } of claims) {
      const ctx = claimContextForEntry(entry, path);
      previousClaims.set(key, claim);
      if (claim.origin === 'ai-inferred') {
        byLocation.set(key, claim);
        byLocationContext.set(key, ctx);
        const models = byLocationModels.get(key) ?? new Set<string>();
        for (const token of modelTokens(claim.modelVersion)) models.add(token);
        if (models.size) byLocationModels.set(key, models);
        if (claim.text?.trim()) byText.set(claim.text.trim(), claim);
        if (claim.acceptedBy.trim()) previousAccepted.set(key, { claim, context: ctx });
      }
    }
  }
  return diagnostics;
}

export function findStaleAcceptedClaims(vault: Vault): Set<string> {
  const staleSet = new Set<string>();
  for (const [collection, records] of [['nodes', vault.nodes], ['glossary', vault.glossary]] as const) {
    const byId = new Map<string, (VaultNode | GlossaryEntry)[]>();
    const indices = new Map(records.map((entry, index) => [entry.revisionId, index]));
    for (const item of records) {
      const list = byId.get(item.id) ?? [];
      list.push(item);
      byId.set(item.id, list);
    }
    for (const [, list] of byId) {
      const history = list.sort((a, b) => a.version - b.version);
      aiLineageDiagnostics(history, collection, indices, staleSet);
    }
  }
  return staleSet;
}

export interface ClaimDecisionHistoryItem {
  version: number;
  acceptedBy: string;
  text: string | null;
  unknownReason: string;
  sourceIds: string[];
  modelVersion: string;
  createdAt: string;
}

export function getClaimAcceptanceHistory(vault: Vault, entityType: 'node' | 'glossary', entityId: string): Map<string, ClaimDecisionHistoryItem[]> {
  const result = new Map<string, ClaimDecisionHistoryItem[]>();
  const history = (entityType === 'node'
    ? vault.nodes.filter(n => n.id === entityId)
    : vault.glossary.filter(g => g.id === entityId)
  ).sort((a, b) => a.version - b.version);
  for (const rev of history) {
    for (const { key, claim } of lineageClaims(rev)) {
      if (!claim.acceptedBy.trim()) continue;
      const list = result.get(key) ?? [];
      const prev = list[list.length - 1];
      if (!prev || prev.acceptedBy !== claim.acceptedBy || prev.text !== claim.text || !sameRecord(prev.sourceIds, claim.sourceIds)) {
        list.push({ version: rev.version, acceptedBy: claim.acceptedBy, text: claim.text, unknownReason: claim.unknownReason, sourceIds: [...claim.sourceIds], modelVersion: claim.modelVersion, createdAt: rev.createdAt });
        result.set(key, list);
      }
    }
  }
  return result;
}

function semanticDiagnostics(vault: Vault): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const staleSet = new Set<string>();
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const warning = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  const seen = new Set<string>();
  for (const [collection, records] of [['nodes', vault.nodes], ['glossary', vault.glossary]] as const) {
    const byId = new Map<string, number[]>();
    const indices = new Map(records.map((entry, index) => [entry.revisionId, index]));
    records.forEach((item, index) => { if (seen.has(item.revisionId)) error(`${collection}[${index}].revisionId`, 'Revision identifiers must be globally unique.'); seen.add(item.revisionId); const versions = byId.get(item.id) ?? []; versions.push(item.version); byId.set(item.id, versions); });
    for (const [id, versions] of byId) {
      versions.sort((a, b) => a - b);
      if (versions.some((version, index) => version !== index + 1)) error(collection, `Revision history for ${id} must contain each version from 1 exactly once.`);
      const history = records.filter(item => item.id === id).sort((a, b) => a.version - b.version);
      if (history.some((item, index) => index > 0 && Date.parse(item.createdAt) < Date.parse(history[index - 1].createdAt))) error(collection, `Revision timestamps for ${id} must not run backwards.`);
      diagnostics.push(...aiLineageDiagnostics(history, collection, indices, staleSet));
    }
  }
  for (const [collection, records] of [['sources', vault.sources], ['reviews', vault.reviews]] as const) { const ids = new Set<string>(); records.forEach((item, index) => { if (ids.has(item.id)) error(`${collection}[${index}].id`, 'Identifiers must be unique within this collection.'); ids.add(item.id); }); }
  const latestNodeMap = new Map(latestNodes(vault, true).map(node => [node.id, node]));
  const nodeRevisionMap = new Map(vault.nodes.map(node => [node.revisionId, node]));
  const pinnedMap = new Map(vault.nodes.map(node => [`${node.id}@${node.version}`, node]));
  const glossary = new Map(latestGlossary(vault, true).map(entry => [entry.id, entry]));
  const adjacency = new Map<string, string[]>();
  vault.nodes.forEach((node, index) => {
    const at = `nodes[${index}]`;
    const isCurrent = latestNodeMap.get(node.id) === node && !node.archived;
    const nestedIds = new Set<string>();
    node.steps.forEach((step, index) => { for (const item of [step, ...step.failures]) { if (nestedIds.has(item.id)) error(`${at}.steps[${index}]`, 'Step and failure identifiers must be unique within a revision.'); nestedIds.add(item.id); } });
    if (new Set(node.tags).size !== node.tags.length) error(`${at}.tags`, 'Tags must be unique.');
    if (new Set(node.tools).size !== node.tools.length) error(`${at}.tools`, 'Tool references must be unique.');
    for (const kind of ['inputs', 'outputs'] as const) if (new Set(node[kind].map(item => item.glossaryId)).size !== node[kind].length) error(`${at}.${kind}`, 'Resource references must be unique within this list.');
    for (const id of [...node.inputs.map(item => item.glossaryId), ...node.outputs.map(item => item.glossaryId), ...node.tools]) { const entry = glossary.get(id); if (!entry) error(`${at}.glossary`, `Glossary term ${id} does not exist.`); else if (isCurrent && (entry.archived || entry.state === 'rejected')) error(`${at}.glossary`, `Active node references unavailable glossary term ${id}.`); }
    for (const id of node.tools) if (glossary.has(id) && glossary.get(id)!.category !== 'Tool') error(`${at}.tools`, `Glossary term ${id} is not a tool.`);
    const dependencyIds = new Set<string>();
    const edges: string[] = [];
    node.dependencies.forEach((dependency, depIndex) => {
      const path = `${at}.dependencies[${depIndex}]`;
      const dependencyKey = `${dependency.nodeId}:${dependency.type}`;
      if (dependencyIds.has(dependencyKey)) error(path, 'A dependency of this type already exists for this node.');
      dependencyIds.add(dependencyKey);
      const target = dependency.version === null ? latestNodeMap.get(dependency.nodeId) : pinnedMap.get(`${dependency.nodeId}@${dependency.version}`);
      if (!target) error(path, `Dependency target ${dependency.nodeId}${dependency.version === null ? '' : ` version ${dependency.version}`} does not exist.`);
      else { if (isCurrent && target.archived) error(path, 'An active node cannot depend on an archived revision. Pin an earlier available revision.'); if (dependency.type === 'prerequisite') edges.push(target.revisionId); }
      if (dependency.type === 'prerequisite' && dependency.nodeId === node.id) error(path, 'A node cannot be its own prerequisite.');
    });
    adjacency.set(node.revisionId, edges);
    for (const diagnostic of contentDiagnostics(node, vault, true, staleSet)) diagnostics.push({ ...diagnostic, path: `${at}.${diagnostic.path}` });
  });
  // Iterative DFS keeps malformed or very large imports from exhausting the call stack.
  const colors = new Map<string, number>();
  for (const root of adjacency.keys()) {
    if (colors.get(root)) continue;
    const stack = [{ id: root, cursor: 0 }]; colors.set(root, 1);
    while (stack.length) { const frame = stack[stack.length - 1]; const targets = adjacency.get(frame.id) ?? []; if (frame.cursor >= targets.length) { colors.set(frame.id, 2); stack.pop(); continue; } const target = targets[frame.cursor++]; if (colors.get(target) === 1) error('nodes', `Prerequisite cycle includes ${nodeRevisionMap.get(target)?.id ?? target}. Improvement feedback links are allowed.`); else if (!colors.get(target)) { colors.set(target, 1); stack.push({ id: target, cursor: 0 }); } }
  }
  vault.glossary.forEach((entry, index) => { for (const diagnostic of claimDiagnostics(entry.definition, vault, `glossary[${index}].definition`, true, staleSet.has(`${entry.revisionId}:definition`))) diagnostics.push(diagnostic); entry.substitutions.forEach((claim, substitutionIndex) => diagnostics.push(...claimDiagnostics(claim, vault, `glossary[${index}].substitutions[${substitutionIndex}]`, true, staleSet.has(`${entry.revisionId}:substitutions[${substitutionIndex}]`)))); if (!entry.name.trim()) warning(`glossary[${index}].name`, 'Name this glossary term.'); if (entry.state === 'accepted' && !entry.reviewedBy.trim()) warning(`glossary[${index}].reviewedBy`, 'Accepted terms need a recorded human reviewer.'); });
  vault.reviews.forEach((review, index) => {
    const target = nodeRevisionMap.get(review.revisionId);
    if (!target) error(`reviews[${index}].revisionId`, 'The reviewed node revision does not exist.');
    else if (Date.parse(review.createdAt) < Date.parse(target.createdAt)) error(`reviews[${index}].createdAt`, 'Review timestamp cannot precede the reviewed revision.');
    if (review.kind === 'expert' && !['approved', 'changes-requested'].includes(review.outcome)) error(`reviews[${index}].outcome`, 'Expert review outcome must be approved or changes-requested.');
    if (review.kind === 'replication') {
      if (!['successful', 'unsuccessful'].includes(review.outcome)) error(`reviews[${index}].outcome`, 'Replication outcome must be successful or unsuccessful.');
      if (!vault.reviews.some(prior => prior.revisionId === review.revisionId && prior.kind === 'expert' && prior.outcome === 'approved' && reviewComplete(prior) && Date.parse(prior.createdAt) <= Date.parse(review.createdAt))) error(`reviews[${index}]`, 'Physical replication requires a complete independent expert approval of this exact revision recorded first.');
    }
    if (!reviewComplete(review)) warning(`reviews[${index}]`, 'Incomplete or non-independent evidence cannot raise an evidence tier.');
  });
  for (const id of Object.keys(vault.positions)) if (!latestNodeMap.has(id)) error(`positions.${id}`, 'The positioned node does not exist.');
  if (vault.taxonomyProposals?.length) {
    const proposalById = new Map<string, number[]>();
    vault.taxonomyProposals.forEach((proposal, index) => {
      if (seen.has(proposal.revisionId)) error(`taxonomyProposals[${index}].revisionId`, 'Revision identifiers must be globally unique.');
      seen.add(proposal.revisionId);
      const versions = proposalById.get(proposal.id) ?? [];
      versions.push(proposal.version);
      proposalById.set(proposal.id, versions);
      if (proposal.state !== 'proposed' && !proposal.reviewedBy.trim()) warning(`taxonomyProposals[${index}].reviewedBy`, 'Accepted or rejected taxonomy proposals need a recorded human reviewer.');
    });
    for (const [id, versions] of proposalById) {
      versions.sort((a, b) => a - b);
      if (versions.some((version, index) => version !== index + 1)) error('taxonomyProposals', `Revision history for taxonomy proposal ${id} must contain each version from 1 exactly once.`);
      const history = vault.taxonomyProposals.filter(item => item.id === id).sort((a, b) => a.version - b.version);
      if (history.some((item, index) => index > 0 && Date.parse(item.createdAt) < Date.parse(history[index - 1].createdAt))) error('taxonomyProposals', `Revision timestamps for taxonomy proposal ${id} must not run backwards.`);
    }
  }
  if (vault.legacyAliases?.length) {
    const aliasKeys = new Set<string>();
    const byLegacyKey = new Map<string, Set<string>>();
    const allNodeIds = new Set(vault.nodes.map(n => n.id));
    const allGlossaryIds = new Set(vault.glossary.map(g => g.id));
    vault.legacyAliases.forEach((alias, index) => {
      const key = `${alias.kind}:${alias.legacyId}->${alias.canonicalId}`;
      if (aliasKeys.has(key)) error(`legacyAliases[${index}]`, 'Legacy alias mappings must be unique.');
      aliasKeys.add(key);
      const legKey = `${alias.kind}:${alias.legacyId}`;
      const targets = byLegacyKey.get(legKey) ?? new Set<string>();
      targets.add(alias.canonicalId);
      byLegacyKey.set(legKey, targets);
      const validTarget = alias.kind === 'node' ? allNodeIds.has(alias.canonicalId) : allGlossaryIds.has(alias.canonicalId);
      if (!validTarget) warning(`legacyAliases[${index}]`, `Legacy alias target ${alias.canonicalId} (${alias.kind}) is absent from this workspace.`);
    });
    for (const [legKey, targets] of byLegacyKey) {
      if (targets.size > 1) warning('legacyAliases', `Legacy identifier ${legKey} maps ambiguously to multiple targets: ${[...targets].join(', ')}.`);
    }
  }
  return diagnostics;
}

export function validateVault(value: unknown): Diagnostic[] {
  try { const structural = shapeDiagnostics(value); return structural.length ? structural : semanticDiagnostics(value as Vault); }
  catch { return [{ severity: 'error', path: 'vault', message: 'The supplied data could not be read safely.' }]; }
}

export function validateNode(node: VaultNode, vault: Vault): Diagnostic[] {
  try {
    const existing = vault.nodes.findIndex(item => item.revisionId === node.revisionId);
    const nodes = existing < 0 ? [...vault.nodes, node] : vault.nodes.map((item, index) => index === existing ? node : item);
    const index = existing < 0 ? nodes.length - 1 : existing;
    const prefix = `nodes[${index}].`;
    return validateVault({ ...vault, nodes })
      .filter(diagnostic => diagnostic.path.startsWith(prefix) || diagnostic.path === 'nodes' || (!diagnostic.path.startsWith('nodes[') && diagnostic.severity === 'error'))
      .map(diagnostic => ({ ...diagnostic, path: diagnostic.path.startsWith(prefix) ? diagnostic.path.slice(prefix.length) : diagnostic.path }));
  } catch { return [{ severity: 'error', path: 'node', message: 'The node could not be read safely.' }]; }
}

export function getTierFromDiagnostics(node: VaultNode, vault: Vault, nodeDiagnostics: Diagnostic[], staleSet?: ReadonlySet<string>): EvidenceTier {
  const invalid = nodeDiagnostics.some(diagnostic => diagnostic.severity === 'error');
  return tierFromValidation(node, vault, invalid, staleSet);
}

export function getTier(node: VaultNode, vault: Vault): EvidenceTier {
  // Structural consistency is an automatic check; the two higher tiers require recorded human evidence.
  // Explicit unknowns satisfy the documented-field rule; unsupported assertions do not.
  return tierFromValidation(node, vault, validateNode(node, vault).some(diagnostic => diagnostic.severity === 'error'));
}

/** Validate a saved snapshot once for all collection badges and summary counts. */
export function getRecordedTiers(vault: Vault): Map<string, EvidenceTier> {
  const invalidIndices = new Set<number>();
  let globalError = false;
  for (const diagnostic of validateVault(vault)) {
    if (diagnostic.severity !== 'error') continue;
    const match = /^nodes\[(\d+)\]\./.exec(diagnostic.path);
    if (match) invalidIndices.add(Number(match[1]));
    else globalError = true;
  }
  const staleSet = findStaleAcceptedClaims(vault);
  return new Map(vault.nodes.map((node, index) => [node.revisionId, tierFromValidation(node, vault, globalError || invalidIndices.has(index), staleSet)]));
}

function tierFromValidation(node: VaultNode, vault: Vault, invalid: boolean, staleSet?: ReadonlySet<string>): EvidenceTier {
  const resolvedStale = staleSet ?? findStaleAcceptedClaims(vault);
  if (invalid || contentDiagnostics(node, vault, false, resolvedStale).length) return 'Draft';
  // A caller editing an in-memory object must not inherit attestations merely by retaining its revision ID.
  const recorded = vault.nodes.find(record => record.revisionId === node.revisionId);
  if (!recorded || stableRecord(recorded) !== stableRecord(node)) return 'Internally consistent';
  const reviews = vault.reviews.filter(review => review.revisionId === node.revisionId && reviewComplete(review));
  if (reviews.some(review => review.kind === 'expert' && review.outcome === 'changes-requested') || reviews.some(review => review.kind === 'replication' && review.outcome === 'unsuccessful')) return 'Internally consistent';
  if (!reviews.some(review => review.kind === 'expert' && review.outcome === 'approved')) return 'Internally consistent';
  return reviews.some(review => review.kind === 'replication' && review.outcome === 'successful') ? 'Physically replicated' : 'Expert reviewed';
}

function stableRecord(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableRecord).join(',')}]`;
  if (record(value)) return `{${Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${stableRecord(value[key])}`).join(',')}}`;
  return JSON.stringify(value) ?? '';
}

function legacyClaim(value: unknown): Claim {
  const text = typeof value === 'string' && value.trim() ? value : null;
  return { ...emptyClaim('Not present in the legacy record'), text, origin: 'legacy' };
}

function legacyMedia(url: unknown, timestamp: unknown = 0): MediaRef[] {
  if (typeof url !== 'string' || !url.trim()) return [];
  const ref = url.trim();
  if (!safeUrl(ref) && !/^[a-zA-Z0-9_-]{11}$/.test(ref)) throw new Error('Legacy media contains an unsafe or unsupported URL.');
  const type = /^[a-zA-Z0-9_-]{11}$/.test(ref) || /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//.test(ref) ? 'youtube' : 'partner';
  return [{ type, ref, timestampSeconds: typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : 0 }];
}

/** Preserves legacy claims as unverified legacy content; no old status is evidence. */
export function migrateLegacy(value: unknown): Vault {
  if (!record(value)) throw new Error('Legacy backup must be an object.');
  const raw = record(value.data) ? value.data : value;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.glossary)) throw new Error('Legacy backup must contain nodes and glossary arrays.');
  const timestamp = now();
  const vault: Vault = { schemaVersion: SCHEMA_VERSION, workspaceId: uniqueId(), revision: 0, updatedAt: timestamp, nodes: [], glossary: [], sources: [], reviews: [], positions: {} };
  const nodeIds = new Map<string, string>();
  const termIds = new Map<string, string>();
  for (const entry of raw.glossary) {
    if (!record(entry) || typeof entry.id !== 'string' || termIds.has(entry.id) || typeof entry.name !== 'string' || typeof entry.definition !== 'string' || !['Material', 'Tool', 'Process', 'Concept'].includes(String(entry.category))) throw new Error('Legacy glossary contains a malformed or duplicate entry.');
    let id = GLOSSARY_ID.test(entry.id) && Number(entry.id.slice(2)) > 0 ? entry.id : `G-${String(vault.glossary.length + 1).padStart(5, '0')}`;
    while (vault.glossary.some(item => item.id === id)) id = `G-${String(Number(id.slice(2)) + 1).padStart(5, '0')}`;
    termIds.set(entry.id, id);
    vault.glossary.push({ id, revisionId: uniqueId(), version: 1, name: entry.name, category: entry.category as GlossaryEntry['category'], definition: legacyClaim(entry.definition), aliases: [], regionalVariants: [], substitutions: [], state: 'proposed', reviewedBy: '', archived: false, createdAt: timestamp, changeNote: 'Migrated legacy glossary; review required' });
  }
  const occupied: VaultNode[] = [];
  for (const entry of raw.nodes) {
    if (!record(entry) || typeof entry.id !== 'string' || nodeIds.has(entry.id)) throw new Error('Legacy nodes contain a malformed or duplicate identifier.');
    const match = /^([PAFMCES])-([A-Z])(\d{5,6})$/.exec(entry.id);
    let id = match ? match[1] + match[2] + match[3].padStart(6, '0') : entry.id;
    const prefix = id.length >= 2 && Object.hasOwn(MAJORS, id[0]) && /^[A-Z]$/.test(id[1]) ? id.slice(0, 2) : 'PA';
    if (!NODE_ID.test(id) || nodeSerial(id) < 1 || occupied.some(node => node.id === id)) id = nextNodeId(occupied, prefix);
    nodeIds.set(entry.id, id); occupied.push({ id } as VaultNode);
  }
  const mapTerms = (value: unknown): string[] => { if (!Array.isArray(value) || value.some(id => typeof id !== 'string')) throw new Error('Legacy material references must be arrays of identifiers.'); return value.map(id => { const mapped = termIds.get(id); if (!mapped) throw new Error(`Legacy glossary reference ${String(id)} does not exist.`); return mapped; }); };
  for (const rawNode of raw.nodes) {
    const entry = rawNode as RecordValue;
    if (typeof entry.title !== 'string' || !(EPOCHS as readonly unknown[]).includes(entry.epoch) || !Array.isArray(entry.tags) || entry.tags.some(tag => !(TAGS as readonly unknown[]).includes(tag)) || !Array.isArray(entry.steps) || !Array.isArray(entry.prerequisites) || entry.prerequisites.some(id => typeof id !== 'string')) throw new Error(`Legacy node ${String(entry.id)} is malformed.`);
    const node = createNode(vault);
    node.id = nodeIds.get(entry.id as string)!; node.title = entry.title; node.epoch = entry.epoch as VaultNode['epoch']; node.tags = [...new Set(entry.tags)] as string[]; node.summary = legacyClaim(null); node.outputSpecification = legacyClaim(null); node.createdAt = timestamp; node.changeNote = 'Migrated legacy draft; former status is not review evidence';
    const inputs = mapTerms(entry.inputMaterials); node.tools = inputs.filter(id => vault.glossary.find(term => term.id === id)?.category === 'Tool');
    node.inputs = inputs.filter(id => !node.tools.includes(id)).map(glossaryId => ({ glossaryId, quantity: '', unit: '', specification: legacyClaim(null) }));
    node.outputs = mapTerms(entry.outputMaterials).map(glossaryId => ({ glossaryId, quantity: '', unit: '', specification: legacyClaim(null) }));
    node.media = legacyMedia(entry.primaryYoutubeUrl);
    node.dependencies = entry.prerequisites.map(id => { const mapped = nodeIds.get(id as string); if (!mapped) throw new Error(`Legacy prerequisite ${String(id)} does not exist.`); return { nodeId: mapped, type: 'prerequisite', version: null }; });
    node.steps = entry.steps.map((step, index) => { if (!record(step) || typeof step.title !== 'string' || typeof step.description !== 'string' || !Array.isArray(step.failureModes)) throw new Error(`Legacy step ${index + 1} is malformed.`); return { id: uniqueId(), title: step.title, instructions: legacyClaim(step.description), cues: {}, media: legacyMedia(step.youtubeUrl, step.timestampSeconds), failures: step.failureModes.map(failure => { if (!record(failure) || typeof failure.description !== 'string' || !['Low', 'Medium', 'High'].includes(String(failure.criticality))) throw new Error('Legacy failure mode is malformed.'); return { id: uniqueId(), description: legacyClaim(failure.description), cause: legacyClaim(null), resolution: legacyClaim(null), severity: failure.criticality as 'Low' | 'Medium' | 'High' }; }) }; });
    if (typeof entry.x === 'number' && Number.isFinite(entry.x) && typeof entry.y === 'number' && Number.isFinite(entry.y)) vault.positions[node.id] = { x: entry.x, y: entry.y };
    vault.nodes.push(node);
  }
  const legacyAliases: LegacyAlias[] = [];
  for (const [legacyId, canonicalId] of nodeIds) legacyAliases.push({ legacyId, canonicalId, kind: 'node', migratedAt: timestamp });
  for (const [legacyId, canonicalId] of termIds) legacyAliases.push({ legacyId, canonicalId, kind: 'glossary', migratedAt: timestamp });
  if (legacyAliases.length) vault.legacyAliases = legacyAliases;
  const errors = validateVault(vault).filter(diagnostic => diagnostic.severity === 'error');
  if (errors.length) throw new Error(`Legacy migration failed validation: ${errors[0].message}`);
  return vault;
}

export interface PrerequisiteChainItem {
  node: VaultNode;
  depth: number;
  pinnedVersion: number | null;
  directFor: string[];
}

/** Ordered topological prerequisite chain from foundational requirements up to direct prerequisites (iterative, longest-path depth). */
export function getPrerequisiteChain(node: VaultNode, vault: Vault): PrerequisiteChainItem[] {
  const latestMap = new Map(latestNodes(vault, true).map(item => [item.id, item]));
  const pinnedMap = new Map(vault.nodes.map(item => [`${item.id}@${item.version}`, item]));
  const resolve = (nodeId: string, version: number | null): VaultNode | undefined =>
    version === null ? latestMap.get(nodeId) : pinnedMap.get(`${nodeId}@${version}`);

  const reachableNodes = new Map<string, VaultNode>();
  const childrenByRev = new Map<string, { targetRevId: string; pinnedVersion: number | null }[]>();
  const directForMap = new Map<string, Set<string>>();
  const pinnedInfo = new Map<string, number | null>();

  // Iterative DFS avoids call-stack overflow on deep chains (1,000+ nodes) and ignores back-edges cleanly.
  const color = new Map<string, number>();
  const stack: { current: VaultNode; cursor: number }[] = [{ current: node, cursor: 0 }];
  color.set(node.revisionId, 1);

  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const deps = frame.current.dependencies;
    if (frame.cursor >= deps.length) {
      color.set(frame.current.revisionId, 2);
      stack.pop();
      continue;
    }
    const dep = deps[frame.cursor++];
    if (dep.type !== 'prerequisite') continue;
    const target = resolve(dep.nodeId, dep.version);
    if (!target) continue;
    if (color.get(target.revisionId) === 1) continue; // Cycle back-edge safely ignored here (validated separately).

    reachableNodes.set(target.revisionId, target);
    const edgeList = childrenByRev.get(frame.current.revisionId) ?? [];
    if (!edgeList.some(e => e.targetRevId === target.revisionId)) {
      edgeList.push({ targetRevId: target.revisionId, pinnedVersion: dep.version });
      childrenByRev.set(frame.current.revisionId, edgeList);
    }
    const parents = directForMap.get(target.revisionId) ?? new Set<string>();
    parents.add(frame.current.id);
    directForMap.set(target.revisionId, parents);

    if (!pinnedInfo.has(target.revisionId)) pinnedInfo.set(target.revisionId, dep.version);
    else if (pinnedInfo.get(target.revisionId) !== dep.version) pinnedInfo.set(target.revisionId, null);

    if (!color.get(target.revisionId)) {
      color.set(target.revisionId, 1);
      stack.push({ current: target, cursor: 0 });
    }
  }

  if (!reachableNodes.size) return [];

  // Deterministic topological order from root down to foundational prerequisites (Kahn's algorithm).
  const inDegree = new Map<string, number>();
  inDegree.set(node.revisionId, 0);
  for (const revId of reachableNodes.keys()) inDegree.set(revId, 0);
  for (const [, edges] of childrenByRev) {
    for (const edge of edges) inDegree.set(edge.targetRevId, (inDegree.get(edge.targetRevId) ?? 0) + 1);
  }

  const cmpRev = (a: string, b: string) => {
    const na = a === node.revisionId ? node : reachableNodes.get(a)!;
    const nb = b === node.revisionId ? node : reachableNodes.get(b)!;
    return na.id.localeCompare(nb.id) || na.version - nb.version;
  };

  const ready: string[] = [];
  for (const [revId, deg] of inDegree) if (deg === 0) ready.push(revId);
  ready.sort(cmpRev);

  const topoFromRoot: string[] = [];
  const depthMap = new Map<string, number>([[node.revisionId, 0]]);
  while (ready.length > 0) {
    const u = ready.shift()!;
    topoFromRoot.push(u);
    const uDepth = depthMap.get(u) ?? 0;
    for (const edge of childrenByRev.get(u) ?? []) {
      const v = edge.targetRevId;
      depthMap.set(v, Math.max(depthMap.get(v) ?? 0, uDepth + 1));
      const nextDeg = (inDegree.get(v) ?? 1) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) {
        ready.push(v);
        ready.sort(cmpRev);
      }
    }
  }

  // Foundational prerequisites (deepest / reversed root-to-leaf topological order) appear first.
  const orderedRevs = topoFromRoot.filter(revId => revId !== node.revisionId).reverse();
  return orderedRevs.map(revisionId => ({
    node: reachableNodes.get(revisionId)!,
    depth: depthMap.get(revisionId) ?? 1,
    pinnedVersion: pinnedInfo.get(revisionId) ?? null,
    directFor: [...(directForMap.get(revisionId) ?? [])].sort(),
  }));
}

export interface DependentRelation {
  node: VaultNode;
  type: 'prerequisite' | 'improves';
  pinnedVersion: number | null;
}

/** Active latest nodes that reference this node as a prerequisite or improvement target. */
export function getDependents(nodeId: string, vault: Vault): DependentRelation[] {
  const result: DependentRelation[] = [];
  for (const candidate of latestNodes(vault)) {
    for (const dep of candidate.dependencies) {
      if (dep.nodeId === nodeId) result.push({ node: candidate, type: dep.type, pinnedVersion: dep.version });
    }
  }
  return result;
}

export interface BillOfMaterialsItem {
  glossaryId: string;
  name: string;
  category: GlossaryEntry['category'] | 'Unknown';
  role: 'material' | 'tool';
  usages: { nodeId: string; version: number; revisionId: string; nodeTitle: string; quantity: string; unit: string }[];
}

/** Aggregated materials and tools across a node and its entire transitive prerequisite chain (keyed per revision). */
export function getChainBillOfMaterials(node: VaultNode, vault: Vault): BillOfMaterialsItem[] {
  const glossaryMap = new Map(latestGlossary(vault, true).map(entry => [entry.id, entry]));
  const seenRevs = new Set<string>();
  const chainNodes: VaultNode[] = [];
  for (const candidate of [...getPrerequisiteChain(node, vault).map(item => item.node), node]) {
    if (!seenRevs.has(candidate.revisionId)) {
      seenRevs.add(candidate.revisionId);
      chainNodes.push(candidate);
    }
  }
  const items = new Map<string, BillOfMaterialsItem>();
  const add = (glossaryId: string, role: 'material' | 'tool', sourceNode: VaultNode, quantity: string, unit: string) => {
    const key = `${role}:${glossaryId}`;
    const entry = glossaryMap.get(glossaryId);
    const existing = items.get(key) ?? { glossaryId, name: entry?.name ?? glossaryId, category: entry?.category ?? 'Unknown', role, usages: [] };
    if (!existing.usages.some(u => u.revisionId === sourceNode.revisionId && u.quantity === quantity && u.unit === unit)) {
      existing.usages.push({ nodeId: sourceNode.id, version: sourceNode.version, revisionId: sourceNode.revisionId, nodeTitle: sourceNode.title || sourceNode.id, quantity, unit });
    }
    items.set(key, existing);
  };
  for (const current of chainNodes) {
    for (const input of current.inputs) add(input.glossaryId, 'material', current, input.quantity, input.unit);
    for (const toolId of current.tools) add(toolId, 'tool', current, '1+', 'tool');
  }
  return [...items.values()].sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
}

export interface RevisionDiffEntry {
  section: string;
  summary: string;
}

export function getRevisionDiff(previous: VaultNode, current: VaultNode): RevisionDiffEntry[] {
  const diffs: RevisionDiffEntry[] = [];
  if (previous.title !== current.title) diffs.push({ section: 'Title', summary: `"${previous.title}" → "${current.title}"` });
  if (previous.epoch !== current.epoch) diffs.push({ section: 'Epoch', summary: `${previous.epoch} → ${current.epoch}` });
  if (previous.author !== current.author) diffs.push({ section: 'Author', summary: `${previous.author || '(none)'} → ${current.author || '(none)'}` });
  if (previous.archived !== current.archived) diffs.push({ section: 'Archive state', summary: current.archived ? 'Archived' : 'Restored to active collection' });
  if (JSON.stringify(previous.tags) !== JSON.stringify(current.tags)) {
    const added = current.tags.filter(t => !previous.tags.includes(t));
    const removed = previous.tags.filter(t => !current.tags.includes(t));
    diffs.push({ section: 'Tags', summary: [added.length ? `+${added.join(', ')}` : '', removed.length ? `-${removed.join(', ')}` : ''].filter(Boolean).join(' · ') || 'Reordered' });
  }
  if (JSON.stringify(previous.summary) !== JSON.stringify(current.summary)) diffs.push({ section: 'Summary & provenance', summary: previous.summary.text !== current.summary.text ? 'Summary text changed' : 'Summary provenance or acceptance updated' });
  if (JSON.stringify(previous.inputs) !== JSON.stringify(current.inputs)) diffs.push({ section: 'Inputs', summary: `${previous.inputs.length} → ${current.inputs.length} input records` });
  if (JSON.stringify(previous.outputs) !== JSON.stringify(current.outputs)) diffs.push({ section: 'Outputs', summary: `${previous.outputs.length} → ${current.outputs.length} output records` });
  if (JSON.stringify(previous.tools) !== JSON.stringify(current.tools)) diffs.push({ section: 'Tools', summary: `${previous.tools.length} → ${current.tools.length} tool references` });
  if (JSON.stringify(previous.outputSpecification) !== JSON.stringify(current.outputSpecification)) diffs.push({ section: 'Output specification', summary: 'Specification or provenance updated' });
  if (JSON.stringify(previous.steps) !== JSON.stringify(current.steps)) {
    const prevIds = new Set(previous.steps.map(s => s.id));
    const currIds = new Set(current.steps.map(s => s.id));
    const added = current.steps.filter(s => !prevIds.has(s.id)).length;
    const removed = previous.steps.filter(s => !currIds.has(s.id)).length;
    const modified = current.steps.filter(s => prevIds.has(s.id) && JSON.stringify(s) !== JSON.stringify(previous.steps.find(p => p.id === s.id))).length;
    diffs.push({ section: 'Procedure', summary: [`${current.steps.length} steps`, added ? `+${added} added` : '', removed ? `-${removed} removed` : '', modified ? `${modified} modified` : ''].filter(Boolean).join(' · ') });
  }
  if (JSON.stringify(previous.safety) !== JSON.stringify(current.safety)) diffs.push({ section: 'Safety', summary: `${previous.safety.length} → ${current.safety.length} safety claims` });
  if (JSON.stringify(previous.successCriteria) !== JSON.stringify(current.successCriteria)) diffs.push({ section: 'Success criteria', summary: `${previous.successCriteria.length} → ${current.successCriteria.length} criteria` });
  if (JSON.stringify(previous.dependencies) !== JSON.stringify(current.dependencies)) diffs.push({ section: 'Dependencies', summary: `${previous.dependencies.length} → ${current.dependencies.length} links` });
  if (JSON.stringify(previous.media) !== JSON.stringify(current.media)) diffs.push({ section: 'Media', summary: `${previous.media.length} → ${current.media.length} media references` });
  return diffs;
}

export interface PendingAiClaim {
  entityType: 'node' | 'glossary';
  entityId: string;
  revisionId: string;
  entityTitle: string;
  claimPath: string;
  claim: Claim;
  staleAcceptance?: boolean;
}

export interface PendingReviewQueue {
  aiClaims: PendingAiClaim[];
  proposedGlossary: GlossaryEntry[];
  proposedTaxonomy: TaxonomyProposal[];
}

export function getPendingReviewItems(vault: Vault, precomputedStale?: ReadonlySet<string>): PendingReviewQueue {
  const staleSet = precomputedStale ?? findStaleAcceptedClaims(vault);
  const aiClaims: PendingAiClaim[] = [];
  for (const node of latestNodes(vault)) {
    for (const [path, claim] of claimsOf(node)) {
      const stale = staleSet.has(`${node.revisionId}:${path}`);
      if (claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || stale)) {
        aiClaims.push({ entityType: 'node', entityId: node.id, revisionId: node.revisionId, entityTitle: node.title || node.id, claimPath: path, claim, staleAcceptance: stale });
      }
    }
  }
  for (const term of latestGlossary(vault)) {
    const defStale = staleSet.has(`${term.revisionId}:definition`);
    if (term.definition.origin === 'ai-inferred' && term.definition.text?.trim() && (!term.definition.acceptedBy.trim() || defStale)) {
      aiClaims.push({ entityType: 'glossary', entityId: term.id, revisionId: term.revisionId, entityTitle: term.name || term.id, claimPath: 'definition', claim: term.definition, staleAcceptance: defStale });
    }
    term.substitutions.forEach((claim, index) => {
      const subPath = `substitutions[${index}]`;
      const subStale = staleSet.has(`${term.revisionId}:${subPath}`);
      if (claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || subStale)) {
        aiClaims.push({ entityType: 'glossary', entityId: term.id, revisionId: term.revisionId, entityTitle: term.name || term.id, claimPath: subPath, claim, staleAcceptance: subStale });
      }
    });
  }
  const proposedGlossary = latestGlossary(vault).filter(entry => entry.state === 'proposed');
  const proposedTaxonomy = latestTaxonomyProposals(vault).filter(entry => entry.state === 'proposed');
  return { aiClaims, proposedGlossary, proposedTaxonomy };
}

export interface DuplicateCandidate {
  kind: 'node' | 'glossary';
  leftId: string;
  leftName: string;
  rightId: string;
  rightName: string;
  similarity: number;
}

function tokenize(text: string): Set<string> {
  return new Set(text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(token => token.length > 2));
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
  const nodeTokens = activeNodes.map(n => tokenize(`${n.title} ${n.summary.text ?? ''}`));
  for (let i = 0; i < activeNodes.length; i++) {
    const leftTokens = nodeTokens[i];
    if (!leftTokens.size) continue;
    for (let j = i + 1; j < activeNodes.length; j++) {
      const rightTokens = nodeTokens[j];
      if (!rightTokens.size) continue;
      if (threshold > 0 && Math.min(leftTokens.size, rightTokens.size) < threshold * Math.max(leftTokens.size, rightTokens.size)) continue;
      const similarity = jaccard(leftTokens, rightTokens);
      if (similarity >= threshold) results.push({ kind: 'node', leftId: activeNodes[i].id, leftName: activeNodes[i].title, rightId: activeNodes[j].id, rightName: activeNodes[j].title, similarity: Math.round(similarity * 100) / 100 });
    }
  }
  const activeTerms = latestGlossary(vault);
  const termNames = activeTerms.map(t => new Set([t.name, ...t.aliases].map(s => s.toLowerCase().trim()).filter(Boolean)));
  const termTokens = activeTerms.map(t => tokenize([t.name, ...t.aliases].join(' ')));
  for (let i = 0; i < activeTerms.length; i++) {
    const leftNames = termNames[i];
    const leftTokens = termTokens[i];
    for (let j = i + 1; j < activeTerms.length; j++) {
      const rightNames = termNames[j];
      let exactOverlap = false;
      for (const name of leftNames) if (rightNames.has(name)) { exactOverlap = true; break; }
      const rightTokens = termTokens[j];
      if (!exactOverlap && (!leftTokens.size || !rightTokens.size || (threshold > 0 && Math.min(leftTokens.size, rightTokens.size) < threshold * Math.max(leftTokens.size, rightTokens.size)))) continue;
      const similarity = exactOverlap ? 1 : jaccard(leftTokens, rightTokens);
      if (similarity >= threshold) results.push({ kind: 'glossary', leftId: activeTerms[i].id, leftName: activeTerms[i].name, rightId: activeTerms[j].id, rightName: activeTerms[j].name, similarity: Math.round(similarity * 100) / 100 });
    }
  }
  return results.sort((a, b) => b.similarity - a.similarity);
}

export interface AuditSummary {
  totalActiveNodes: number;
  tierCounts: Record<EvidenceTier, number>;
  totalClaims: number;
  sourcedClaims: number;
  explicitUnknowns: number;
  unacceptedAiClaims: number;
  acceptedAiClaims: number;
  unacceptedGlossaryAiClaims: number;
  acceptedGlossaryAiClaims: number;
  legacyClaims: number;
  humanClaims: number;
  proposedGlossaryCount: number;
  pendingTaxonomyCount: number;
  globalWarningCount: number;
  sourceRightsCounts: Record<Vault['sources'][number]['rights'], number>;
}

export function getAuditSummary(vault: Vault): AuditSummary {
  const active = latestNodes(vault);
  const diagnostics = validateVault(vault);
  const invalidIndices = new Set<number>();
  let globalError = false;
  let globalWarningCount = 0;
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity === 'warning') {
      globalWarningCount++;
      continue;
    }
    const match = /^nodes\[(\d+)\]\./.exec(diagnostic.path);
    if (match) invalidIndices.add(Number(match[1]));
    else globalError = true;
  }
  const staleSet = findStaleAcceptedClaims(vault);
  const nodeIndexMap = new Map(vault.nodes.map((n, idx) => [n.revisionId, idx]));
  const tierCounts: Record<EvidenceTier, number> = { Draft: 0, 'Internally consistent': 0, 'Expert reviewed': 0, 'Physically replicated': 0 };
  let totalClaims = 0, sourcedClaims = 0, explicitUnknowns = 0, unacceptedAiClaims = 0, acceptedAiClaims = 0, legacyClaims = 0, humanClaims = 0;
  for (const node of active) {
    const idx = nodeIndexMap.get(node.revisionId) ?? -1;
    const tier = tierFromValidation(node, vault, globalError || (idx >= 0 && invalidIndices.has(idx)), staleSet);
    tierCounts[tier]++;
    for (const [path, claim] of claimsOf(node)) {
      totalClaims++;
      if (claim.text === null) { explicitUnknowns++; continue; }
      if (claim.sourceIds.length > 0) sourcedClaims++;
      if (claim.origin === 'human') humanClaims++;
      else if (claim.origin === 'legacy') legacyClaims++;
      else if (claim.origin === 'ai-inferred') {
        if (claim.acceptedBy.trim() && !staleSet.has(`${node.revisionId}:${path}`)) acceptedAiClaims++;
        else unacceptedAiClaims++;
      }
    }
  }
  let unacceptedGlossaryAiClaims = 0, acceptedGlossaryAiClaims = 0;
  for (const term of latestGlossary(vault)) {
    const gClaims: [string, Claim][] = [['definition', term.definition], ...term.substitutions.map((s, i) => [`substitutions[${i}]`, s] as [string, Claim])];
    for (const [path, claim] of gClaims) {
      if (claim.origin === 'ai-inferred' && claim.text?.trim()) {
        if (claim.acceptedBy.trim() && !staleSet.has(`${term.revisionId}:${path}`)) acceptedGlossaryAiClaims++;
        else unacceptedGlossaryAiClaims++;
      }
    }
  }
  const sourceRightsCounts: Record<Vault['sources'][number]['rights'], number> = { 'reuse-permitted': 0, 'reference-only': 0, unknown: 0 };
  for (const source of vault.sources) sourceRightsCounts[source.rights]++;
  return {
    totalActiveNodes: active.length,
    tierCounts,
    totalClaims,
    sourcedClaims,
    explicitUnknowns,
    unacceptedAiClaims,
    acceptedAiClaims,
    unacceptedGlossaryAiClaims,
    acceptedGlossaryAiClaims,
    legacyClaims,
    humanClaims,
    proposedGlossaryCount: latestGlossary(vault).filter(e => e.state === 'proposed').length,
    pendingTaxonomyCount: latestTaxonomyProposals(vault).filter(p => p.state === 'proposed').length,
    globalWarningCount,
    sourceRightsCounts,
  };
}

/** Creates a new immutable node revision recording human acceptance on AI-inferred claims while preserving AI lineage. */
export function acceptAiClaimsInNode(node: VaultNode, acceptedBy: string, claimPaths?: string[], changeNote?: string, stalePaths?: ReadonlySet<string>): VaultNode {
  const reviewer = acceptedBy.trim();
  if (!reviewer) throw new Error('Provide the name of the human reviewer accepting these claims.');
  const next = reviseNode(node, changeNote?.trim() || `Human acceptance recorded by ${reviewer} for AI-inferred claims`);
  let updated = 0;
  for (const [path, claim] of claimsOf(next)) {
    const isStale = Boolean(stalePaths?.has(`${node.revisionId}:${path}`));
    if (claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || isStale) && (!claimPaths || claimPaths.includes(path))) {
      claim.acceptedBy = reviewer;
      updated++;
    }
  }
  if (!updated) throw new Error('No pending AI-inferred claims matched for acceptance.');
  return next;
}

/** Creates a new immutable glossary revision recording human acceptance on AI-inferred definition/substitutions while keeping term state separate. */
export function acceptAiClaimsInGlossary(entry: GlossaryEntry, acceptedBy: string, claimPaths?: string[], changeNote?: string, stalePaths?: ReadonlySet<string>): GlossaryEntry {
  const reviewer = acceptedBy.trim();
  if (!reviewer) throw new Error('Provide the name of the human reviewer accepting these claims.');
  const next: GlossaryEntry = {
    ...structuredClone(entry),
    revisionId: uniqueId(),
    version: entry.version + 1,
    createdAt: now(),
    changeNote: changeNote?.trim() || `Human acceptance recorded by ${reviewer} for glossary AI-inferred claims`,
  };
  let updated = 0;
  const targets: [string, Claim][] = [['definition', next.definition], ...next.substitutions.map((s, i) => [`substitutions[${i}]`, s] as [string, Claim])];
  for (const [path, claim] of targets) {
    const isStale = Boolean(stalePaths?.has(`${entry.revisionId}:${path}`));
    if (claim.origin === 'ai-inferred' && claim.text?.trim() && (!claim.acceptedBy.trim() || isStale) && (!claimPaths || claimPaths.includes(path))) {
      claim.acceptedBy = reviewer;
      updated++;
    }
  }
  if (!updated) throw new Error('No pending AI-inferred glossary claims matched for acceptance.');
  return next;
}

export function formatCitation(node: VaultNode, backupFilename?: string): string {
  const suffix = backupFilename ? `, ${backupFilename}` : '';
  return `Human Vault: ${node.id} ("${node.title || 'Untitled'}"), version ${node.version}, revisionId ${node.revisionId}${suffix}`;
}
