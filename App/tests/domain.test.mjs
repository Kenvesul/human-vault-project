import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptAiClaimsInNode, createNode, detectNearDuplicates, emptyClaim, formatCitation, getAuditSummary, getChainBillOfMaterials, getDependents, getPendingReviewItems, getPrerequisiteChain, getRevisionDiff, getTier, getRecordedTiers, latestGlossary, latestNodes, latestTaxonomyProposals, migrateLegacy, nextNodeId, reviseNode, validateNode, validateVault } from '../src/domain.ts';
import { makeDemoNodes, makeInitialVault } from '../src/seed.ts';

const errors = vault => validateVault(vault).filter(item => item.severity === 'error');
const sourced = (text = 'Explicit test observation') => ({ ...emptyClaim(), text, unknownReason: '', sourceIds: ['source-1'], contributor: 'Test author', confidence: 'medium' });

function completeFixture() {
  const vault = makeInitialVault();
  vault.sources.push({ id: 'source-1', title: 'Test evidence record', url: 'https://example.org/evidence', kind: 'field-report', authors: 'Test author', locator: 'Test section 1', license: '', rights: 'reference-only', accessedAt: new Date().toISOString(), notes: '' });
  vault.glossary.push({ id: 'G-00001', revisionId: 'glossary-revision-1', version: 1, name: 'Test output', category: 'Concept', definition: sourced(), aliases: [], regionalVariants: [], substitutions: [], state: 'accepted', reviewedBy: 'Test reviewer', archived: false, createdAt: new Date().toISOString(), changeNote: 'Test fixture' });
  const node = createNode(vault);
  Object.assign(node, { title: 'A test record', tags: ['Materials'], author: 'Test author', summary: sourced(), outputSpecification: sourced(), outputs: [{ glossaryId: 'G-00001', quantity: '1', unit: 'record', specification: sourced() }], safety: [sourced()], successCriteria: [sourced()], steps: [{ id: 'step-1', title: 'Test step', instructions: sourced(), cues: { visual: sourced() }, failures: [{ id: 'failure-1', description: sourced(), cause: sourced(), resolution: sourced(), severity: 'Low' }], media: [] }] });
  vault.nodes.push(node);
  return { vault, node };
}

const review = (node, kind = 'expert', overrides = {}) => ({ id: crypto.randomUUID(), revisionId: node.revisionId, kind, reviewer: 'Independent reviewer', qualification: 'Documented relevant expertise', createdAt: new Date().toISOString(), outcome: kind === 'expert' ? 'approved' : 'successful', notes: 'Direct assessment of this exact revision', evidenceUrl: 'https://example.org/evidence', independent: true, conditions: 'Recorded test conditions', measurements: 'Recorded test measurements', deviations: 'None recorded', ...overrides });

test('initial vault has no invented knowledge and unknown drafts remain saveable', () => {
  const vault = makeInitialVault();
  assert.deepEqual(errors(vault), []);
  assert.equal(vault.nodes.length + vault.glossary.length + vault.reviews.length + vault.sources.length, 0);
  const node = createNode(vault); vault.nodes.push(node);
  assert.deepEqual(errors(vault), []);
  assert.equal(node.summary.text, null);
  assert.ok(node.summary.unknownReason);
  assert.equal(getTier(node, vault), 'Draft');
  assert.ok(validateNode(node, vault).some(item => item.severity === 'warning'));
  assert.equal(emptyClaim(' ').unknownReason, 'Not yet documented');
});

test('canonical identifier generator handles decimal, overflow and capacity boundaries', () => {
  assert.equal(nextNodeId([]), 'PA000001');
  assert.equal(nextNodeId([{ id: 'PA999999' }]), 'PAA00000');
  assert.equal(nextNodeId([{ id: 'PAA99999' }]), 'PAB00000');
  assert.equal(nextNodeId([{ id: 'PAZ99998' }]), 'PAZ99999');
  assert.equal(nextNodeId([{ id: 'MA999999' }], 'MA'), 'MAA00000');
  assert.throws(() => nextNodeId([{ id: 'PAZ99999' }]), /remaining identifiers/);
  assert.throws(() => nextNodeId([], 'ZZ'), /valid/);
});

