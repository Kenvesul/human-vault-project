import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { claimsOf } from '../src/domain/claims.ts';
import { latestNodes, provenanceDiagnostics, validateVault } from '../src/domain.ts';
import { makeInitialVault } from '../src/seed.ts';
import { prepareImport } from '../src/transfer.ts';
import { MODEL_VERSION, REVISED_MODEL_VERSION, EDITOR_2026_12_22, CONTRIBUTOR } from '../scripts/kb/helpers.mjs';
import { CORRECTION_SOURCES } from '../scripts/kb/correction-sources.mjs';
import { REPLACEMENT_SOURCES } from '../scripts/kb/replacement-sources.mjs';
import { HUMAN_NODES, HUMAN_SOURCES } from '../scripts/kb/nodes-human.mjs';

const kbEnvelope = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
const kb = kbEnvelope.vault;
// Records a person wrote are checked on their own below; every other record is an AI draft.
const humanIds = new Set(HUMAN_NODES.map((node) => node.id));
const allClaims = [...kb.nodes.filter((node) => !humanIds.has(node.id)), ...kb.glossary].flatMap((entry) => claimsOf(entry).map(([path, claim]) => ({ id: entry.id, path, claim })));
const isProvenance = (d) => /capped at low confidence|is an AI pipeline/.test(d.message);

const aiClaim = (overrides = {}) => ({
  text: 'Example claim',
  unknownReason: '',
  sourceIds: [],
  origin: 'ai-inferred',
  confidence: 'low',
  contributor: CONTRIBUTOR,
  modelVersion: MODEL_VERSION,
  acceptedBy: '',
  ...overrides,
});

test('every AI-drafted claim in the bundled collection is labelled ai-inferred with the model recorded', () => {
  // Includes the claims of the two moved nodes, which are repeated in their new and archived revisions.
  assert.equal(allClaims.length, 1823);
  const models = [MODEL_VERSION, REVISED_MODEL_VERSION].flatMap((model) => [model, `${model} -> ${EDITOR_2026_12_22}`]);
  const mislabelled = allClaims.filter(({ claim }) => claim.origin !== 'ai-inferred' || ![...models, EDITOR_2026_12_22].includes(claim.modelVersion) || claim.contributor !== CONTRIBUTOR);
  assert.deepEqual(mislabelled.map(({ id, path }) => `${id}.${path}`), []);
});

test('the only human-written record and the only human source check are the ones their author made', () => {
  assert.deepEqual([...humanIds], ['PE000001']);
  for (const node of HUMAN_NODES) {
    assert.deepEqual(kb.nodes.find((other) => other.revisionId === node.revisionId), node, 'Copied into the pack unchanged');
    assert.equal(node.author, 'Ali Murat Ergan');
    for (const [path, claim] of claimsOf(node)) {
      assert.equal(claim.origin, 'human', path);
      assert.equal(claim.modelVersion, '', path);
      assert.equal(claim.acceptedBy, '', path);
    }
  }
  // Version 3 changes only what its author chose: the confidence of the summary and the reason for it.
  const [, second, third] = HUMAN_NODES;
  const { confidence, confidenceRationale, ...rest } = third.summary;
  assert.equal(confidence, 'medium');
  assert.equal(confidenceRationale, 'One peer-reviewed study, which tested flax, nettle and hemp.');
  assert.deepEqual(
    { ...third, summary: { ...rest, confidence: 'unknown' }, revisionId: '', version: 0, createdAt: '', changeNote: '' },
    { ...second, revisionId: '', version: 0, createdAt: '', changeNote: '' },
  );
  assert.deepEqual(kb.sources.filter((source) => source.verifiedBy), HUMAN_SOURCES);
});

