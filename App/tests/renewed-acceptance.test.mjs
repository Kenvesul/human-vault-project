import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptAiClaimsInGlossary, acceptAiClaimsInNode, awaitsAcceptance, emptyClaim, findStaleAcceptedClaims, getAuditSummary,
  getClaimAcceptanceHistory, getPendingReviewItems, getRevisionReviews, getTier, reconcileNodeAiAcceptance, reviseNode, validateVault,
} from '../src/domain.ts';
import { acceptanceChangeNote, acceptedRatings, startingConfidence } from '../src/reviewerProfile.ts';
import { makeDemoNodes, makeInitialVault } from '../src/seed.ts';
import { prepareImport, previewPublicationExport, serializeBackup } from '../src/transfer.ts';

const reviewed = text => ({
  ...emptyClaim(), origin: 'ai-inferred', contributor: 'Test author', modelVersion: 'test-model',
  text, unknownReason: '', confidence: 'low', acceptedBy: 'Test reader',
});

function olderWorkspace() {
  const vault = makeDemoNodes(makeInitialVault());
  const base = vault.nodes[0];
  base.summary = reviewed('Original text');
  base.safety = [reviewed('Original safety note')];
  // An older backup carries the same reviewer name through a material change and a title edit.
  const changed = reviseNode(base);
  changed.summary.text = 'Edited text';
  changed.safety[0].text = 'Edited safety note';
  const latest = reviseNode(changed);
  latest.title = 'Title edit';
  vault.nodes.push(changed, latest);
  return { vault, base, latest };
}

test('unrelated revisions cannot revive superseded acceptance or credit a reviewer with revised wording', () => {
  const { vault, base, latest } = olderWorkspace();
  const stale = findStaleAcceptedClaims(vault);
  assert.ok(stale.has(`${latest.revisionId}:summary`));
  assert.ok(stale.has(`${latest.revisionId}:safety[0]`));
  const history = () => getClaimAcceptanceHistory(vault, 'node', base.id).get('summary');
  assert.deepEqual(history().map(item => item.text), ['Original text']);
  const renewed = acceptAiClaimsInNode(latest, 'Test reader', ['summary'], undefined, stale);
  vault.nodes.push(renewed);
  assert.deepEqual(getPendingReviewItems(vault).aiClaims.map(item => item.claimPath), ['safety[0]']);
  assert.deepEqual(history().map(item => item.version), [1, 4]);
  assert.ok(renewed.summary.acceptanceId);
  const restored = prepareImport(serializeBackup(vault), makeInitialVault()).vault;
  assert.deepEqual(findStaleAcceptedClaims(restored), findStaleAcceptedClaims(vault));
  const edited = reviseNode(renewed);
  edited.summary.text = 'Changed again';
  const reconciled = reconcileNodeAiAcceptance(renewed, edited);
  assert.equal(reconciled.summary.acceptedBy, '');
  assert.equal(reconciled.summary.acceptanceId, undefined);
});

test('snapshots omit superseded approvals and retain only explicit fresh ones', () => {
  const { vault, base, latest } = olderWorkspace();
  const renewed = acceptAiClaimsInNode(latest, 'Test reader', ['summary'], undefined, findStaleAcceptedClaims(vault));
  vault.nodes.push(renewed);
  for (const publicationVersion of [1, 2]) {
    const snapshot = options => JSON.parse(previewPublicationExport(vault, { publicationVersion, ...options }).json);
    const node = snapshot({}).nodes.find(n => n.id === base.id);
    assert.equal(node.summary.acceptedBy, 'Test reader');
    assert.equal(node.summary.acceptanceId, undefined);
    assert.equal(node.safety[0].acceptedBy, '');
    assert.equal(snapshot({ redactPersonalIdentifiers: true }).nodes.find(n => n.id === base.id).safety[0].acceptedBy, '');
    assert.ok(!snapshot({ excludeUnacceptedAi: true }).nodes.some(n => n.id === base.id));
  }
  assert.equal(renewed.safety[0].acceptedBy, 'Test reader');
});

test('the same reviewer can explicitly renew a single glossary decision after an unrelated revision', () => {
  const vault = makeInitialVault();
  const original = {
    id: 'G-00001', revisionId: 'term-1', version: 1, name: 'Example term', category: 'Concept',
    definition: reviewed('Original definition'), substitutions: [reviewed('Original alternative')],
    aliases: [], regionalVariants: [], state: 'proposed', reviewedBy: '', archived: false,
    createdAt: '2025-01-01T00:00:00Z', changeNote: '',
  };
  const changed = { ...structuredClone(original), revisionId: 'term-2', version: 2 };
  changed.definition.text = 'Revised definition';
  changed.substitutions[0].text = 'Revised alternative';
  const latest = { ...structuredClone(changed), revisionId: 'term-3', version: 3, aliases: ['Example'] };
  vault.glossary.push(latest, original, changed);
  const stale = findStaleAcceptedClaims(vault);
  assert.ok(stale.has('term-3:definition'));
  const renewed = acceptAiClaimsInGlossary(latest, 'Test reader', ['definition'], undefined, stale);
  vault.glossary.push(renewed);
  assert.deepEqual(getPendingReviewItems(vault).aiClaims.map(item => item.claimPath), ['substitutions[0]']);
  assert.deepEqual(getClaimAcceptanceHistory(vault, 'glossary', original.id).get('definition').map(item => item.version), [1, 4]);
});