test('revisions deep copy records and latest queries do not resurrect archived history', () => {
  const { vault, node } = completeFixture();
  const revised = reviseNode(node, 'Archive'); revised.archived = true; revised.summary.text = 'Different text'; vault.nodes.push(revised);
  assert.equal(revised.version, 2); assert.notEqual(revised.revisionId, node.revisionId); assert.notEqual(revised.summary.text, node.summary.text);
  assert.deepEqual(latestNodes(vault), []); assert.deepEqual(latestNodes(vault, true), [revised]);
  const glossaryRevision = { ...structuredClone(vault.glossary[0]), revisionId: 'glossary-revision-2', version: 2, state: 'rejected' }; vault.glossary.push(glossaryRevision);
  assert.deepEqual(latestGlossary(vault), []); assert.deepEqual(latestGlossary(vault, true), [glossaryRevision]);
  assert.deepEqual(errors(vault), []);
});

test('automatic checks cannot promote records to a human evidence tier', () => {
  const { vault, node } = completeFixture();
  assert.deepEqual(validateNode(node, vault), []);
  assert.equal(getTier(node, vault), 'Internally consistent');
  vault.reviews.push(review(node)); assert.equal(getTier(node, vault), 'Expert reviewed');
  vault.reviews.push(review(node, 'replication')); assert.equal(getTier(node, vault), 'Physically replicated');
  const next = reviseNode(node); vault.nodes.push(next); assert.equal(getTier(next, vault), 'Internally consistent');
  assert.equal(getTier(node, vault), 'Physically replicated');
});

test('explicit unknowns are honest documented fields and can pass internal consistency', () => {
  const { vault, node } = completeFixture();
  node.steps[0].cues.visual = emptyClaim('No clear visual cue in the available sources');
  node.steps[0].failures[0].cause = emptyClaim('Cause has not been established');
  assert.ok(validateNode(node, vault).some(item => item.message.startsWith('Unknown:')));
  assert.deepEqual(errors(vault), []);
  assert.equal(getTier(node, vault), 'Internally consistent');
  node.summary.sourceIds = []; assert.equal(getTier(node, vault), 'Draft');
});

test('replication requires prior complete expert approval of the exact same revision', () => {
  const { vault, node } = completeFixture();
  node.createdAt = '2026-01-01T00:00:00.000Z';
  const replication = review(node, 'replication', { createdAt: '2026-01-01T02:00:00.000Z' });
  vault.reviews.push(replication);
  assert.ok(errors(vault).some(item => /expert approval.*recorded first/.test(item.message)));
  const expert = review(node, 'expert', { createdAt: '2026-01-01T03:00:00.000Z' }); vault.reviews.push(expert);
  assert.ok(errors(vault).some(item => /recorded first/.test(item.message)), 'Later approval must not retroactively qualify earlier replication');
  expert.createdAt = '2026-01-01T01:00:00.000Z'; assert.deepEqual(errors(vault), []); assert.equal(getTier(node, vault), 'Physically replicated');
  expert.independent = false; assert.ok(errors(vault).some(item => /recorded first/.test(item.message)));
  expert.independent = true;
  const next = reviseNode(node); next.createdAt = '2026-01-01T01:30:00.000Z'; vault.nodes.push(next); replication.revisionId = next.revisionId;
  assert.ok(errors(vault).some(item => /recorded first/.test(item.message)), 'A different revision cannot borrow the approval');
});

test('incomplete, non-independent and contradictory human evidence does not elevate tiers', () => {
  const { vault, node } = completeFixture();
  vault.reviews.push(review(node, 'expert', { independent: false })); assert.equal(getTier(node, vault), 'Internally consistent');
  vault.reviews.push(review(node));
  vault.reviews.push(review(node, 'replication', { measurements: '' })); assert.equal(getTier(node, vault), 'Expert reviewed');
  vault.reviews.push(review(node, 'expert', { outcome: 'changes-requested' })); assert.equal(getTier(node, vault), 'Internally consistent');
});

test('unsaved content changes cannot borrow evidence by retaining a reviewed revision ID', () => {
  const { vault, node } = completeFixture(); vault.reviews.push(review(node));
  const changed = structuredClone(node); changed.summary.text = 'Changed assertion';
  assert.equal(getTier(changed, vault), 'Internally consistent');
  assert.equal(getTier(structuredClone(node), vault), 'Expert reviewed');
});

test('historical revisions and reviews cannot have backwards timestamps', () => {
  const { vault, node } = completeFixture();
  const changed = reviseNode(node); changed.createdAt = '2020-01-01T00:00:00.000Z'; vault.nodes.push(changed);
  assert.ok(errors(vault).some(item => /run backwards/.test(item.message)));
  vault.nodes.pop(); vault.reviews.push(review(node, 'expert', { createdAt: '2020-01-01T00:00:00.000Z' }));
  assert.ok(errors(vault).some(item => /precede/.test(item.message)));
});

