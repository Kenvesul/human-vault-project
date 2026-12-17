import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptAiClaimsInNode, createNode, dependencyChanges, emptyClaim, findStaleAcceptedClaims, getRevisionChanges,
  getRevisionDiff, getRevisionImpact, getRevisionReviews, reviseNode,
} from '../src/domain.ts';
import { makeInitialVault } from '../src/seed.ts';
import { previewNodeRevision } from '../src/domain/revisionPreview.ts';
import { highlights } from '../src/components/workbench/revisions/highlights.ts';

const human = text => ({ ...emptyClaim(), text, unknownReason: '' });
const step = (id, title) => ({ id, title, instructions: human(title), cues: {}, media: [], failures: [] });
const link = (node, version = null, type = 'prerequisite') => ({ nodeId: node.id, version, type });
function add(vault, deps = []) {
  const node = createNode(vault);
  node.dependencies = deps;
  vault.nodes.push(node);
  return node;
}

test('Comparison ignores bookkeeping and property order, but shows actual amounts, metadata, sources and archive status', () => {
  const before = createNode(makeInitialVault());
  before.inputs = [{ glossaryId: 'G-00001', quantity: '1', unit: 'kg', specification: human('Sample') }];
  const after = reviseNode(before, 'A new revision note');
  after.summary = Object.fromEntries(Object.entries(after.summary).reverse());
  assert.deepEqual(getRevisionChanges(before, after), []);
  assert.deepEqual(getRevisionDiff(before, after), []);
  after.inputs[0].quantity = '2';
  after.inputs[0].specification.sourceIds.push('paper-a');
  after.summary.unknownReason = 'New reason';
  after.archived = true;
  const changes = getRevisionChanges(before, after);
  assert.equal(changes.length, 4);
  assert.ok(changes.some(row => row.before === '1' && row.after === '2' && row.section === 'Inputs'));
  assert.ok(changes.some(row => row.label.includes('Sources') && row.before === null && row.after === 'paper-a'));
  assert.ok(changes.some(row => row.after === 'New reason'));
  assert.ok(changes.some(row => row.before === 'Active' && row.after === 'Archived'));
  assert.throws(() => getRevisionChanges(before, { ...after, id: 'PA000002' }), /same node/);
});

test('A moved step or failure keeps its identity when a nested claim or media link changes', () => {
  const before = createNode(makeInitialVault());
  before.steps = [step('a', 'First'), step('b', 'Second')];
  before.steps[0].failures.push({
    id: 'f', severity: 'Low', description: human('Example'), cause: human('Original'), resolution: human('Resolution'),
  });
  before.steps[0].cues.visual = human('Visible');
  const after = reviseNode(before);
  after.steps.reverse();
  after.steps[1].failures[0].cause.text = 'Edited';
  after.steps[1].media = [{ type: 'archive-org', ref: 'example', timestampSeconds: 12 }];
  const changes = getRevisionChanges(before, after);
  assert.equal(changes.filter(row => row.label.includes('instructions')).length, 0);
  assert.ok(changes.some(row => row.earlierLabel?.includes('Step 1') && row.label.includes('Step 2') && row.after === 'Edited'));
  assert.ok(changes.some(row => row.section === 'Media' && row.before === null && row.after.includes('12s')));
  assert.ok(changes.every(row => row.before !== 'Visible' && row.after !== 'Visible'));
});

test('Word highlights preserve both inputs exactly across punctuation, unicode, whitespace and long unrelated edits', () => {
  for (const [a, b] of [
    ['Open the old record.', 'Open the new record.'], ['bir\niki', 'bir\nüç 🌳'], ['', 'Added'], ['Removed', ''],
    ['same', 'same'], ['ab c d! ab', 'ab c! d ab'], ['left '.repeat(2000), 'right '.repeat(2000)],
    ['a'.repeat(100000), 'b'.repeat(100000)],
  ]) {
    const [left, right] = highlights(a, b);
    const join = parts => parts.map(part => part.text).join('');
    assert.equal(join(left), a);
    assert.equal(join(right), b);
    assert.equal(join(left.filter(x => !x.changed)), join(right.filter(x => !x.changed)));
  }
  const pair = highlights('Open the old record.', 'Open the new record.');
  assert.deepEqual(pair.map(parts => parts.find(p => p.changed).text), ['old', 'new']);
});