test('claims revised for their sources name both AI assistants, and nothing claims a human check', async () => {
  const corrected = new Set(CORRECTION_SOURCES.map((source) => source.id));
  const cited = new Set(allClaims.flatMap(({ claim }) => claim.sourceIds));
  for (const source of [...CORRECTION_SOURCES, ...REPLACEMENT_SOURCES]) {
    assert.ok(cited.has(source.id), `${source.id} is cited by no claim`);
    assert.equal(source.verifiedBy, undefined, source.id);
    assert.match(source.notes, /No person has checked this source yet|no person has checked this source yet/, source.id);
  }
  for (const { id, path, claim } of allClaims) {
    if (claim.text === null) continue;
    const revised = claim.sourceIds.some((sourceId) => corrected.has(sourceId));
    if (claim.modelVersion !== EDITOR_2026_12_22)
      assert.equal(claim.modelVersion.replace(` -> ${EDITOR_2026_12_22}`, ''), revised ? REVISED_MODEL_VERSION : MODEL_VERSION, `${id}.${path}`);
  }
  // Compare with the release before 22 December 2026: exactly the claims whose words or sources changed say so.
  const before = JSON.parse(gunzipSync(await readFile(new URL('./fixtures/packs/pack-6280722-66-nodes.json.gz', import.meta.url))).toString('utf8')).vault;
  const content = (id, claim) => JSON.stringify([id, claim.text, claim.unknownReason, claim.sourceIds]);
  const unchanged = new Set([...before.nodes, ...before.glossary].flatMap((entry) => claimsOf(entry).map(([, claim]) => content(entry.id, claim))));
  for (const { id, path, claim } of allClaims)
    assert.equal(claim.modelVersion.endsWith(EDITOR_2026_12_22), !unchanged.has(content(id, claim)), `${id}.${path}`);
  const known = new Set(before.glossary.map((term) => term.id));
  for (const term of kb.glossary) assert.equal(term.definition.modelVersion === EDITOR_2026_12_22, !known.has(term.id), term.id);
  assert.doesNotMatch(CONTRIBUTOR, /reputable|primary sources/i);
});

test('no unaccepted AI claim is stored above low confidence, and no boilerplate rationale remains', () => {
  const accepted = allClaims.filter(({ claim }) => claim.acceptedBy.trim());
  assert.equal(accepted.length, 0, 'No claim has been accepted by a named human yet');
  const tooHigh = allClaims.filter(({ claim }) => !['low', 'unknown'].includes(claim.confidence));
  assert.deepEqual(tooHigh.map(({ id, path }) => `${id}.${path}`), []);
  const withRationale = allClaims.filter(({ claim }) => claim.confidenceRationale !== undefined);
  assert.deepEqual(withRationale.map(({ id, path }) => `${id}.${path}`), []);
  // AI-written "unknown" statements keep confidence unknown; drafted text is capped at low.
  for (const { claim } of allClaims) assert.equal(claim.confidence, claim.text === null ? 'unknown' : 'low');
});

test('the bundled collection passes the strict reference policy', () => {
  const diagnostics = validateVault(kb, { policy: 'reference' });
  assert.deepEqual(diagnostics.filter((d) => d.severity === 'error'), []);
  assert.deepEqual(diagnostics.filter(isProvenance), []);
});

test('provenance rules: warnings in workspaces, errors for reference data', () => {
  const humanLabelled = aiClaim({ origin: 'human', modelVersion: '', text: null, unknownReason: 'Not documented', confidence: 'unknown' });
  for (const [policy, severity] of [['workspace', 'warning'], ['reference', 'error']]) {
    const [mislabel] = provenanceDiagnostics(humanLabelled, 'summary', policy);
    assert.equal(mislabel?.severity, severity);
    assert.equal(mislabel?.path, 'summary.origin');

    const [cap] = provenanceDiagnostics(aiClaim({ confidence: 'high' }), 'summary', policy);
    assert.equal(cap?.severity, severity);
    assert.match(cap.message, /stored: high/);
  }
  // A named person accepted it: a higher confidence is theirs to record.
  assert.deepEqual(provenanceDiagnostics(aiClaim({ confidence: 'high', acceptedBy: 'A. Reviewer' }), 'summary', 'reference'), []);
  // An acceptance made stale by a later edit no longer counts.
  assert.equal(provenanceDiagnostics(aiClaim({ confidence: 'medium', acceptedBy: 'A. Reviewer' }), 'summary', 'reference', true).length, 1);
  // A person writing their own claim may record any confidence.
  assert.deepEqual(provenanceDiagnostics(aiClaim({ origin: 'human', modelVersion: '', contributor: 'Ayşe Demir', confidence: 'high' }), 'summary', 'reference'), []);
  assert.deepEqual(provenanceDiagnostics(aiClaim(), 'summary', 'reference'), []);
});