test('unsupported, legacy and unaccepted AI claims remain draft even with recorded reviews', () => {
  const { vault, node } = completeFixture(); vault.reviews.push(review(node));
  node.summary.sourceIds = []; assert.equal(getTier(node, vault), 'Draft');
  node.summary = { ...sourced(), origin: 'legacy' }; assert.equal(getTier(node, vault), 'Draft');
  node.summary = { ...sourced(), origin: 'ai-inferred', modelVersion: 'example-model', acceptedBy: '' }; assert.equal(getTier(node, vault), 'Draft');
  node.summary.acceptedBy = 'Human curator'; assert.equal(getTier(node, vault), 'Expert reviewed');
});

test('human edits and acceptance retain inherited AI origin and model provenance', () => {
  const { vault, node } = completeFixture();
  node.summary = { ...sourced(), origin: 'ai-inferred', modelVersion: 'test-model-v1', acceptedBy: 'Human reviewer' };
  const changed = reviseNode(node); changed.summary.text = 'A complete human rewrite of the inherited field'; changed.summary.origin = 'human'; changed.summary.modelVersion = ''; vault.nodes.push(changed);
  assert.ok(errors(vault).some(item => /AI-derived claim lineage/.test(item.message)));
  changed.summary.origin = 'ai-inferred'; assert.ok(errors(vault).some(item => /AI-derived claim lineage/.test(item.message)));
  changed.summary.modelVersion = 'test-model-v1'; changed.summary.acceptedBy = 'Another human reviewer';
  assert.deepEqual(errors(vault), []);
  assert.equal(getTier(changed, vault), 'Internally consistent');
});

test('AI lineage follows stable nested IDs, unchanged moved text and glossary revisions', () => {
  const { vault, node } = completeFixture();
  node.steps[0].instructions = { ...sourced('Distinct AI-derived instruction'), origin: 'ai-inferred', modelVersion: 'test-model', acceptedBy: 'Human reviewer' };
  const changed = reviseNode(node); const originalStep = changed.steps[0];
  changed.steps.unshift({ id: 'new-step', title: 'New unrelated step', instructions: sourced('Distinct human instruction'), cues: { visual: sourced() }, failures: [{ id: 'new-failure', severity: 'Low', description: sourced(), cause: sourced(), resolution: sourced() }], media: [] }); vault.nodes.push(changed);
  assert.deepEqual(errors(vault), [], 'Reordering must not transfer the AI label to an unrelated step');
  originalStep.id = 'replaced-step-id'; originalStep.instructions.origin = 'human'; originalStep.instructions.modelVersion = '';
  assert.ok(errors(vault).some(item => /AI-derived claim lineage/.test(item.message)), 'Changing the nested ID must not launder identical text');
  vault.nodes.pop(); vault.glossary[0].definition = { ...sourced('Distinct AI definition'), origin: 'ai-inferred', modelVersion: 'test-model', acceptedBy: 'Human reviewer' };
  const term = { ...structuredClone(vault.glossary[0]), revisionId: 'glossary-v2', version: 2 }; term.definition.origin = 'human'; term.definition.modelVersion = ''; vault.glossary.push(term);
  assert.ok(errors(vault).some(item => item.path.startsWith('glossary[1]') && /AI-derived claim lineage/.test(item.message)));
});

test('AI failure lineage follows its stable ID when moved to another step and rewritten', () => {
  const { vault, node } = completeFixture();
  node.steps[0].failures[0].cause = { ...sourced('Original AI test cause'), origin: 'ai-inferred', modelVersion: 'test-model', acceptedBy: 'Human reviewer' };
  const next = reviseNode(node);
  const movedFailure = next.steps[0].failures.pop();
  next.steps.push({ ...structuredClone(next.steps[0]), id: 'second-step', failures: [movedFailure] });
  movedFailure.cause.text = 'Human edit of the moved test cause';
  vault.nodes.push(next);
  assert.deepEqual(errors(vault), [], 'Moving and editing with retained provenance is valid');
  movedFailure.cause.modelVersion = '';
  assert.ok(errors(vault).some(item => item.path === 'nodes[1].steps[1].failures[0].cause' && /AI-derived claim lineage/.test(item.message)), 'Moving must not allow model provenance to be removed');
  movedFailure.cause.origin = 'human';
  assert.ok(errors(vault).some(item => /AI-derived claim lineage/.test(item.message)), 'The same failure ID must retain its AI origin across parent steps');
});

