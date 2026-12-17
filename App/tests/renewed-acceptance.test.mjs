import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptAiClaimsInGlossary, acceptAiClaimsInNode, emptyClaim, findStaleAcceptedClaims, getClaimAcceptanceHistory,
  getPendingReviewItems, reconcileNodeAiAcceptance, reviseNode,
} from '../src/domain.ts';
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