test('Link changes show repins, additions and removals and match by kind even for the same target', () => {
  const vault = makeInitialVault();
  const first = add(vault), second = add(vault);
  const before = add(vault, [link(first), link(first, 1, 'improves')]);
  const after = reviseNode(before);
  after.dependencies = [link(second), link(first, 1)];
  const changes = dependencyChanges(before, after);
  assert.equal(changes.length, 3);
  assert.equal(changes[0].before.version, null);
  assert.equal(changes[0].after.version, 1);
  assert.equal(changes[1].type, 'improves');
  assert.equal(changes[1].after, undefined);
  assert.equal(changes[2].before, undefined);
  assert.equal(dependencyChanges(null, after).length, 2);
  assert.deepEqual(dependencyChanges(after, after), []);
  const reordered = reviseNode(after);
  reordered.dependencies.reverse();
  assert.deepEqual(getRevisionChanges(after, reordered).map(row => row.label), ['Link order']);
  assert.deepEqual(dependencyChanges(after, reordered), []);
});

test('Current impact follows exact intermediate versions but separates pinned and improvement links at the root', () => {
  const vault = makeInitialVault();
  const root = add(vault);
  const previous = add(vault, [link(root)]);
  const pinned = add(vault, [link(root, 1)]);
  const current = { ...reviseNode(previous), dependencies: [] };
  vault.nodes.push(current);
  const throughPrevious = add(vault, [link(previous, 1)]);
  add(vault, [link(current)]);
  add(vault, [link(pinned)]);
  const feedback = add(vault, [link(root, null, 'improves')]);
  add(vault, [link(feedback)]);
  const archived = add(vault, [link(root)]);
  archived.archived = true;
  const direct = add(vault, [link(root), link(throughPrevious)]);
  const original = structuredClone(vault);
  const { following, pinned: fixed, improvements } = getRevisionImpact(vault, root.id);
  assert.deepEqual(following.map(row => [row.node.id, row.depth]), [[direct.id, 1], [throughPrevious.id, 2]]);
  assert.equal(following[1].via.revisionId, previous.revisionId);
  assert.deepEqual(fixed.map(item => item.node.id), [pinned.id]);
  assert.deepEqual(improvements.map(item => item.node.id), [feedback.id]);
  assert.deepEqual(vault, original);
});

test('Impact traversal is iterative, deduplicates shared paths and stops at cycles', () => {
  const vault = makeInitialVault();
  const root = add(vault);
  const first = add(vault, [link(root)]);
  let last = first;
  for (let i = 3; i <= 3000; i++) {
    last = { ...first, id: 'PA' + String(i).padStart(6, '0'), revisionId: 'test-' + i, dependencies: [link(last)] };
    vault.nodes.push(last);
  }
  first.dependencies.push(link(last));
  const { following } = getRevisionImpact(vault, root.id);
  assert.equal(following.length, 2999);
  assert.equal(following.at(-1).depth, 2999);
});

