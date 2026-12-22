import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createImportSession,
  exportBibTeX,
  ImportConflictError,
  MAX_IMPORT_BYTES,
  prepareImport,
  previewImportSession,
  previewPublicationExport,
  serializeBackup,
  serializePublicationExport,
} from '../src/transfer.ts';
import { MemoryRepository } from '../src/repository.ts';
import { makeInitialVault as makeEmptyVault, makeDemoNodes } from '../src/seed.ts';
import { emptyClaim, validateVault } from '../src/domain.ts';
import { acceptanceChangeNote } from '../src/reviewerProfile.ts';

function makeInitialVault() {
  const vault = makeDemoNodes(makeEmptyVault());
  const createdAt = new Date().toISOString();
  vault.glossary.push({ id: 'G-00001', revisionId: crypto.randomUUID(), version: 1, name: 'Example term', category: 'Concept', definition: emptyClaim(), aliases: [], regionalVariants: [], substitutions: [], state: 'proposed', reviewedBy: '', archived: false, createdAt, changeNote: 'Test fixture' });
  vault.sources.push({ id: 'test-source', title: 'Test reference', url: 'https://example.org/reference', kind: 'other', authors: 'Test author', locator: 'Test section', license: '', rights: 'reference-only', accessedAt: createdAt, notes: 'Test fixture only' });
  vault.reviews.push({ id: 'test-review', revisionId: vault.nodes[0].revisionId, kind: 'expert', reviewer: 'Test reviewer', qualification: 'Test fixture only', createdAt, outcome: 'changes-requested', notes: 'Needs evidence', evidenceUrl: '', independent: false, conditions: '', measurements: '', deviations: '' });
  return vault;
}

function emptyVault() {
  return { schemaVersion: 2, workspaceId: crypto.randomUUID(), revision: 0, updatedAt: new Date().toISOString(), nodes: [], glossary: [], sources: [], reviews: [], positions: {} };
}

function reorderKeys(value) {
  if (Array.isArray(value)) return value.map(reorderKeys);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reorderKeys(entry)]));
  return value;
}

test('redacted publication cannot leak reviewer names or ORCID through saved acceptance notes', () => {
  const vault = makeInitialVault();
  const reviewer = { name: 'Example Reviewer', orcid: '0000-0002-1825-0097' };
  const note = acceptanceChangeNote(reviewer, [{ label: 'Summary', note: 'Checked test source' }]);
  vault.nodes[0].changeNote = note;
  vault.nodes[0].summary.sourceIds = ['test-source'];
  vault.sources[0].notes = note;
  vault.sources[0].verifiedBy = reviewer.name;
  vault.sources[0].verifiedAt = '2026-12-16';
  for (const publicationVersion of [1, 2]) {
    const options = { publicationVersion, includePrivateNotes: true };
    assert.ok(serializePublicationExport(vault, options).includes(note));
    const json = serializePublicationExport(vault, { ...options, redactPersonalIdentifiers: true });
    assert.ok(!json.includes(reviewer.orcid));
    assert.ok(!json.includes(reviewer.name));
    if (publicationVersion === 2) assert.equal(JSON.parse(json).privacy.includePrivateNotes, false);
  }
  assert.ok(serializeBackup(vault).includes(note));
});