test('a workspace holding the pre-correction pack still loads and saves, and upgrading clears its provenance warnings', async () => {
  const oldPack = gunzipSync(await readFile(new URL('./fixtures/packs/pack-4965f3a-65-nodes.json.gz', import.meta.url))).toString('utf8');
  const workspace = prepareImport(oldPack, makeInitialVault()).vault;
  const before = validateVault(workspace);
  assert.deepEqual(before.filter((d) => d.severity === 'error'), [], 'Immutable history must stay loadable');
  // 1,382 drafted claims above low (541 high + 841 medium) and 37 AI unknowns labelled human,
  // counted once per claim path: glossary definitions also appear under each node that uses them.
  assert.ok(before.filter(isProvenance).length >= 1382 + 37);
  assert.ok(validateVault(workspace, { policy: 'reference' }).some((d) => d.severity === 'error' && isProvenance(d)));

  let conflicts;
  try { prepareImport(JSON.stringify(kbEnvelope), workspace); } catch (error) { conflicts = error.conflicts; }
  const choices = Object.fromEntries(conflicts.map((c) => [c.key, c.recommendedResolution ?? (c.allowedResolutions.includes('accept-as-new-version') ? 'accept-as-new-version' : 'import-as-copy')]));
  const upgraded = prepareImport(JSON.stringify(kbEnvelope), workspace, choices).vault;
  const latest = new Set(latestNodes(upgraded).map((node) => node.revisionId));
  const latestIndexes = new Set(upgraded.nodes.flatMap((node, index) => (latest.has(node.revisionId) ? [index] : [])));
  const onLatest = validateVault(upgraded)
    .filter(isProvenance)
    .filter((d) => latestIndexes.has(Number(/^nodes\[(\d+)\]/.exec(d.path)?.[1] ?? -1)));
  assert.deepEqual(onLatest, [], 'The latest revision of every node meets the provenance rules after upgrading');
});

test('a later revision may drop a model description, but never the model itself', () => {
  const lineageErrors = (modelVersion) => {
    const vault = structuredClone(kb);
    const first = vault.nodes.find((node) => node.id === 'PB000002');
    first.summary.modelVersion = 'Gemini 4 Neon (Reputable-Source Distillation)';
    const next = structuredClone(first);
    Object.assign(next, { version: 2, revisionId: '00000000-0000-4000-8000-0000000000b2', createdAt: '2026-12-16T00:00:00.000Z', changeNote: 'Relabel model' });
    next.summary.modelVersion = modelVersion;
    vault.nodes.push(next);
    return validateVault(vault).filter((d) => d.severity === 'error' && /prior model attribution/.test(d.message));
  };
  assert.deepEqual(lineageErrors('Gemini 4 Neon'), [], 'dropping the pipeline description keeps the model');
  assert.deepEqual(lineageErrors('Gemini 4 Neon (another description)'), []);
  assert.equal(lineageErrors('Some Other Model').length, 1, 'replacing the model is still refused');
  assert.deepEqual(lineageErrors('Gemini 4 Neon (Reputable-Source Distillation) -> Some Other Model'), [], 'appending a replacement model is allowed');
});

test('nodes keep the structure of 22 December 2026: distinct items, short steps and plain unknowns', () => {
  const nodes = latestNodes(kb);
  // An item cannot be both what a node needs and what it makes.
  const repeated = nodes.flatMap((node) => node.outputs.filter((output) => node.inputs.some((input) => input.glossaryId === output.glossaryId)).map((output) => `${node.id} ${output.glossaryId}`));
  assert.deepEqual(repeated, []);
  const steps = nodes.filter((node) => !humanIds.has(node.id)).flatMap((node) => node.steps.map((step) => ({ id: node.id, step })));
  assert.equal(steps.length, 412);
  assert.equal(new Set(steps.map(({ step }) => step.id)).size, steps.length);
  const long = steps.filter(({ step }) => step.instructions.text.length > 420).map(({ id, step }) => `${id} ${step.title}`);
  assert.deepEqual(long, [], 'A step this long probably holds more than one action');
  // An unknown names a gap. It never tells the reader what "always" or "never" to do.
  const advice = allClaims.filter(({ claim }) => claim.text === null && /\b(always|never|strictly|discard|indicates|signals)\b/i.test(claim.unknownReason));
  assert.deepEqual(advice.map(({ id, path }) => `${id}.${path}`), []);
});