test('Timeline keeps exact attestations, distinguishes renewed acceptance and never counts a carried name twice', () => {
  const vault = makeInitialVault();
  const v1 = add(vault);
  v1.summary = { ...human('Example'), origin: 'ai-inferred', modelVersion: 'Test model' };
  const v2 = acceptAiClaimsInNode(v1, 'Test reviewer', ['summary']);
  const v3 = reviseNode(v2);
  const v4 = reviseNode(v3);
  v4.summary.text = 'Changed since acceptance';
  vault.nodes.push(v2, v3, v4);
  const stale = findStaleAcceptedClaims(vault);
  const v5 = acceptAiClaimsInNode(v4, 'Test reviewer', ['summary'], 'Checked again', stale);
  vault.nodes.push(v5);
  vault.reviews = [
    { id: 'elsewhere', revisionId: 'other', createdAt: '2026-01-03' },
    { id: 'older', revisionId: v2.revisionId, createdAt: '2026-01-01' },
    { id: 'later', revisionId: v2.revisionId, createdAt: '2026-01-02' },
  ];
  const history = getRevisionReviews(vault, v1.id);
  assert.deepEqual(history.map(row => row.node.version), [5, 4, 3, 2, 1]);
  assert.deepEqual(history.map(row => row.accepted.length), [1, 0, 0, 1, 0]);
  assert.deepEqual(history.map(row => row.carried), [0, 0, 1, 0, 0]);
  assert.deepEqual(history.map(row => row.pending), [0, 1, 0, 0, 1]);
  assert.deepEqual(history[1].renewals, ['Summary']);
  assert.deepEqual(history.flatMap(row => row.attestations.map(review => review.id)), ['later', 'older']);
  assert.ok(getRevisionChanges(v3, v4, stale).some(row => row.after?.includes('renewal required')));
  const v6 = reviseNode(v5);
  v6.summary = { ...v6.summary, text: 'New claim wording', acceptedBy: '' };
  delete v6.summary.acceptanceId;
  vault.nodes.push(v6);
  assert.deepEqual(getRevisionReviews(vault, v1.id)[0].renewals, ['Summary']);
});

test('Draft previews reconcile quantity and severity changes without altering saved or private records', () => {
  const vault = makeInitialVault();
  const saved = add(vault);
  const claim = { ...human('Fixture claim'), origin: 'ai-inferred', modelVersion: 'Fixture', acceptedBy: 'Test reviewer', acceptanceId: 'prior' };
  saved.inputs = [{ glossaryId: 'G-00001', quantity: '1', unit: 'kg', specification: { ...claim } }];
  saved.steps.push(step('s', 'Examine records'));
  saved.steps[0].failures.push({ id: 'f', severity: 'Low', description: { ...claim }, cause: human('Cause'), resolution: human('Resolution') });
  saved.summary = { ...claim };
  const direct = add(vault, [link(saved)]);
  const indirect = add(vault, [link(direct)]);
  const fixed = add(vault, [link(saved, 1)]);
  const draft = reviseNode(saved);
  draft.inputs[0].quantity = '2';
  draft.steps[0].failures[0].severity = 'High';
  const snapshot = structuredClone({ vault, draft });
  const { candidate, review, following, pinned } = previewNodeRevision(vault, saved, draft);
  assert.deepEqual({ vault, draft }, snapshot);
  assert.equal(candidate.inputs[0].specification.acceptedBy, '');
  assert.equal(candidate.steps[0].failures[0].description.acceptanceId, undefined);
  assert.equal(review.pending, 2);
  assert.equal(review.carried, 1);
  assert.deepEqual(review.renewals, ['Input 1: specification', 'Step 1, failure 1: description']);
  assert.deepEqual(following.map(item => item.node.id), [direct.id, indirect.id]);
  assert.deepEqual(pinned.map(item => item.node.id), [fixed.id]);
  assert.equal(candidate.summary.acceptanceId, 'prior');
});

test('A draft keeps stale claims pending, and a new pending claim has no prior decision', () => {
  const vault = makeInitialVault();
  const v1 = add(vault);
  v1.summary = { ...human('Original'), origin: 'ai-inferred', modelVersion: 'Fixture', acceptedBy: 'Reviewer' };
  const saved = reviseNode(v1);
  saved.summary.text = 'Unreviewed edit';
  vault.nodes.push(saved);
  const draft = reviseNode(saved, 'Added a criterion');
  draft.successCriteria.push({ ...human('Pending'), origin: 'ai-inferred', modelVersion: 'Fixture' });
  const { review, candidate, stale } = previewNodeRevision(vault, saved, draft);
  assert.equal(review.carried, 0);
  assert.equal(review.pending, 2);
  assert.deepEqual(review.renewals, ['Summary']);
  assert.equal(stale.has(candidate.revisionId + ':summary'), true);
});