test('whitespace edits preserve independent human provenance for existing identical wording', () => {
  const { vault, node } = completeFixture();
  node.summary = { ...sourced(), origin: 'ai-inferred', modelVersion: 'test-model', acceptedBy: 'Human reviewer' };
  const next = reviseNode(node);
  next.steps[0].instructions.text = `  ${next.steps[0].instructions.text}  `;
  vault.nodes.push(next);
  assert.deepEqual(errors(vault), [], 'Whitespace does not turn an existing human claim into moved AI text');
  assert.equal(getTier(next, vault), 'Internally consistent');
  next.steps[0].id = 'new-step';
  assert.ok(errors(vault).some(item => /AI-derived claim lineage/.test(item.message)), 'Newly moved AI wording still requires provenance');
});

test('obsolete stored status fields never determine an evidence tier', () => {
  const vault = makeInitialVault(); const node = createNode(vault); vault.nodes.push(node);
  node.status = 'Complete'; node.evidenceTier = 'Physically replicated';
  assert.equal(getTier(node, vault), 'Draft');
});

test('missing source links are errors and incomplete citations are warnings', () => {
  const { vault, node } = completeFixture(); node.summary.sourceIds.push('nonexistent');
  assert.ok(errors(vault).some(item => /Source nonexistent/.test(item.message)));
  node.summary.sourceIds.pop(); vault.sources[0].locator = '';
  assert.deepEqual(errors(vault), []); assert.equal(getTier(node, vault), 'Draft');
});

test('prerequisite cycles and missing exact pins fail, improvement feedback is allowed', () => {
  const vault = makeDemoNodes(makeInitialVault()); const [first, second] = vault.nodes;
  first.dependencies.push({ nodeId: second.id, type: 'prerequisite', version: null });
  assert.ok(errors(vault).some(item => /cycle/.test(item.message)));
  first.dependencies[0].type = 'improves'; assert.deepEqual(errors(vault), []);
  second.dependencies[0].version = 2; assert.ok(errors(vault).some(item => /version 2/.test(item.message)));
  second.dependencies[0] = { nodeId: second.id, type: 'prerequisite', version: 1 }; assert.ok(errors(vault).some(item => /own prerequisite/.test(item.message)));
});

test('valid pinned revision chains are not mistaken for entity-level cycles', () => {
  const vault = makeDemoNodes(makeInitialVault()); const [first, second] = vault.nodes;
  second.dependencies[0].version = 1;
  const firstV2 = reviseNode(first); firstV2.dependencies = [{ nodeId: second.id, type: 'prerequisite', version: 1 }]; vault.nodes.push(firstV2);
  assert.deepEqual(errors(vault), [], 'A v2 → B v1 → A v1 is a valid revision DAG');
  firstV2.dependencies = [{ nodeId: first.id, type: 'prerequisite', version: 1 }];
  assert.ok(errors(vault).some(item => /own prerequisite/.test(item.message)), 'Direct entity self prerequisites remain disallowed policy even with earlier pins');
});

test('pinned history uses exact revisions even when newer target revisions exist', () => {
  const vault = makeDemoNodes(makeInitialVault()); const [first, second] = vault.nodes;
  second.dependencies[0].version = 1;
  const firstV2 = reviseNode(first);
  firstV2.dependencies = [{ nodeId: second.id, type: 'prerequisite', version: 1 }];
  const secondV2 = reviseNode(second);
  secondV2.dependencies[0].version = 2;
  vault.nodes.push(firstV2, secondV2);
  vault.nodes.reverse();
  assert.deepEqual(errors(vault), [], 'B v2 → A v2 → B v1 → A v1 is valid regardless of storage order');
  firstV2.dependencies[0].version = 2;
  assert.ok(errors(vault).some(item => /cycle/.test(item.message)), 'A v2 → B v2 → A v2 is a real revision cycle');
  firstV2.dependencies[0].type = 'improves';
  assert.deepEqual(errors(vault), [], 'Improvement links do not introduce prerequisite cycles');
});