test('redaction covers the free text in review records and keeps the evidence', () => {
  const vault = makeInitialVault();
  const personal = {
    qualification: 'Head potter at Example Pottery, Exampleton',
    notes: 'Ask Sam at the studio',
    conditions: 'Kiln behind the Example family house',
    deviations: 'Sam used a borrowed wheel',
  };
  Object.assign(vault.reviews[0], personal, { measurements: '950 °C, 3 firings', uncertainty: '± 10 °C', evidenceUrl: 'https://example.org/sam' });
  for (const publicationVersion of [1, 2]) {
    const plain = JSON.parse(serializePublicationExport(vault, { publicationVersion })).reviews[0];
    for (const [field, value] of Object.entries(personal)) assert.equal(plain[field], value);

    const json = serializePublicationExport(vault, { publicationVersion, redactPersonalIdentifiers: true });
    for (const value of Object.values(personal)) assert.ok(!json.includes(value), value);
    const redacted = JSON.parse(json).reviews[0];
    for (const field of Object.keys(personal)) assert.equal(redacted[field], `[Redacted ${field}]`);
    assert.equal(redacted.measurements, '950 °C, 3 firings');
    assert.equal(redacted.uncertainty, '± 10 °C');
    assert.equal(redacted.outcome, 'changes-requested');
    assert.equal(redacted.evidenceUrl, '');
  }
  const disclosures = options => previewPublicationExport(vault, { redactPersonalIdentifiers: true, ...options }).disclosures.join(' ');
  assert.match(disclosures({ includeEvidenceUrls: true }), /may lead to a reviewer/);
  assert.doesNotMatch(disclosures({}), /may lead to a reviewer/);
  // An empty field stays empty, so a redacted record does not suggest an entry that never existed.
  vault.reviews[0].conditions = '';
  assert.equal(JSON.parse(serializePublicationExport(vault, { redactPersonalIdentifiers: true })).reviews[0].conditions, '');
});

test('backup roundtrip retains all content and includes freshly computed validation', () => {
  const source = makeInitialVault();
  const backup = serializeBackup(source);
  const envelope = JSON.parse(backup);
  assert.equal(envelope.format, 'human-vault-backup');
  assert.equal(envelope.backupVersion, 2);
  assert.deepEqual(envelope.validation.diagnostics, validateVault(source));
  assert.equal(envelope.validation.errorCount, 0);
  assert.equal(envelope.validation.warningCount, validateVault(source).filter(item => item.severity === 'warning').length);
  assert.match(envelope.validation.scope, /does not establish factual accuracy/);
  const destination = emptyVault();
  const preview = prepareImport(backup, destination);
  for (const key of ['nodes', 'glossary', 'sources', 'reviews', 'positions']) assert.deepEqual(preview.vault[key], source[key]);
  assert.equal(preview.vault.workspaceId, destination.workspaceId);
  assert.equal(preview.vault.revision, destination.revision);
  assert.equal(preview.vault.updatedAt, destination.updatedAt);
  assert.equal(preview.migrated, false);
  assert.equal(destination.nodes.length, 0);
});

test('raw version 2 import merges idempotently regardless of property order', () => {
  const current = makeInitialVault();
  const preview = prepareImport(JSON.stringify(reorderKeys(current)), current);
  assert.deepEqual(preview.vault, current);
  assert.match(preview.summary, /Adds 0 node revisions, 0 glossary revisions, 0 sources, 0 reviews/);
  preview.vault.nodes[0].title = 'Preview edited';
  assert.notEqual(current.nodes[0].title, 'Preview edited');
});

test('import merges history without replacing records, workspace metadata or local layout', () => {
  const current = makeInitialVault();
  const incoming = structuredClone(current);
  const oldNode = incoming.nodes[0];
  incoming.nodes.push({ ...structuredClone(oldNode), revisionId: crypto.randomUUID(), version: 2, title: `${oldNode.title} revised`, createdAt: new Date().toISOString(), changeNote: 'Imported revision' });
  current.positions[oldNode.id] = { x: 11, y: 22 };
  incoming.positions[oldNode.id] = { x: 777, y: 888 };
  incoming.workspaceId = crypto.randomUUID();
  incoming.revision = 900;
  const preview = prepareImport(serializeBackup(incoming), current);
  assert.equal(preview.vault.nodes.length, current.nodes.length + 1);
  assert.deepEqual(preview.vault.nodes[0], current.nodes[0]);
  assert.deepEqual(preview.vault.positions[oldNode.id], { x: 11, y: 22 });
  assert.equal(preview.vault.workspaceId, current.workspaceId);
  assert.equal(preview.vault.revision, current.revision);
  assert.equal(current.nodes.length, incoming.nodes.length - 1);
});

test('conflicting immutable revisions reject the entire import without mutations', () => {
  const current = makeInitialVault();
  const before = structuredClone(current);
  const incoming = structuredClone(current);
  incoming.nodes[0].title += ' overwritten';
  assert.throws(() => prepareImport(JSON.stringify(incoming), current), /Import conflict: node revision/);
  assert.deepEqual(current, before);
});

