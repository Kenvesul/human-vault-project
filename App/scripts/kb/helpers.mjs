import { createHash } from 'node:crypto';
import { CORRECTION_SOURCES } from './correction-sources.mjs';
import { REPLACEMENT_SOURCES } from './replacement-sources.mjs';

export const GENERATED_AT = '2026-11-28T18:00:00.000Z';
// The model that drafted the collection, as confirmed by the maintainer on 2026-12-16. Packs released
// before then recorded it as "Gemini 4 Neon (Reputable-Source Distillation)"; the suffix described the
// pipeline, which CONTRIBUTOR already names.
export const MODEL_VERSION = 'Gemini 4 Neon';
// Claims revised on 2026-12-19 keep the first model and record that a second AI assistant changed them.
export const REVISED_MODEL_VERSION = `${MODEL_VERSION} -> second AI assistant (source corrections, 2026-12-19)`;
const CORRECTED = new Set(CORRECTION_SOURCES.map(source => source.id));
// On 2026-12-22 the second assistant split dense steps into single actions, gave outputs their own glossary
// terms, replaced advice hidden in "unknown" fields and repaired source links. A changed claim keeps its
// earlier history and adds this. A claim that is new says only this.
export const EDITOR_2026_12_22 = 'second AI assistant (single-action steps, item names and links, 2026-12-22)';
const RELINKED = new Set(REPLACEMENT_SOURCES.map(source => source.id));

/** Marks a claim whose wording or citation changed on 2026-12-22. Marking it twice changes nothing. */
export function edited(claim) {
  return claim.modelVersion.endsWith(EDITOR_2026_12_22) ? claim : { ...claim, modelVersion: `${claim.modelVersion} -> ${EDITOR_2026_12_22}` };
}
// Until 2026-12-19 this read "AI Research Distillation (reputable primary sources)", which promised a check
// nobody had made: some of the sources did not support the claims that cited them.
export const CONTRIBUTOR = 'AI draft, sources not checked';

export function detUuid(seed) {
  const hex = createHash('sha256').update(`human-vault-kb-v2:${seed}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * FOUNDATION §4: AI may draft, but it cannot set its own confidence above low,
 * and a claim counts only once a named human accepts it. Every generated claim
 * is therefore stored at low confidence with no rationale: the model's own
 * estimates and the boilerplate rationales it produced were not evidence.
 * A reviewer records confidence and a rationale when accepting a claim.
 */
export function aiClaim(text, sourceIds) {
  const claim = {
    text,
    unknownReason: '',
    sourceIds,
    origin: 'ai-inferred',
    confidence: 'low',
    contributor: CONTRIBUTOR,
    modelVersion: sourceIds.some(id => CORRECTED.has(id)) ? REVISED_MODEL_VERSION : MODEL_VERSION,
    acceptedBy: '',
  };
  return sourceIds.some(id => RELINKED.has(id)) ? edited(claim) : claim;
}

/** The distillation also wrote these "unknown" statements, so they carry AI provenance too. */
export function unknownClaim(reason) {
  return {
    text: null,
    unknownReason: reason,
    sourceIds: [],
    origin: 'ai-inferred',
    confidence: 'unknown',
    contributor: CONTRIBUTOR,
    modelVersion: MODEL_VERSION,
    acceptedBy: '',
  };
}

/** An "unknown" statement written in the 2026-12-19 source corrections. It cites no source, so it is marked by hand. */
export function revisedUnknownClaim(reason) {
  return { ...unknownClaim(reason), modelVersion: REVISED_MODEL_VERSION };
}

/** An "unknown" statement rewritten on 2026-12-22 because it gave unsourced facts or advice instead of naming a gap. */
export function plainUnknownClaim(reason) {
  return edited(unknownClaim(reason));
}

export function makeTerm(serial, name, category, definition, sourceIds, aliases = [], regionalVariants = [], substitutions = []) {
  const id = `G-${String(serial).padStart(5, '0')}`;
  return {
    id,
    revisionId: detUuid(`glossary:${id}:v1`),
    version: 1,
    name,
    category,
    definition: aiClaim(definition, sourceIds),
    aliases,
    regionalVariants,
    substitutions,
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'AI-drafted glossary proposal; awaiting human maintainer acceptance',
  };
}

/** A term written on 2026-12-22, so that the output of a node is a different item from its input. */
export function makeOutputTerm(serial, name, category, definition, sourceIds) {
  const term = makeTerm(serial, name, category, definition, sourceIds);
  return {
    ...term,
    definition: { ...term.definition, modelVersion: EDITOR_2026_12_22 },
    createdAt: '2026-12-22T00:00:00.000Z',
    changeNote: 'New term, so that a node does not list one item as both its input and its output. AI draft, awaiting human acceptance',
  };
}

export function makeResource(glossaryId, quantity, unit, specText, sourceIds) {
  return {
    glossaryId,
    quantity,
    unit,
    specification: specText ? aiClaim(specText, sourceIds) : unknownClaim('Exact quantitative grade depends on local material availability.'),
  };
}

export function makeFailure(seed, severity, desc, cause, resolution, sourceIds) {
  return {
    id: `failure-${detUuid(seed)}`,
    severity,
    description: aiClaim(desc, sourceIds),
    cause: aiClaim(cause, sourceIds),
    resolution: aiClaim(resolution, sourceIds),
  };
}

export function makeStep(seed, title, instructions, sourceIds, cues, failures, media = []) {
  return {
    id: `step-${detUuid(seed)}`,
    title,
    instructions: aiClaim(instructions, sourceIds),
    cues,
    failures,
    media,
  };
}

/** One action from a step that held several until 2026-12-22. Cues and failure modes stay as they were. */
export function atomicStep(seed, title, instructions, sourceIds, cues, failures) {
  const step = makeStep(seed, title, instructions, sourceIds, cues, failures);
  return { ...step, instructions: edited(step.instructions) };
}

export function makeNode(config) {
  const defaultMediaSuffix = config.defaultMediaSuffix ?? 'engineering technical demonstration';
  return {
    id: config.id,
    revisionId: detUuid(`node:${config.id}:v1`),
    version: 1,
    title: config.title,
    epoch: config.epoch,
    tags: config.tags,
    summary: aiClaim(config.summary, config.sources),
    inputs: config.inputs,
    outputs: config.outputs,
    tools: config.tools,
    steps: config.steps,
    // A plain string cites every source of the node; a ready-made claim keeps its own sources or its stated gap.
    safety: config.safety.map(entry => typeof entry === 'string' ? aiClaim(entry, config.sources) : entry),
    successCriteria: config.successCriteria.map(text => aiClaim(text, config.sources)),
    outputSpecification: aiClaim(config.outputSpecification, config.sources),
    dependencies: config.dependencies ?? [],
    media: config.media ?? [{ type: 'search-query', ref: `${config.title} ${defaultMediaSuffix}`, timestampSeconds: 0 }],
    author: CONTRIBUTOR,
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'AI draft; awaiting human review and acceptance',
  };
}

export function makeCoreNode(config) {
  return makeNode({
    ...config,
    defaultMediaSuffix: 'experimental archaeology engineering',
  });
}