test('unpinned edges in historical revisions still resolve to latest and detect cycles', () => {
  const vault = makeDemoNodes(makeInitialVault()); const [first, second] = vault.nodes;
  const firstV2 = reviseNode(first);
  firstV2.dependencies = [{ nodeId: second.id, type: 'prerequisite', version: 1 }];
  const secondV2 = reviseNode(second); secondV2.dependencies = [];
  vault.nodes.push(firstV2, secondV2);
  assert.ok(errors(vault).some(item => /cycle/.test(item.message)), 'A v2 → B v1 → latest A remains a cycle even though latest B has no prerequisites');
  second.dependencies[0].version = 1;
  assert.deepEqual(errors(vault), [], 'Pinning B v1 to A v1 breaks the cycle');
});

test('archiving preserves history and requires active dependents to pin an available revision', () => {
  const vault = makeDemoNodes(makeInitialVault()); const [first, second] = vault.nodes;
  const archived = reviseNode(first); archived.archived = true; vault.nodes.push(archived);
  assert.ok(errors(vault).some(item => /archived revision/.test(item.message)));
  second.dependencies[0].version = 1; assert.deepEqual(errors(vault), []);
  second.dependencies[0].version = 2; assert.ok(errors(vault).some(item => /archived revision/.test(item.message)));
});

test('proposed glossary references save with warnings; rejected or absent references fail', () => {
  const { vault, node } = completeFixture(); vault.glossary[0].state = 'proposed';
  assert.deepEqual(errors(vault), []); assert.equal(getTier(node, vault), 'Draft');
  vault.glossary[0].state = 'rejected'; assert.ok(errors(vault).some(item => /unavailable glossary/.test(item.message)));
  vault.glossary = []; assert.ok(errors(vault).some(item => /does not exist/.test(item.message)));
});

test('duplicate revision IDs, version gaps, source IDs and review IDs are rejected', () => {
  const { vault, node } = completeFixture();
  const next = reviseNode(node); next.version = 3; vault.nodes.push(next); assert.ok(errors(vault).some(item => /each version/.test(item.message)));
  next.version = 2; next.revisionId = node.revisionId; assert.ok(errors(vault).some(item => /globally unique/.test(item.message)));
  vault.nodes.pop(); vault.sources.push(structuredClone(vault.sources[0])); assert.ok(errors(vault).some(item => /unique within/.test(item.message)));
  vault.sources.pop(); const evidence = review(node); vault.reviews.push(evidence, structuredClone(evidence)); assert.ok(errors(vault).some(item => /unique within/.test(item.message)));
});

test('structural validator rejects malformed nested data, unsafe URLs and nonfinite coordinates', () => {
  const { vault } = completeFixture();
  const mutations = [
    v => { v.nodes = null; },
    v => { v.nodes[0].steps = [{ title: 'Malformed' }]; },
    v => { v.nodes[0].steps[0].cues.magic = sourced(); },
    v => { v.nodes[0].summary.text = null; v.nodes[0].summary.unknownReason = ''; },
    v => { v.nodes[0].summary.text = ' '; v.nodes[0].summary.unknownReason = ''; },
    v => { v.nodes[0].tags = ['Invented']; },
    v => { v.nodes[0].epoch = 'Invented'; },
    v => { v.sources[0].url = 'javascript:alert(1)'; },
    v => { v.sources[0].url = 'https://user:secret@example.org'; },
    v => { v.nodes[0].media = [{ type: 'youtube', ref: 'https://example.org/video', timestampSeconds: 0 }]; },
    v => { v.nodes[0].media = [{ type: 'partner', ref: 'https://example.org/video', timestampSeconds: Infinity }]; },
    v => { v.positions[v.nodes[0].id] = { x: Infinity, y: 0 }; },
    v => { v.nodes[0].createdAt = 'yesterday'; },
    v => { v.nodes[0].version = 1.5; },
    v => { v.nodes[0].id = 'PA000000'; },
  ];
  for (const mutation of mutations) { const broken = structuredClone(vault); mutation(broken); assert.ok(errors(broken).length, String(mutation)); }
});

test('hostile arbitrary input never throws during validation', () => {
  const throwing = new Proxy({}, { get() { throw new Error('No access'); } });
  for (const value of [null, undefined, false, 1, '', [], {}, throwing, { get nodes() { throw new Error('No access'); } }]) assert.doesNotThrow(() => { assert.ok(errors(value).length); });
});

test('duplicate step and failure identifiers are rejected even across steps', () => {
  const { vault, node } = completeFixture(); node.steps[0].failures[0].id = node.steps[0].id;
  assert.ok(errors(vault).some(item => /Step and failure identifiers/.test(item.message)));
});