test('source, review and glossary collisions cannot rewrite evidence during import', () => {
  const current = makeInitialVault();
  for (const [collection, field] of [['glossary', 'name'], ['sources', 'title'], ['reviews', 'notes']]) {
    const incoming = structuredClone(current);
    incoming[collection][0][field] += ' rewritten';
    assert.throws(() => prepareImport(JSON.stringify(incoming), current), /Import conflict/);
  }
});

test('all branch conflict key formats honor keep-existing for nodes, terms and taxonomy', () => {
  const local = makeInitialVault();
  local.reviews = [];
  local.taxonomyProposals = [{
    id: 'tax-1', revisionId: 'tax-local', version: 1, kind: 'tag', value: 'Ceramics',
    rationale: 'Index ceramics', proposer: 'Curator', state: 'proposed',
    reviewedBy: '', reviewNote: '', createdAt: local.updatedAt,
  }];
  const incoming = structuredClone(local);
  Object.assign(incoming.nodes[0], { revisionId: 'node-incoming', title: 'Other branch' });
  Object.assign(incoming.glossary[0], { revisionId: 'term-incoming', name: 'Other term' });
  Object.assign(incoming.taxonomyProposals[0], { revisionId: 'tax-incoming', value: 'Pottery' });
  const records = [
    ['node', incoming.nodes[0]],
    ['glossary', incoming.glossary[0]],
    ['taxonomy-proposal', incoming.taxonomyProposals[0]],
  ];
  const json = JSON.stringify(incoming);
  for (const keyFor of [
    (kind, r) => `${kind}-branch:${r.id}@${r.version}:${r.revisionId}`,
    (kind, r) => `${kind}-branch:${r.id}@${r.version}`,
    (kind, r) => `${kind}-rev:${r.revisionId}`,
  ]) {
    const choices = Object.fromEntries(records.map(([kind, r]) => [keyFor(kind, r), 'keep-existing']));
    const preview = prepareImport(json, local, choices);
    assert.equal(preview.noChanges, true, JSON.stringify(choices));
    assert.deepEqual(preview.vault, local);
    assert.deepEqual(preview.appliedResolutions.map(r => r.action), Array(3).fill('keep-existing'));
  }
});

test('adopting an ID collision between different nodes creates one distinct, repeatable revision', () => {
  const [first, second] = makeInitialVault().nodes;
  const local = emptyVault();
  local.nodes.push(first);
  const incoming = emptyVault();
  incoming.nodes.push({ ...second, revisionId: first.revisionId, dependencies: [] });
  const json = JSON.stringify(incoming);
  const choices = { [`node-rev:${first.revisionId}`]: 'accept-as-new-version' };
  const result = prepareImport(json, local, choices);
  assert.deepEqual(result.diagnostics.filter(d => d.severity === 'error'), []);
  const [retained, adopted] = result.vault.nodes;
  assert.deepEqual(retained, first);
  assert.equal(adopted.id, second.id);
  assert.equal(adopted.version, 1);
  assert.equal(result.appliedResolutions[0].conflict.proposedNextVersion, adopted.version);
  assert.notEqual(adopted.revisionId, first.revisionId);
  assert.equal(prepareImport(json, local, choices).vault.nodes[1].revisionId, adopted.revisionId);
  assert.equal(prepareImport(json, result.vault).noChanges, true);
});