test('the reason an AI gives for an unknown needs human acceptance like any other AI statement', () => {
  const vault = makeDemoNodes(makeInitialVault());
  const [node] = vault.nodes;
  const drafted = { ...emptyClaim('A sour smell means that the batch is contaminated.'), origin: 'ai-inferred', contributor: 'Test author', modelVersion: 'test-model' };
  node.safety = [drafted];
  assert.deepEqual(getPendingReviewItems(vault).aiClaims.map(item => item.claimPath), ['safety[0]']);
  assert.equal(getAuditSummary(vault).unacceptedAiClaims, 1);
  assert.equal(getRevisionReviews(vault, node.id)[0].pending, 1);
  assert.equal(getTier(node, vault), 'Draft');
  assert.ok(validateVault(vault).some(d => d.path === 'nodes[0].safety[0]' && /named human acceptance/.test(d.message)));
  const publish = excludeUnacceptedAi => JSON.parse(previewPublicationExport(vault, { publicationVersion: 2, excludeUnacceptedAi }).json);
  const holds = pack => JSON.stringify(pack).includes('sour smell');
  assert.ok(holds(publish(false)));
  assert.ok(!holds(publish(true)), 'An unreviewed statement must not pass the filter as an unknown');

  const accepted = acceptAiClaimsInNode(node, 'Test reader', ['safety[0]'], undefined, undefined, new Map([['safety[0]', { confidence: 'high', rationale: 'Ignored' }]]));
  assert.equal(accepted.safety[0].text, null);
  assert.equal(accepted.safety[0].confidence, 'unknown', 'An unknown has nothing to rate');
  vault.nodes.push(accepted);
  assert.deepEqual(getPendingReviewItems(vault).aiClaims, []);
  assert.ok(holds(publish(true)));

  // Blank fields and unknowns that a person wrote assert nothing for the AI.
  assert.equal(awaitsAcceptance({ ...drafted, unknownReason: 'Not yet documented' }), false);
  assert.equal(awaitsAcceptance({ ...drafted, origin: 'human' }), false);
});

test('the person who accepts a claim sets its confidence in the same revision, with the reason', () => {
  const profile = { name: 'Test reader', orcid: '' };
  const vault = makeDemoNodes(makeInitialVault());
  const [node] = vault.nodes;
  node.summary = { ...reviewed('Drafted text'), acceptedBy: '', confidence: 'high' };
  assert.equal(startingConfidence(node.summary), 'low', 'A rating the AI may have set is not a starting point');
  const accept = (target, confidence, note, stale) => {
    const decisions = [{ path: 'summary', label: 'Summary', note, confidence }];
    const next = acceptAiClaimsInNode(target, profile.name, ['summary'], acceptanceChangeNote(profile, decisions), stale, acceptedRatings(decisions));
    vault.nodes.push(next);
    return next;
  };
  const first = accept(node, 'medium', 'Compared with page 42');
  assert.equal(first.summary.confidence, 'medium');
  assert.equal(first.summary.confidenceRationale, 'Compared with page 42');
  assert.match(first.changeNote, /Summary \(medium confidence\): checked Compared with page 42/);
  assert.deepEqual([...findStaleAcceptedClaims(vault)], []);

  // The same reader may raise it later: the edit needs a new decision, and that decision stands.
  const raised = reconcileNodeAiAcceptance(first, { ...reviseNode(first), summary: { ...first.summary, confidence: 'high' } });
  assert.equal(raised.summary.acceptedBy, '');
  assert.equal(startingConfidence(raised.summary, true), 'high');
  // An older backup can keep the name on the edited claim. Accepting it with another rating also stands.
  const carried = { ...reviseNode(first), summary: { ...first.summary, text: 'Edited text' } };
  vault.nodes.push(carried);
  const stale = findStaleAcceptedClaims(vault);
  assert.ok(stale.has(`${carried.revisionId}:summary`));
  const second = accept(carried, 'high', 'Compared with a second source', stale);
  assert.equal(second.summary.confidence, 'high');
  assert.ok(!findStaleAcceptedClaims(vault).has(`${second.revisionId}:summary`));
  assert.deepEqual(getPendingReviewItems(vault).aiClaims, []);
});