test('legacy migration remaps every dependency, material, tool and graph position', () => {
  const legacy = {
    glossary: [{ id: 'G-00001', name: 'Legacy term', category: 'Material', definition: 'Unsupported legacy text' }, { id: 'old-tool', name: 'Legacy tool', category: 'Tool', definition: 'Unsupported legacy text' }],
    nodes: [
      { id: 'P-A00001', title: 'Legacy A', epoch: 'Paleolithic', tags: ['Materials'], inputMaterials: ['G-00001', 'old-tool'], outputMaterials: ['G-00001'], primaryYoutubeUrl: 'https://www.youtube.com/watch?v=abcdefghijk', steps: [{ title: 'Old step', description: 'Unverified description', failureModes: [{ description: 'Unknown condition', criticality: 'High' }] }], prerequisites: [], status: 'Complete', x: 10, y: 20 },
      { id: 'P-M00002', title: 'Legacy B', epoch: 'Bronze Age', tags: [], inputMaterials: [], outputMaterials: [], steps: [], prerequisites: ['P-A00001'], status: 'Complete' },
    ],
  };
  const migrated = migrateLegacy(legacy);
  assert.deepEqual(errors(migrated), []);
  assert.deepEqual(migrated.nodes.map(node => node.id), ['PA000001', 'PM000002']);
  assert.equal(migrated.nodes[1].dependencies[0].nodeId, 'PA000001');
  assert.deepEqual(migrated.positions.PA000001, { x: 10, y: 20 });
  assert.deepEqual(migrated.nodes[0].inputs.map(item => item.glossaryId), ['G-00001']);
  assert.equal(migrated.nodes[0].tools[0], migrated.glossary[1].id);
  assert.equal(migrated.nodes[0].steps[0].instructions.origin, 'legacy');
  assert.equal(migrated.nodes[0].steps[0].instructions.text, 'Unverified description');
  assert.equal(migrated.nodes[0].steps[0].failures[0].cause.text, null);
  assert.equal(migrated.sources.length + migrated.reviews.length, 0);
  assert.ok(migrated.nodes.every(node => getTier(node, migrated) === 'Draft'));
  assert.ok(migrated.glossary.every(term => term.state === 'proposed'));
  legacy.nodes[1].prerequisites = ['missing']; assert.throws(() => migrateLegacy(legacy), /does not exist/);
});

test('migration refuses malformed data instead of silently clearing records', () => {
  assert.throws(() => migrateLegacy({ nodes: [], glossary: null }), /arrays/);
  assert.throws(() => migrateLegacy({ nodes: [{ id: 'P-A00001' }], glossary: [] }), /malformed/);
  assert.throws(() => migrateLegacy({ nodes: [], glossary: [{ id: 'G-00001' }] }), /malformed/);
});


test('malformed reviews block all evidence before any reviewer fields are read', () => {
  const { vault, node } = completeFixture();
  vault.reviews.push(review(node), review(node, 'replication', { reviewer: null }));
  assert.ok(errors(vault).some(d => d.path === 'reviews[1].reviewer'));
  assert.equal(getRecordedTiers(vault).get(node.revisionId), 'Draft');
  assert.equal(getTier(node, vault), 'Draft');
  assert.equal(getAuditSummary(vault).tierCounts.Draft, 1);
});

test('the earliest complete approval counts regardless of review order and stays on its own revision', () => {
  const { vault, node } = completeFixture();
  node.createdAt = '2026-01-01T00:00:00Z';
  const later = reviseNode(node);
  later.createdAt = '2026-01-01T01:00:00Z';
  vault.nodes.unshift(later);
  const first = review(node, 'expert', { createdAt: '2026-01-02T00:00:00Z' });
  const repeat = review(node, 'expert', { createdAt: '2026-01-04T00:00:00Z' });
  const replication = review(node, 'replication', { createdAt: '2026-01-03T00:00:00Z' });
  vault.reviews.push(replication, repeat, first);
  const before = structuredClone(vault);
  assert.deepEqual(errors(vault), []);
  const tiers = getRecordedTiers(vault);
  assert.equal(tiers.get(node.revisionId), 'Physically replicated');
  assert.equal(tiers.get(later.revisionId), 'Internally consistent');
  assert.equal(getAuditSummary(vault).tierCounts['Internally consistent'], 1);
  assert.deepEqual(vault, before);
  first.independent = false;
  assert.ok(errors(vault).some(d => d.path === 'reviews[0]' && /recorded first/.test(d.message)));
});