test('skip decisions cascade through reversed pins before later versions receive numbers', () => {
  const [a, b] = makeInitialVault().nodes;
  const local = emptyVault();
  local.nodes.push(a);
  const incoming = emptyVault();
  const pin = (node, version) => ({ nodeId: node.id, type: 'prerequisite', version });
  const otherA = { ...a, revisionId: 'other-a1', title: 'Incoming target' };
  const b1 = { ...b, revisionId: 'b1', dependencies: [pin(otherA, 1)] };
  const b2 = { ...b, revisionId: 'b2', version: 2, dependencies: [] };
  const c = { ...b, id: 'PA000003', revisionId: 'c1', dependencies: [pin(b1, 1)] };
  const d = { ...b, id: 'PA000004', revisionId: 'd1', dependencies: [pin(b2, 2)] };
  incoming.nodes.push(d, c, b2, b1, otherA);
  const session = createImportSession(JSON.stringify(incoming));
  const original = structuredClone(session);
  const choices = Object.freeze({
    [`node-branch:${a.id}@1`]: 'keep-existing',
    [`dep-ref:${b.id}@1:b1->${a.id}@1`]: 'skip-record',
    [`dep-ref:${c.id}@1:c1->${b.id}@1`]: 'skip-record',
  });
  const preview = previewImportSession(session, local, choices);
  assert.deepEqual(preview.diagnostics.filter(diagnostic => diagnostic.severity === 'error'), []);
  const merged = preview.vault.nodes;
  assert.deepEqual(merged.map(n => n.id).sort(), [a.id, b.id, d.id].sort());
  const importedB = merged.find(n => n.id === b.id);
  const importedD = merged.find(n => n.id === d.id);
  assert.equal(importedB.version, 1);
  assert.deepEqual(importedB.dependencies, []);
  assert.notEqual(importedB.revisionId, b2.revisionId);
  assert.deepEqual(importedD.dependencies, [pin(importedB, 1)]);
  assert.notEqual(importedD.revisionId, d.revisionId);
  assert.equal(preview.appliedResolutions.length, 3);
  assert.deepEqual(session, original);
  assert.deepEqual(local.nodes, [a]);
});

test('branch conflicts sharing an entity version are rejected even with different revision IDs', () => {
  const current = makeInitialVault();
  const incoming = structuredClone(current);
  const prior = current.nodes[0];
  current.nodes.push({ ...structuredClone(prior), version: 2, revisionId: crypto.randomUUID(), changeNote: 'Local revision', createdAt: new Date().toISOString() });
  incoming.nodes.push({ ...structuredClone(prior), version: 2, revisionId: crypto.randomUUID(), changeNote: 'Other revision', createdAt: new Date().toISOString() });
  assert.throws(() => prepareImport(JSON.stringify(incoming), current), /Cannot merge this backup/);
});

test('import validates contents even when the envelope claims success', () => {
  const current = makeInitialVault();
  const envelope = JSON.parse(serializeBackup(current));
  envelope.validation = { errorCount: 0, diagnostics: [], integrityCheck: 'PASS' };
  envelope.vault.nodes[0].dependencies.push({ nodeId: 'PA999999', type: 'prerequisite', version: null });
  assert.throws(() => prepareImport(JSON.stringify(envelope), current), /Cannot import this backup/);
});

test('invalid JSON, unexpected shapes and unsupported versions have actionable errors', () => {
  const current = emptyVault();
  assert.throws(() => prepareImport('', current), /non-empty/);
  assert.throws(() => prepareImport('{', current), /not valid JSON/);
  assert.throws(() => prepareImport('[]', current), /backup object/);
  assert.throws(() => prepareImport('{}', current), /nodes and glossary arrays/);
  assert.throws(() => prepareImport('{"schemaVersion":99}', current), /Unsupported workspace schema version/);
  assert.throws(() => prepareImport('{"format":"human-vault-backup","backupVersion":3}', current), /Unsupported backup format/);
  assert.throws(() => prepareImport('{"format":"human-vault-backup","backupVersion":2}', current), /does not contain/);
  assert.throws(() => prepareImport(' '.repeat(MAX_IMPORT_BYTES) + '{}', current), /20 MiB/);
});

test('invalid workspaces cannot produce a backup with a misleading integrity result', () => {
  const invalid = { ...emptyVault(), nodes: null };
  assert.throws(() => serializeBackup(invalid), /Cannot export an invalid workspace/);
});

