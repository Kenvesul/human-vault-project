import { createHash } from 'node:crypto';

export const GENERATED_AT = '2026-11-28T18:00:00.000Z';
export const MODEL_VERSION = 'Gemini 4 Neon (Reputable-Source Distillation)';
export const CONTRIBUTOR = 'AI Research Distillation (reputable primary sources)';

export function detUuid(seed) {
  const hex = createHash('sha256').update(`human-vault-kb-v2:${seed}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function aiClaim(
  text,
  sourceIds,
  confidence = 'medium',
  confidenceRationale = 'Synthesized in original wording from cited primary institutional or peer-reviewed reference; awaiting human expert verification.',
) {
  return {
    text,
    unknownReason: '',
    sourceIds,
    origin: 'ai-inferred',
    confidence,
    confidenceRationale,
    contributor: CONTRIBUTOR,
    modelVersion: MODEL_VERSION,
    acceptedBy: '',
  };
}

export function unknownClaim(reason) {
  return {
    text: null,
    unknownReason: reason,
    sourceIds: [],
    origin: 'human',
    confidence: 'unknown',
    contributor: CONTRIBUTOR,
    modelVersion: '',
    acceptedBy: '',
  };
}

export function makeTerm(serial, name, category, definition, sourceIds, aliases = [], regionalVariants = [], substitutions = []) {
  const id = `G-${String(serial).padStart(5, '0')}`;
  return {
    id,
    revisionId: detUuid(`glossary:${id}:v1`),
    version: 1,
    name,
    category,
    definition: aiClaim(definition, sourceIds, 'high', 'Standard material/tool/process definition aligned with cited institutional reference and Wikidata CC0 terminology.'),
    aliases,
    regionalVariants,
    substitutions,
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'Initial reputable-source distilled glossary proposal; awaiting human maintainer acceptance',
  };
}

export function makeResource(glossaryId, quantity, unit, specText, sourceIds, confidence = 'medium') {
  return {
    glossaryId,
    quantity,
    unit,
    specification: specText ? aiClaim(specText, sourceIds, confidence) : unknownClaim('Exact quantitative grade depends on local material availability.'),
  };
}

export function makeFailure(seed, severity, desc, cause, resolution, sourceIds) {
  return {
    id: `failure-${detUuid(seed)}`,
    severity,
    description: aiClaim(desc, sourceIds, 'medium'),
    cause: aiClaim(cause, sourceIds, 'medium'),
    resolution: aiClaim(resolution, sourceIds, 'medium'),
  };
}

export function makeStep(seed, title, instructions, sourceIds, cues, failures, media = []) {
  return {
    id: `step-${detUuid(seed)}`,
    title,
    instructions: aiClaim(instructions, sourceIds, 'medium'),
    cues,
    failures,
    media,
  };
}

export function makeNode(config) {
  const safetyRationale = config.safetyRationale ?? 'Safety constraint derived from primary engineering/medical/institutional guidelines; independent human hazard review still required.';
  const defaultMediaSuffix = config.defaultMediaSuffix ?? 'engineering technical demonstration';
  return {
    id: config.id,
    revisionId: detUuid(`node:${config.id}:v1`),
    version: 1,
    title: config.title,
    epoch: config.epoch,
    tags: config.tags,
    summary: aiClaim(config.summary, config.sources, 'medium', 'Distilled from cited reputable institutional and peer-reviewed sources; awaiting human verification.'),
    inputs: config.inputs,
    outputs: config.outputs,
    tools: config.tools,
    steps: config.steps,
    safety: config.safety.map(text => aiClaim(text, config.sources, 'high', safetyRationale)),
    successCriteria: config.successCriteria.map(text => aiClaim(text, config.sources, 'medium')),
    outputSpecification: aiClaim(config.outputSpecification, config.sources, 'medium'),
    dependencies: config.dependencies ?? [],
    media: config.media ?? [{ type: 'search-query', ref: `${config.title} ${defaultMediaSuffix}`, timestampSeconds: 0 }],
    author: CONTRIBUTOR,
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'Initial reputable-source distilled draft (AI-inferred); awaiting human review and acceptance',
  };
}

export function makeCoreNode(config) {
  return makeNode({
    ...config,
    safetyRationale: 'Safety constraint derived from primary engineering/archaeological literature; independent human hazard review still required.',
    defaultMediaSuffix: 'experimental archaeology engineering',
  });
}