test('stale nested claims share paths across validation, review queues, acceptance and audits', () => {
  const { vault, node } = completeFixture();
  const claim = { ...sourced(), origin: 'ai-inferred', modelVersion: 'test-model', acceptedBy: 'Reviewer' };
  node.steps[0].failures[0].cause = claim;
  const revised = reviseNode(node);
  revised.steps[0].failures[0].severity = 'High';
  vault.nodes.unshift(revised);
  const path = 'steps[0].failures[0].cause';
  assert.ok(validateVault(vault).some(d => d.path === `nodes[0].${path}` && /renewed/.test(d.message)));
  assert.deepEqual(getPendingReviewItems(vault).aiClaims.map(item => item.claimPath), [path]);
  assert.equal(getRecordedTiers(vault).get(revised.revisionId), 'Draft');
  assert.equal(getAuditSummary(vault).unacceptedAiClaims, 1);
  const stale = new Set([`${revised.revisionId}:${path}`]);
  const accepted = acceptAiClaimsInNode(revised, 'Second reviewer', [path], undefined, stale);
  vault.nodes.push(accepted);
  assert.equal(getPendingReviewItems(vault).aiClaims.length, 0);
  assert.equal(getAuditSummary(vault).acceptedAiClaims, 1);
  assert.equal(getRecordedTiers(vault).get(accepted.revisionId), 'Internally consistent');
  assert.equal(claim.acceptedBy, 'Reviewer');
});

test('batched evidence tiers preserve revision-specific and global validation decisions', () => {
  const { vault, node } = completeFixture();
  vault.reviews.push(review(node));
  vault.reviews.push(review(node, 'replication'));
  const next = reviseNode(node); vault.nodes.push(next);
  const draft = createNode(vault); vault.nodes.push(draft);
  function compare() {
    const tiers = getRecordedTiers(vault);
    for (const record of vault.nodes) assert.equal(tiers.get(record.revisionId), getTier(record, vault));
    return tiers;
  }
  assert.equal(compare().get(node.revisionId), 'Physically replicated');
  assert.equal(compare().get(next.revisionId), 'Internally consistent');
  assert.equal(compare().get(draft.revisionId), 'Draft');
  next.dependencies.push({nodeId:'PA999999', version:null, type:'prerequisite'});
  assert.equal(compare().get(next.revisionId), 'Draft');
  assert.equal(compare().get(node.revisionId), 'Physically replicated');
  vault.sources[0].url = 'javascript:invalid';
  assert.ok([...compare().values()].every(tier => tier === 'Draft'));
});

test('prerequisite chain, dependents, bill of materials, and revision diffs work accurately', () => {
  const { vault, node } = completeFixture();
  vault.glossary.push({ id: 'G-00002', revisionId: 'glossary-tool-1', version: 1, name: 'Test Hammer', category: 'Tool', definition: sourced(), aliases: [], regionalVariants: [], substitutions: [], state: 'accepted', reviewedBy: 'Test reviewer', archived: false, createdAt: new Date().toISOString(), changeNote: 'Tool fixture' });
  node.inputs = [{ glossaryId: 'G-00001', quantity: '2', unit: 'kg', specification: sourced() }];
  node.tools = ['G-00002'];
  const mid = createNode(vault);
  Object.assign(mid, { title: 'Intermediate step', tags: ['Tools'], author: 'Test author', summary: sourced(), outputSpecification: sourced(), outputs: [{ glossaryId: 'G-00001', quantity: '1', unit: 'unit', specification: sourced() }], safety: [sourced()], successCriteria: [sourced()], dependencies: [{ nodeId: node.id, type: 'prerequisite', version: 1 }], steps: [{ id: 'mid-step', title: 'Mid', instructions: sourced(), cues: { visual: sourced() }, failures: [{ id: 'mid-f', description: sourced(), cause: sourced(), resolution: sourced(), severity: 'Low' }], media: [] }] });
  vault.nodes.push(mid);
  const top = createNode(vault);
  Object.assign(top, { title: 'Top assembly', tags: ['Tools'], author: 'Test author', summary: sourced(), outputSpecification: sourced(), outputs: [{ glossaryId: 'G-00001', quantity: '1', unit: 'unit', specification: sourced() }], safety: [sourced()], successCriteria: [sourced()], dependencies: [{ nodeId: mid.id, type: 'prerequisite', version: null }], steps: [{ id: 'top-step', title: 'Top', instructions: sourced(), cues: { visual: sourced() }, failures: [{ id: 'top-f', description: sourced(), cause: sourced(), resolution: sourced(), severity: 'Low' }], media: [] }] });
  vault.nodes.push(top);

  const chain = getPrerequisiteChain(top, vault);
  assert.deepEqual(chain.map(c => c.node.id), [node.id, mid.id]);
  assert.equal(getDependents(node.id, vault).length, 1);
  assert.equal(getDependents(node.id, vault)[0].node.id, mid.id);

  const bom = getChainBillOfMaterials(top, vault);
  assert.equal(bom.length, 2);
  assert.ok(bom.some(item => item.role === 'material' && item.glossaryId === 'G-00001'));
  assert.ok(bom.some(item => item.role === 'tool' && item.glossaryId === 'G-00002'));

  const v2 = reviseNode(top, 'Updated title and tag');
  v2.title = 'Top assembly revised';
  v2.tags = ['Tools', 'Materials'];
  const diffs = getRevisionDiff(top, v2);
  assert.ok(diffs.some(d => d.section === 'Title'));
  assert.ok(diffs.some(d => d.section === 'Tags'));
  assert.match(formatCitation(v2), /PA000003.*version 2/);
});