test('legacy exports migrate into explicit, unreviewed versioned records', () => {
  const legacy = {
    meta: { integrityCheck: 'PASS' },
    glossary: [{ id: 'G-00001', name: 'Wood', category: 'Material', definition: 'Legacy example' }],
    nodes: [{ id: 'P000001', title: 'Legacy example', epoch: 'Paleolithic', tags: [], inputMaterials: ['G-00001'], outputMaterials: [], primaryYoutubeUrl: null, prerequisites: [], status: 'Complete', steps: [{ stepNumber: 1, title: 'Example', description: 'Legacy procedure', youtubeUrl: null, timestampSeconds: null, failureModes: [] }] }],
  };
  const preview = prepareImport(JSON.stringify(legacy), emptyVault());
  assert.equal(preview.migrated, true);
  assert.equal(preview.vault.nodes.length, 1);
  assert.equal(preview.vault.nodes[0].version, 1);
  assert.equal(preview.vault.reviews.length, 0);
  assert.equal(preview.vault.nodes[0].steps[0].instructions.origin, 'legacy');
  assert.equal(preview.diagnostics.filter(item => item.severity === 'error').length, 0);
});

test('publication export includes FAIR license metadata, manifests, and tier filtering, and BibTeX exports citations', () => {
  const vault = makeInitialVault();
  const pubJson = serializePublicationExport(vault, { minTier: 'Draft' });
  const pub = JSON.parse(pubJson);
  assert.equal(pub.format, 'human-vault-publication');
  assert.equal(pub.publicationVersion, 1);
  assert.equal(pub.license.spdx, 'CC-BY-4.0');
  assert.equal(pub.manifest.length, 2);
  assert.ok(pub.manifest[1].dependencyContext[0].resolvedRevisionId);
  const strictPub = JSON.parse(serializePublicationExport(vault, { minTier: 'Expert reviewed' }));
  assert.equal(strictPub.nodes.length, 0);

  const bib = exportBibTeX(vault);
  assert.match(bib, /@misc\{test-source,/);
  assert.match(bib, /title = \{Test reference\}/);
});

test('bundled knowledge base validates with zero errors and imports cleanly', async () => {
  const kbText = await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8');
  const preview = prepareImport(kbText, emptyVault());
  assert.equal(preview.migrated, false);
  assert.equal(preview.diagnostics.filter(d => d.severity === 'error').length, 0);
  assert.ok(preview.vault.nodes.length >= 65, 'Expected at least 65 curated nodes');
  assert.ok(preview.vault.glossary.length >= 130, 'Expected at least 130 glossary entries');
  assert.ok(preview.vault.sources.length >= 50, 'Expected at least 50 sources');
  assert.equal(new Set(preview.vault.nodes.map(n => n.id[0])).size, 7, 'Expected all 7 major branches P, A, F, M, C, E, S');
  assert.equal(preview.vault.reviews.length, 0, 'Must never fabricate human expert reviews or physical replications');
  // PE000001 was written by a person. Every other record is an AI draft that nobody has accepted.
  assert.ok(preview.vault.nodes.every(n => n.id === 'PE000001'
    ? n.summary.origin === 'human' && !n.summary.modelVersion
    : n.summary.origin === 'ai-inferred' && n.summary.modelVersion));
  assert.ok(preview.vault.nodes.every(n => !n.summary.acceptedBy));
  // Re-importing the bundled KB into a workspace that already contains it must remain conflict-free.
  const reimport = prepareImport(kbText, preview.vault);
  assert.equal(reimport.vault.nodes.length, preview.vault.nodes.length);
  assert.ok(preview.vault.glossary.some(g => g.id === 'G-00028' && g.version === 2));
});

test('ImportConflictError reports human-readable names, target node IDs, and field diffs across collections', () => {
  const current = makeInitialVault();
  const incoming = structuredClone(current);
  incoming.nodes[0].title = 'Proposed updated stone procedure';
  incoming.nodes[0].changeNote = 'Updated summary wording';
  incoming.glossary[0].name = 'Proposed updated term';
  incoming.sources[0].locator = 'Updated page 42';

  let caught;
  try {
    prepareImport(JSON.stringify(incoming), current);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof ImportConflictError);
  assert.equal(caught.conflicts.length, 3);
  const [nodeConflict, glossaryConflict, sourceConflict] = caught.conflicts;
  assert.match(caught.message, /PA000001/);
  assert.equal(nodeConflict.entityType, 'node');
  assert.equal(nodeConflict.targetNodeId, current.nodes[0].id);
  assert.match(nodeConflict.displayName, /^PA000001 · /);
  assert.ok(nodeConflict.diffs.some(d => d.field === 'Title' && d.incomingValue.includes('Proposed updated stone procedure')));
  assert.equal(glossaryConflict.entityType, 'glossary');
  assert.ok(glossaryConflict.diffs.some(d => d.field === 'Name'));
  assert.equal(sourceConflict.entityType, 'source');
  assert.ok(sourceConflict.diffs.some(d => d.field === 'Locator'));
});

test('conflict resolution supports keep-existing and append-only accept-as-new-version while passing MemoryRepository immutability', async () => {
  const repo = new MemoryRepository();
  const initial = await repo.save(makeInitialVault(), null);

  // Incoming backup has: conflicting revisionId on PA000001, a conflicting review attached to that revisionId,
  // a conflicting source, and a brand new PA000003 node.
  const incoming = structuredClone(initial);
  const collidingRevId = incoming.nodes[0].revisionId;
  incoming.nodes[0].title = 'Proposed PA000001 Revision';
  incoming.nodes[0].changeNote = 'Upstream improvement';
  incoming.sources[0].notes = 'Expanded edition details';
  incoming.reviews.push({
    id: 'incoming-review-for-collided',
    revisionId: collidingRevId,
    kind: 'expert',
    reviewer: 'Remote Expert',
    qualification: 'Remote reviewer',
    createdAt: new Date(Date.now() + 2000).toISOString(),
    outcome: 'approved',
    notes: 'Remote assessment',
    evidenceUrl: '',
    independent: true,
    conditions: '',
    measurements: '',
    deviations: '',
  });
  incoming.nodes.push({
    ...structuredClone(initial.nodes[0]),
    id: 'PA000003',
    revisionId: crypto.randomUUID(),
    version: 1,
    title: 'Brand New Imported Node',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: null }],
  });

  // 1) Keep existing on PA000001 + keep existing source, still importing new PA000003.
  const keepRes = prepareImport(JSON.stringify(incoming), initial, {
    [`node-rev:${collidingRevId}`]: 'keep-existing',
    [`source:${initial.sources[0].id}`]: 'keep-existing',
  });
  assert.equal(keepRes.vault.nodes.filter(n => n.id === 'PA000001').length, 1);
  assert.equal(keepRes.vault.nodes.find(n => n.id === 'PA000001')?.title, initial.nodes[0].title);
  assert.ok(keepRes.vault.nodes.some(n => n.id === 'PA000003'));
  assert.ok(!keepRes.vault.reviews.some(r => r.id === 'incoming-review-for-collided'), 'Must not attach incoming review to kept local revision');
  assert.ok(keepRes.diagnostics.some(d => d.severity === 'warning' && d.path === 'reviews'));

  // 2) Accept PA000001 proposed as v2 + import source as copy + save cleanly to MemoryRepository.
  const adoptRes = prepareImport(JSON.stringify(incoming), initial, {
    [`node-rev:${collidingRevId}`]: 'accept-as-new-version',
    [`source:${initial.sources[0].id}`]: 'import-as-copy',
  });
  assert.equal(adoptRes.diagnostics.filter(d => d.severity === 'error').length, 0);
  const pa1Versions = adoptRes.vault.nodes.filter(n => n.id === 'PA000001').sort((a, b) => a.version - b.version);
  assert.equal(pa1Versions.length, 2);
  assert.equal(pa1Versions[0].title, initial.nodes[0].title);
  assert.equal(pa1Versions[1].version, 2);
  assert.equal(pa1Versions[1].title, 'Proposed PA000001 Revision');
  assert.notEqual(pa1Versions[1].revisionId, collidingRevId);
  assert.ok(adoptRes.vault.sources.some(s => s.id === `${initial.sources[0].id}-import-1`));

  const persisted = await repo.save(adoptRes.vault, initial.revision);
  assert.equal(persisted.nodes.filter(n => n.id === 'PA000001').length, 2);
});