test('confidence rationale, ORCID format, taxonomy proposals, legacy aliases, and AI acceptance workflow', () => {
  const { vault, node } = completeFixture();
  node.summary = { ...sourced('AI summary'), origin: 'ai-inferred', modelVersion: 'test-model-2', acceptedBy: '', confidenceRationale: 'Primary lab dataset' };
  vault.taxonomyProposals = [{ id: 'tax-1', revisionId: 'tax-rev-1', version: 1, kind: 'tag', value: 'Ceramics', rationale: 'Needed for pottery branch', proposer: 'Curator', state: 'proposed', reviewedBy: '', reviewNote: '', createdAt: new Date().toISOString() }];
  assert.deepEqual(errors(vault), []);
  assert.equal(latestTaxonomyProposals(vault).length, 1);

  const queue = getPendingReviewItems(vault);
  assert.equal(queue.aiClaims.length, 1);
  assert.equal(queue.proposedTaxonomy.length, 1);

  const audit = getAuditSummary(vault);
  assert.equal(audit.unacceptedAiClaims, 1);
  assert.equal(audit.pendingTaxonomyCount, 1);

  const accepted = acceptAiClaimsInNode(node, 'Dr. Human Reviewer');
  vault.nodes.push(accepted);
  assert.deepEqual(errors(vault), []);
  assert.equal(accepted.summary.origin, 'ai-inferred');
  assert.equal(accepted.summary.modelVersion, 'test-model-2');
  assert.equal(accepted.summary.acceptedBy, 'Dr. Human Reviewer');
  assert.equal(getPendingReviewItems(vault).aiClaims.length, 0);

  // ORCID validation rejects malformed IDs and accepts valid format
  vault.reviews.push(review(accepted, 'expert', { orcid: 'not-an-orcid' }));
  assert.ok(errors(vault).some(e => e.path.includes('orcid')));
  vault.reviews[0].orcid = '0000-0002-1825-0097';
  vault.reviews[0].observedAt = '2026-11-28';
  vault.reviews[0].uncertainty = '±2 °C';
  assert.deepEqual(errors(vault), []);

  // Near-duplicate detection catches closely named nodes
  const dup = createNode(vault);
  dup.title = 'A test record';
  dup.summary = sourced('AI summary');
  vault.nodes.push(dup);
  const nearDups = detectNearDuplicates(vault, 0.5);
  assert.ok(nearDups.some(d => d.kind === 'node' && d.similarity >= 0.5));
});

test('legacy migration persists legacy alias mappings for traceability', () => {
  const legacy = {
    glossary: [{ id: 'old-mat', name: 'Flint', category: 'Material', definition: 'Legacy flint' }],
    nodes: [{ id: 'P-A00001', title: 'Knapping', epoch: 'Paleolithic', tags: ['Tools'], inputMaterials: ['old-mat'], outputMaterials: [], prerequisites: [], steps: [], status: 'Complete' }],
  };
  const migrated = migrateLegacy(legacy);
  assert.ok(Array.isArray(migrated.legacyAliases));
  assert.ok(migrated.legacyAliases.some(a => a.kind === 'node' && a.legacyId === 'P-A00001' && a.canonicalId === 'PA000001'));
  assert.ok(migrated.legacyAliases.some(a => a.kind === 'glossary' && a.legacyId === 'old-mat' && a.canonicalId === 'G-00001'));
});
