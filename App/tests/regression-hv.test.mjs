import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import {
  acceptAiClaimsInGlossary,
  acceptAiClaimsInNode,
  appendModelVersion,
  createNode,
  emptyClaim,
  findStaleAcceptedClaims,
  getAuditSummary,
  getChainBillOfMaterials,
  getPendingReviewItems,
  getPrerequisiteChain,
  getRecordedTiers,
  getTier,
  latestGlossary,
  latestNodes,
  reconcileNodeAiAcceptance,
  resolveNodeRevision,
  reviseNode,
  validateNode,
  validateVault,
} from '../src/domain.ts';
import { IndexedDBRepository, MemoryRepository, sameRecord, vaultsSemanticallyEqual } from '../src/repository.ts';
import { validateAgainstJsonSchema } from '../src/schemaValidator.ts';
import { makeInitialVault } from '../src/seed.ts';
import {
  assembleMultipartBackup,
  convertOversizedBackupToMultipart,
  createImportSession,
  exportBibTeX,
  ImportConflictError,
  MAX_IMPORT_BYTES,
  parseBibTeXEntries,
  prepareImport,
  prepareLargeArchiveImport,
  previewImportSession,
  previewPublicationExport,
  serializeBackup,
  serializeMultipartBackup,
  serializePublicationExport,
  validatePublicationPackage,
} from '../src/transfer.ts';

const errors = vault => validateVault(vault).filter(d => d.severity === 'error');
const sourced = (text = 'Observed physical behavior') => ({
  ...emptyClaim(),
  text,
  unknownReason: '',
  sourceIds: ['src-1'],
  contributor: 'Researcher A',
  confidence: 'medium',
});

function buildRichVault() {
  const vault = makeInitialVault();
  const t0 = '2026-01-01T00:00:00.000Z';
  const t1 = '2026-01-02T00:00:00.000Z';
  vault.sources.push({
    id: 'src-1',
    title: 'Primary Field Study',
    url: 'https://example.org/study',
    kind: 'paper',
    authors: 'A. Researcher',
    locator: 'Section 2, p. 14',
    license: 'CC BY 4.0',
    rights: 'reuse-permitted',
    accessedAt: t0,
    notes: 'Private internal verification note',
  });
  vault.glossary.push(
    {
      id: 'G-00001',
      revisionId: 'g-1-v1',
      version: 1,
      name: 'Clay',
      category: 'Material',
      definition: sourced('Silicate mineral earth'),
      aliases: ['Potters clay'],
      regionalVariants: ['Kil (TR)'],
      substitutions: [],
      state: 'accepted',
      reviewedBy: 'Maintainer M',
      archived: false,
      createdAt: t0,
      changeNote: 'Accepted material',
    },
    {
      id: 'G-00002',
      revisionId: 'g-2-v1',
      version: 1,
      name: 'Wooden Mallet',
      category: 'Tool',
      definition: sourced('Hardwood striking tool'),
      aliases: [],
      regionalVariants: [],
      substitutions: [],
      state: 'proposed',
      reviewedBy: '',
      archived: false,
      createdAt: t0,
      changeNote: 'Proposed tool',
    },
    {
      id: 'G-00003',
      revisionId: 'g-3-v1',
      version: 1,
      name: 'Rejected Ash',
      category: 'Material',
      definition: sourced('Unusable ash'),
      aliases: [],
      regionalVariants: [],
      substitutions: [],
      state: 'rejected',
      reviewedBy: 'Maintainer M',
      archived: false,
      createdAt: t0,
      changeNote: 'Rejected',
    },
  );
  const a1 = createNode(vault);
  Object.assign(a1, {
    id: 'PA000001',
    revisionId: 'rev-pa1-v1',
    version: 1,
    title: 'Alpha',
    tags: ['Materials'],
    author: 'Author A',
    summary: sourced('Alpha procedure summary'),
    outputSpecification: sourced('Fired clay brick'),
    inputs: [{ glossaryId: 'G-00001', quantity: '2', unit: 'kg', specification: sourced('Dry clay') }],
    outputs: [{ glossaryId: 'G-00001', quantity: '1', unit: 'block', specification: sourced('Brick') }],
    tools: ['G-00002'],
    steps: [{
      id: 'step-a1',
      title: 'Mix',
      instructions: sourced('Mix clay and water'),
      cues: { tactile: sourced('Plastic dough feel') },
      failures: [{ id: 'fail-a1', severity: 'Medium', description: sourced('Cracking'), cause: sourced('Too dry'), resolution: sourced('Add water') }],
      media: [{ type: 'partner', ref: 'https://example.org/video', timestampSeconds: 12 }],
    }],
    safety: [sourced('Wear dust mask')],
    successCriteria: [sourced('No surface cracks')],
    createdAt: t0,
    changeNote: 'v1 Alpha',
  });
  const a2 = { ...reviseNode(a1, 'v2 Beta'), revisionId: 'rev-pa1-v2', version: 2, title: 'Beta', createdAt: t1 };
  const b1 = {
    ...structuredClone(a1),
    id: 'PA000002',
    revisionId: 'rev-pa2-v1',
    version: 1,
    title: 'Pinned Dependent',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: 1 }],
    createdAt: t1,
    changeNote: 'Pins A v1',
  };
  vault.nodes.push(a1, a2, b1);
  vault.reviews.push({
    id: 'rev-exp-1',
    revisionId: a1.revisionId,
    kind: 'expert',
    reviewer: 'Dr. Expert',
    qualification: 'Ceramicist',
    createdAt: t1,
    observedAt: '2026-01-02',
    outcome: 'approved',
    notes: 'Verified v1',
    evidenceUrl: 'https://example.org/review',
    independent: true,
    conditions: '',
    measurements: '',
    deviations: '',
    orcid: '0000-0002-1825-0097',
  });
  vault.taxonomyProposals = [{
    id: 'tax-1',
    revisionId: 'tax-1-v1',
    version: 1,
    kind: 'tag',
    value: 'Ceramics',
    rationale: 'Dedicated tag',
    proposer: 'Curator',
    state: 'proposed',
    reviewedBy: '',
    reviewNote: '',
    createdAt: t0,
  }];
  vault.legacyAliases = [{ legacyId: 'P-A00001', canonicalId: 'PA000001', kind: 'node', migratedAt: t0 }];
  vault.positions = { PA000001: { x: 45, y: 90 }, PA000002: { x: 310, y: 90 } };
  return vault;
}

test('02C · domain: edit from historical revision appends to latest and rejects missing review targets', () => {
  const vault = buildRichVault();
  const v1 = resolveNodeRevision(vault, 'PA000001', 1);
  const latest = resolveNodeRevision(vault, 'PA000001', null);
  assert.equal(v1?.title, 'Alpha');
  assert.equal(latest?.title, 'Beta');
  const next = reviseNode(latest, 'Update from Beta');
  vault.nodes.push(next);
  assert.equal(next.version, 3);
  assert.equal(getTier(next, vault), 'Draft');
  assert.equal(getTier(v1, vault), 'Draft'); // G-00002 is proposed, so v1 is Draft; review stays on v1 only
  assert.equal(vault.reviews.filter(r => r.revisionId === next.revisionId).length, 0);

  vault.reviews.push({ ...structuredClone(vault.reviews[0]), id: 'bad-rev', revisionId: 'nonexistent-rev' });
  assert.ok(errors(vault).some(d => d.path.includes('revisionId')));
});

test('03A · transfer: full restore retains all 6 collections, positions, and local layout precedence', () => {
  const source = buildRichVault();
  const backup = serializeBackup(source);
  const emptyDest = makeInitialVault();
  const preview = prepareImport(backup, emptyDest);
  assert.ok(vaultsSemanticallyEqual(preview.vault, source));
  assert.deepEqual(preview.vault.positions, source.positions);
  assert.equal(preview.vault.workspaceId, emptyDest.workspaceId);

  const populated = makeInitialVault();
  const baseNode = structuredClone(source.nodes[0]);
  populated.nodes.push(baseNode);
  populated.glossary.push(structuredClone(source.glossary[0]), structuredClone(source.glossary[1]));
  populated.sources.push(structuredClone(source.sources[0]));
  populated.positions = { PA000001: { x: 777, y: 888 } };
  const merged = prepareImport(backup, populated);
  assert.deepEqual(merged.vault.positions.PA000001, { x: 777, y: 888 });
  assert.deepEqual(merged.vault.positions.PA000002, { x: 310, y: 90 });
});

test('03B · transfer: exact UTF-8 20 MiB boundary (20,971,519 / 20,971,520 / 20,971,521 bytes including multibyte)', () => {
  const dest = makeInitialVault();
  const base = makeInitialVault();
  const n = createNode(base);
  n.title = 'Boundary check';
  base.nodes.push(n);
  const templateJson = serializeBackup(base);
  const baseBytes = Buffer.byteLength(templateJson, 'utf8');

  // Pad inside summary text with multibyte character 'ü' (2 UTF-8 bytes, 1 JS char) to hit exact UTF-8 byte sizes.
  const padToExactBytes = targetBytes => {
    const cloned = structuredClone(base);
    cloned.nodes[0].summary = { ...emptyClaim('reason'), text: 'x', unknownReason: '' };
    const baseline = serializeBackup(cloned);
    const diff = targetBytes - Buffer.byteLength(baseline, 'utf8');
    assert.ok(diff > 10, `Need positive diff, got ${diff} (baseBytes=${baseBytes})`);
    const multiCount = Math.floor(diff / 2) - 5;
    const rem = diff - multiCount * 2;
    cloned.nodes[0].summary.text = 'x' + 'ü'.repeat(multiCount) + 'a'.repeat(rem);
    const out = serializeBackup(cloned);
    assert.equal(Buffer.byteLength(out, 'utf8'), targetBytes);
    return out;
  };

  const atMinus1 = padToExactBytes(MAX_IMPORT_BYTES - 1);
  const atExact = padToExactBytes(MAX_IMPORT_BYTES);
  const atPlus1 = padToExactBytes(MAX_IMPORT_BYTES + 1);

  assert.equal(prepareImport(atMinus1, dest).vault.nodes.length, 1);
  assert.equal(prepareImport(atExact, dest).vault.nodes.length, 1);
  assert.throws(() => prepareImport(atPlus1, dest), /20 MiB/);

  // Oversized conversion & bounded large-archive restore succeed cleanly.
  const bundle = convertOversizedBackupToMultipart(atPlus1);
  assert.ok(bundle.parts.length >= 2);
  const restored = prepareLargeArchiveImport([bundle.manifestJson, ...bundle.parts.map(p => p.json)], dest);
  assert.equal(restored.vault.nodes.length, 1);
});

test('03C · transfer & storage: 66 nodes x 17 versions (1,126 revisions with two moved nodes, >21 MiB) multipart roundtrip and corruption/reorder/missing-part handling', async () => {
  const kbEnvelope = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
  const bigVault = structuredClone(kbEnvelope.vault);
  // latestNodes leaves out the two moved nodes, whose last revision is archived.
  for (const orig of latestNodes(kbEnvelope.vault)) {
    for (let v = orig.version + 1; v <= 17; v += 1) {
      bigVault.nodes.push({
        ...structuredClone(orig),
        revisionId: `${orig.revisionId}-${v}`,
        version: v,
        createdAt: new Date(Date.parse(orig.createdAt) + v * 1000).toISOString(),
        changeNote: `Synthetic revision ${v}`,
      });
    }
  }
  assert.equal(bigVault.nodes.length, 1126);
  const serialized = serializeBackup(bigVault);
  assert.ok(Buffer.byteLength(serialized, 'utf8') > MAX_IMPORT_BYTES);

  const bundle = serializeMultipartBackup(bigVault);
  assert.ok(bundle.parts.length >= 4);
  const allFiles = [bundle.manifestJson, ...bundle.parts.map(p => p.json)];

  // Reordered parts succeed and match source record-for-record.
  const reversed = [bundle.parts[bundle.parts.length - 1].json, ...bundle.parts.slice(0, -1).map(p => p.json).reverse(), bundle.manifestJson];
  const restored = prepareLargeArchiveImport(reversed, makeInitialVault());
  assert.equal(restored.vault.nodes.length, 1126);
  // Compare indexed by revisionId (mergeVersionedCollection orders by logical id then version).
  const byRev = list => new Map(list.map(item => [item.revisionId, item]));
  const restNodes = byRev(restored.vault.nodes);
  const bigNodes = byRev(bigVault.nodes);
  assert.equal(restNodes.size, bigNodes.size);
  for (const [revId, node] of bigNodes) assert.ok(sameRecord(restNodes.get(revId), node), `Mismatch on node ${revId}`);
  assert.ok(sameRecord(restored.vault.glossary, bigVault.glossary));
  assert.ok(sameRecord(restored.vault.sources, bigVault.sources));
  assert.ok(sameRecord(restored.vault.positions, bigVault.positions));

  // Missing part, duplicate part, and corrupt byte must all reject cleanly.
  assert.throws(() => assembleMultipartBackup(allFiles.slice(0, -1)), /missing part/i);
  assert.throws(() => assembleMultipartBackup([...allFiles, bundle.parts[0].json]), /Duplicate multipart part/i);
  const corruptedPart = JSON.parse(bundle.parts[0].json);
  corruptedPart.payload = `${corruptedPart.payload.slice(0, -1)}X`;
  assert.throws(() => assembleMultipartBackup([bundle.manifestJson, JSON.stringify(corruptedPart), ...bundle.parts.slice(1).map(p => p.json)]), /checksum|byte count/i);
});

test('03D · storage: aborted IndexedDB save preserves both current and previous snapshots intact', async () => {
  const repo = new IndexedDBRepository(`hv-03d-${crypto.randomUUID()}`, new IDBFactory());
  const v1 = await repo.save(buildRichVault(), null);
  const nextVault = structuredClone(v1);
  nextVault.nodes.push(reviseNode(nextVault.nodes[1], 'v3'));
  const v2 = await repo.save(nextVault, v1.revision);

  const originalPut = IDBObjectStore.prototype.put;
  try {
    IDBObjectStore.prototype.put = function (val, key) {
      if (key === 'current') throw new DOMException('Simulated failure', 'QuotaExceededError');
      return originalPut.call(this, val, key);
    };
    const v3Attempt = structuredClone(v2);
    v3Attempt.positions = {};
    await assert.rejects(repo.save(v3Attempt, v2.revision), err => err.name === 'QuotaExceededError');
  } finally {
    IDBObjectStore.prototype.put = originalPut;
  }

  assert.deepEqual(await repo.load(), v2);
  assert.deepEqual(await repo.loadRecovery(), v1);
  repo.close();
});

test('04A / 04B / 04C · transfer: optional-field equality, no-op import, and proposal/alias/position-only additions', () => {
  const vault = makeInitialVault();
  vault.taxonomyProposals = [{
    id: 'tax-tag-1',
    revisionId: 'tax-rev-1',
    version: 1,
    kind: 'tag',
    value: 'Rope',
    branch: undefined,
    rationale: 'Need tag',
    proposer: 'Author',
    state: 'proposed',
    reviewedBy: '',
    reviewNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  }];
  const json = serializeBackup(vault);
  const reimported = prepareImport(json, vault);
  assert.equal(reimported.noChanges, true);
  assert.match(reimported.summary, /^Already up to date\./);

  // Proposal-only addition
  const dest = makeInitialVault();
  const propOnly = prepareImport(json, dest);
  assert.equal(propOnly.noChanges, false);
  assert.equal(propOnly.additionCounts?.taxonomyProposals, 1);
  assert.match(propOnly.summary, /1 taxonomy proposals/);

  // Alias-only addition
  const vAlias = buildRichVault();
  const baseWithNode = makeInitialVault();
  baseWithNode.nodes.push(structuredClone(vAlias.nodes[0]));
  baseWithNode.glossary.push(structuredClone(vAlias.glossary[0]), structuredClone(vAlias.glossary[1]));
  baseWithNode.sources.push(structuredClone(vAlias.sources[0]));
  const aliasOnlySrc = structuredClone(baseWithNode);
  aliasOnlySrc.legacyAliases = [{ legacyId: 'P-A00001', canonicalId: 'PA000001', kind: 'node', migratedAt: '2026-01-01T00:00:00.000Z' }];
  const aliasRes = prepareImport(JSON.stringify(aliasOnlySrc), baseWithNode);
  assert.equal(aliasRes.noChanges, false);
  assert.equal(aliasRes.additionCounts?.legacyAliases, 1);

  // Position-only addition vs local overlap
  const posSrc = structuredClone(baseWithNode);
  posSrc.positions = { PA000001: { x: 100, y: 200 } };
  const posRes = prepareImport(JSON.stringify(posSrc), baseWithNode);
  assert.equal(posRes.noChanges, false);
  assert.equal(posRes.additionCounts?.positions, 1);
  baseWithNode.positions = { PA000001: { x: 50, y: 60 } };
  const overlapRes = prepareImport(JSON.stringify(posSrc), baseWithNode);
  assert.equal(overlapRes.noChanges, true);
  assert.deepEqual(overlapRes.vault.positions.PA000001, { x: 50, y: 60 });
});

test('05A / 05B · transfer: collision pin remapping and ambiguous dependent resolution', () => {
  const local = makeInitialVault();
  const localA = createNode(local);
  Object.assign(localA, { id: 'PA000001', revisionId: 'rev-local-a1', title: 'LOCAL', createdAt: '2026-01-01T00:00:00.000Z' });
  local.nodes.push(localA);

  const incoming = makeInitialVault();
  const incA = { ...structuredClone(localA), revisionId: 'rev-inc-a1', title: 'INCOMING' };
  const incB = {
    ...structuredClone(localA),
    id: 'PA000002',
    revisionId: 'rev-inc-b1',
    title: 'Depends on INCOMING A',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: 1 }],
  };
  const incC = {
    ...structuredClone(localA),
    id: 'PA000003',
    revisionId: 'rev-inc-c1',
    title: 'Follows latest A',
    dependencies: [{ nodeId: 'PA000001', type: 'improves', version: null }],
  };
  incoming.nodes.push(incA, incB, incC);

  // 05A: Adopting incoming A as v2 must remap B's pin from v1 -> v2 and give B a fresh revisionId.
  const adoptRes = prepareImport(JSON.stringify(incoming), local, {
    'node-rev:rev-inc-a1': 'accept-as-new-version',
  });
  const adoptedB = adoptRes.vault.nodes.find(n => n.id === 'PA000002');
  assert.equal(adoptedB?.dependencies[0].version, 2);
  assert.notEqual(adoptedB?.revisionId, incB.revisionId);
  assert.equal(resolveNodeRevision(adoptRes.vault, 'PA000001', adoptedB.dependencies[0].version)?.title, 'INCOMING');
  assert.equal(resolveNodeRevision(adoptRes.vault, 'PA000001', 1)?.title, 'LOCAL');

  // 05B: Keeping local A must block silent substitution on pinned B and offer explicit skip or rebind.
  assert.throws(
    () => prepareImport(JSON.stringify(incoming), local, { 'node-rev:rev-inc-a1': 'keep-existing' }),
    err => err instanceof ImportConflictError && err.conflicts.some(c => c.kind === 'dependent-reference' && c.entityId === 'PA000002'),
  );

  const rebindRes = prepareImport(JSON.stringify(incoming), local, {
    'node-rev:rev-inc-a1': 'keep-existing',
    'dep-ref:PA000002@1:rev-inc-b1->PA000001@1': 'rebind-to-existing',
  });
  assert.equal(rebindRes.vault.nodes.find(n => n.id === 'PA000002')?.dependencies[0].version, 1);
  assert.ok(rebindRes.contextWarnings?.some(w => w.includes('PA000003')));

  const skipRes = prepareImport(JSON.stringify(incoming), local, {
    'node-rev:rev-inc-a1': 'keep-existing',
    'dep-ref:PA000002@1:rev-inc-b1->PA000001@1': 'skip-record',
  });
  assert.equal(skipRes.vault.nodes.some(n => n.id === 'PA000002'), false);
});

test('05C / 05D / 05E / 05F · transfer: source copy remapping, skipped review reporting, alias checks, and combined cycles', () => {
  const local = buildRichVault();
  // Pre-occupy src-1-import-1 so copy allocation picks src-1-import-2.
  local.sources.push({ ...structuredClone(local.sources[0]), id: 'src-1-import-1', title: 'Occupied copy' });

  const incoming = makeInitialVault();
  incoming.sources.push({ ...structuredClone(local.sources[0]), title: 'Different Incoming Source' });
  incoming.glossary.push({
    id: 'G-00010',
    revisionId: 'g-10-v1',
    version: 1,
    name: 'Incoming Term',
    category: 'Material',
    definition: { ...sourced('Def'), sourceIds: ['src-1'] },
    aliases: [],
    regionalVariants: [],
    substitutions: [{ ...sourced('Sub'), sourceIds: ['src-1'] }],
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: '2026-01-03T00:00:00.000Z',
    changeNote: 'Inc term',
  });
  const incNode = createNode(incoming);
  Object.assign(incNode, {
    id: 'PC000001',
    revisionId: 'rev-pc1-v1',
    title: 'Incoming Sourced Node',
    summary: { ...sourced('Summary'), sourceIds: ['src-1'] },
    createdAt: '2026-01-03T00:00:00.000Z',
  });
  incoming.nodes.push(incNode);
  incoming.reviews.push({
    ...structuredClone(local.reviews[0]),
    id: 'inc-review-for-rewritten',
    revisionId: 'rev-pc1-v1',
    createdAt: '2026-01-04T00:00:00.000Z',
  });

  const merged = prepareImport(JSON.stringify(incoming), local, { 'source:src-1': 'import-as-copy' });
  assert.ok(merged.vault.sources.some(s => s.id === 'src-1-import-2'));
  assert.equal(merged.vault.glossary.find(g => g.id === 'G-00010')?.definition.sourceIds[0], 'src-1-import-2');
  assert.equal(merged.vault.glossary.find(g => g.id === 'G-00010')?.substitutions[0].sourceIds[0], 'src-1-import-2');
  assert.equal(merged.vault.nodes.find(n => n.id === 'PC000001')?.summary.sourceIds[0], 'src-1-import-2');
  assert.equal(merged.skippedReviews?.length, 1);
  assert.equal(merged.skippedReviews?.[0].reviewId, 'inc-review-for-rewritten');

  // 05F: Combined prerequisite cycle across two valid branches (bA has B->A, bB has A->B) is rejected.
  const bA = makeInitialVault();
  const n1 = Object.assign(createNode(bA), { id: 'PA000001', revisionId: 'cyc-a', title: 'A' });
  const n2 = Object.assign(createNode(bA), { id: 'PA000002', revisionId: 'cyc-b', title: 'B', dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: null }] });
  bA.nodes.push(n1, n2);

  const bB = makeInitialVault();
  const n1B = Object.assign(createNode(bB), { id: 'PA000001', revisionId: 'cyc-a-2', title: 'A with dep on B', dependencies: [{ nodeId: 'PA000002', type: 'prerequisite', version: null }] });
  const n2B = Object.assign(createNode(bB), { id: 'PA000002', revisionId: 'cyc-b-2', title: 'B standalone', dependencies: [] });
  bB.nodes.push(n1B, n2B);

  const cyclePreview = prepareImport(JSON.stringify(bB), bA, {
    'node-branch:PA000001@1:cyc-a-2': 'accept-as-new-version',
    'node-branch:PA000002@1:cyc-b-2': 'keep-existing',
  });
  assert.ok(cyclePreview.diagnostics.some(d => d.severity === 'error' && /cycle/i.test(d.message)));
});

test('06A / 06B · transfer: full untruncated diffs and dynamic version predictions under mixed choices', () => {
  const local = buildRichVault();
  const incoming = structuredClone(local);
  const longPrefix = 'A'.repeat(400);
  incoming.nodes[0].steps[0].failures[0].cause.text = `${longPrefix} INCOMING_SUFFIX`;
  incoming.nodes[0].steps[0].media[0].timestampSeconds = 99;
  incoming.nodes[0].summary.confidenceRationale = 'Updated rationale';

  let err;
  try { prepareImport(JSON.stringify(incoming), local); } catch (e) { err = e; }
  assert.ok(err instanceof ImportConflictError);
  const diffs = err.conflicts[0].diffs;
  assert.ok(diffs.some(d => d.field.includes('Cause') && d.incomingValue.includes(`${longPrefix} INCOMING_SUFFIX`)));
  assert.ok(diffs.some(d => d.field.includes('Media') && d.incomingValue.includes('@99s')));
  assert.ok(diffs.some(d => d.field === 'Summary' && d.incomingValue.includes('Updated rationale')));

  // 06B: Keeping first conflict (v1) and adopting second (v2) dynamically proposes and saves v3 (not v4).
  const incTwo = structuredClone(local);
  incTwo.nodes[0].title = 'Compete v1';
  incTwo.nodes[1].title = 'Compete v2';
  const session = createImportSession(JSON.stringify(incTwo));
  const mixedResolutions = {
    [`node-rev:${incTwo.nodes[0].revisionId}`]: 'keep-existing',
  };
  let err2;
  try { previewImportSession(session, local, mixedResolutions); } catch (e) { err2 = e; }
  assert.ok(err2 instanceof ImportConflictError);
  const secondConflict = err2.conflicts.find(c => c.incomingRevisionId === incTwo.nodes[1].revisionId);
  assert.equal(secondConflict?.proposedNextVersion, 3);
  const applied = previewImportSession(session, local, {
    ...mixedResolutions,
    [`node-rev:${incTwo.nodes[1].revisionId}`]: 'accept-as-new-version',
  });
  const versions = applied.vault.nodes.filter(n => n.id === 'PA000001').map(n => n.version).sort((a, b) => a - b);
  assert.deepEqual(versions, [1, 2, 3]);
});

test('07A / 07B / 07C / 07D · domain: material edits clear AI acceptance, model swap attribution, and glossary AI independence', () => {
  const vault = buildRichVault();
  const base = vault.nodes[0];
  const aiClaim = { ...sourced('AI summary'), origin: 'ai-inferred', modelVersion: 'model-v1', acceptedBy: '' };
  base.summary = aiClaim;
  base.steps[0].instructions = { ...sourced('AI step'), origin: 'ai-inferred', modelVersion: 'model-v1', acceptedBy: '' };

  // 07A: Selective acceptance accepts only summary.
  const acceptedSummary = acceptAiClaimsInNode(base, 'Human A', ['summary']);
  assert.equal(acceptedSummary.summary.acceptedBy, 'Human A');
  assert.equal(acceptedSummary.steps[0].instructions.acceptedBy, '');

  // 07B: Title-only edit and step reorder preserve acceptance; text/source/model/confidence edits clear it.
  const titleEdit = reconcileNodeAiAcceptance(acceptedSummary, { ...reviseNode(acceptedSummary), title: 'Renamed only' });
  assert.equal(titleEdit.summary.acceptedBy, 'Human A');

  const textEdit = reconcileNodeAiAcceptance(acceptedSummary, {
    ...reviseNode(acceptedSummary),
    summary: { ...acceptedSummary.summary, text: 'Edited AI summary text' },
  });
  assert.equal(textEdit.summary.acceptedBy, '');

  // Model swap without keeping prior model fails lineage; appendModelVersion succeeds.
  const badModelSwap = reviseNode(acceptedSummary);
  badModelSwap.summary.modelVersion = 'model-v2';
  const badVault = { ...structuredClone(vault), nodes: [acceptedSummary, badModelSwap] };
  assert.ok(errors(badVault).some(d => /prior model attribution/i.test(d.message)));

  const goodModelSwap = reviseNode(acceptedSummary);
  goodModelSwap.summary.modelVersion = appendModelVersion(acceptedSummary.summary.modelVersion, 'model-v2');
  const reconciledSwap = reconcileNodeAiAcceptance(acceptedSummary, goodModelSwap);
  assert.equal(reconciledSwap.summary.acceptedBy, '');

  // Historical stale carried-over acceptance triggers warning & keeps claim in queue & Draft tier.
  const staleV2 = reviseNode(acceptedSummary);
  staleV2.summary.text = 'Changed without clearing acceptedBy';
  const staleVault = { ...structuredClone(vault), nodes: [acceptedSummary, staleV2] };
  const staleSet = findStaleAcceptedClaims(staleVault);
  assert.ok(staleSet.has(`${staleV2.revisionId}:summary`));
  assert.ok(getPendingReviewItems(staleVault).aiClaims.some(c => c.revisionId === staleV2.revisionId && c.claimPath === 'summary'));

  // 07D: Glossary term accepted while definition/substitution still pending AI.
  const gTerm = vault.glossary[1];
  gTerm.state = 'accepted';
  gTerm.reviewedBy = 'Maintainer M';
  gTerm.definition = { ...sourced('AI glossary def'), origin: 'ai-inferred', modelVersion: 'model-v1', acceptedBy: '' };
  gTerm.substitutions = [{ ...sourced('AI glossary sub'), origin: 'ai-inferred', modelVersion: 'model-v1', acceptedBy: '' }];
  const gQueue = getPendingReviewItems(vault);
  assert.equal(gQueue.aiClaims.filter(c => c.entityType === 'glossary').length, 2);

  const gAccDef = acceptAiClaimsInGlossary(gTerm, 'Human G', ['definition']);
  assert.equal(gAccDef.state, 'accepted');
  assert.equal(gAccDef.definition.acceptedBy, 'Human G');
  assert.equal(gAccDef.substitutions[0].acceptedBy, '');
});

test('08A / 08B / 08C / 08D · transfer: strict publication AI filter, self-contained closure, redaction, and BibTeX', () => {
  const vault = buildRichVault();
  // Make G-00002 accepted term state, but keep its definition unaccepted AI-inferred.
  vault.glossary[1].state = 'accepted';
  vault.glossary[1].reviewedBy = 'Maintainer M';
  vault.glossary[1].definition = { ...sourced('AI term def'), origin: 'ai-inferred', modelVersion: 'm1', acceptedBy: '' };

  // 08A: Strict filter excludes root PA000001/PA000002 because referenced G-00002 has pending AI definition.
  const strictPreview = previewPublicationExport(vault, {
    publicationVersion: 2,
    packageMode: 'self-contained',
    excludeUnacceptedAi: true,
  });
  assert.equal(strictPreview.includedNodeCount, 0);
  assert.equal(strictPreview.excludedRoots.length, 2);
  assert.equal(validatePublicationPackage(JSON.parse(strictPreview.json)).length, 0);

  // Accept G-00002 definition and add an improves cycle between PA000001 and PA000002.
  vault.glossary[1].definition.acceptedBy = 'Human Reviewer';
  vault.nodes[0].dependencies.push({ nodeId: 'PA000002', type: 'improves', version: null });

  // 08B & 08C: Self-contained export includes pinned PA000001 v1 + latest PA000001 v2 + PA000002 v1, strips private notes & ORCID.
  const pub = previewPublicationExport(vault, {
    publicationVersion: 2,
    packageMode: 'self-contained',
    excludeUnacceptedAi: true,
    redactPersonalIdentifiers: true,
    includePrivateNotes: false,
    includeEvidenceUrls: false,
  });
  assert.equal(pub.includedNodeCount, 3); // PA000001 v1 (pinned), PA000001 v2 (latest), PA000002 v1
  assert.equal(validatePublicationPackage(JSON.parse(pub.json)).length, 0);
  assert.ok(!pub.json.includes('Private internal verification note'));
  assert.ok(!pub.json.includes('Dr. Expert'));
  assert.ok(!pub.json.includes('0000-0002-1825-0097'));
  assert.throws(() => prepareImport(pub.json, makeInitialVault()), /FAIR publication package/);

  // 08D: BibTeX handles colliding normalized keys, standard numbers, non-English UTF-8, and notes with unrelated years.
  const bibVault = makeInitialVault();
  bibVault.sources.push(
    { id: 'src/alpha', title: 'Standard Guide', url: 'https://example.org/a?x=1&y=2', kind: 'standard', authors: 'Org, A. & Co.', locator: 'ISO 1999, Section 3', license: 'CC0', rights: 'reuse-permitted', accessedAt: '2026-01-01T00:00:00.000Z', notes: 'Mentions 1842 in notes' },
    { id: 'src:alpha', title: 'Kömür Üretimi', url: 'https://example.org/b', kind: 'book', authors: 'Yazar B.', locator: '2021, pp. 1500-1520', license: '', rights: 'reference-only', accessedAt: '', notes: 'Contains 1911 note' },
  );
  const bib = exportBibTeX(bibVault);
  const parsed = parseBibTeXEntries(bib);
  assert.equal(parsed.length, 2);
  assert.notEqual(parsed[0].key, parsed[1].key);
  assert.equal(parsed[0].fields.year, undefined); // ISO 1999 and 1842 in notes must not become publication year
  assert.equal(parsed[1].fields.year, '2021');
  assert.match(parsed[1].fields.title, /Kömür Üretimi/);
});

test('09A / 09B / 09C · compatibility & schema: historical 20->66 and divergent 65->66 packs plus Draft 2020-12 parity', async () => {
  const currentKbText = await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8');
  const schema = JSON.parse(await readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url), 'utf8'));

  // 09A: Upgrade from historical packs, stored as fixtures so the test needs no Git history.
  const pack = async (name) => gunzipSync(await readFile(new URL(`./fixtures/packs/${name}`, import.meta.url))).toString('utf8');
  // Mirrors BackupDialog "Accept all proposed".
  const acceptAll = (conflicts) => Object.fromEntries(conflicts.map(c => [
    c.key,
    c.recommendedResolution ?? ['accept-as-new-version', 'import-as-copy', 'rebind-to-existing', 'accept-incoming'].find(a => c.allowedResolutions.includes(a)) ?? c.allowedResolutions[0],
  ]));
  // Copying a corrected source moves the standards that parallel it, which raises a second round of conflicts.
  const acceptInRounds = (text, dest, conflicts) => {
    for (let round = 1; ; round++) {
      try { return prepareImport(text, dest, acceptAll(conflicts)); } catch (e) {
        if (!(e instanceof ImportConflictError) || round === 2) throw e;
        conflicts = e.conflicts;
      }
    }
  };
  const conflictsOf = (text, dest) => {
    try { prepareImport(text, dest); } catch (e) { if (e instanceof ImportConflictError) return e; throw e; }
    assert.fail('Expected the corrected reference pack to conflict with an earlier release.');
  };
  const countBy = (conflicts) => conflicts.reduce((acc, c) => ({ ...acc, [c.entityType]: (acc[c.entityType] ?? 0) + 1 }), {});

  // The first 20-node pack: 46 nodes are new; the 20 shared nodes and 46 terms were corrected since.
  const dest20 = prepareImport(await pack('pack-0b5b0f2-20-nodes.json.gz'), makeInitialVault()).vault;
  const err20 = conflictsOf(currentKbText, dest20);
  assert.deepEqual(countBy(err20.conflicts), { node: 20, glossary: 46, source: 13, 'taxonomy-proposal': 2 });
  assert.ok(err20.knownPackDivergence);
  const upgrade20 = acceptInRounds(currentKbText, dest20, err20.conflicts);
  assert.equal(upgrade20.additionCounts?.nodes, 72); // 66 active nodes, v1 and v2 of PE000001, and v1 and v2 of the two moved nodes
  assert.equal(upgrade20.additionCounts?.glossary, 159);
  assert.equal(upgrade20.additionCounts?.sources, 126); // 90 new + 13 corrected copies + 23 international standards
  assert.equal(upgrade20.additionCounts?.reviews, 0);
  assert.equal(upgrade20.diagnostics.filter(d => d.severity === 'error').length, 0);
  assert.equal(prepareImport(currentKbText, upgrade20.vault).noChanges, true);

  // The later packs: every node and term changed, except in the last two. Sources whose only difference is the
  // generated access date are kept silently; corrected sources arrive as copies.
  for (const [name, expected, copies, standards] of [
    ['pack-c44c06c-65-nodes.json.gz', { node: 65, glossary: 136, source: 33, 'taxonomy-proposal': 6 }, 33, 23],
    ['pack-4965f3a-65-nodes.json.gz', { node: 65, glossary: 137, source: 29, 'taxonomy-proposal': 6 }, 29, 23],
    // These packs already held the 23 standards. Those that parallel a corrected source arrive as copies too.
    ['pack-9b9054b-65-nodes.json.gz', { node: 69, glossary: 137, source: 28, 'taxonomy-proposal': 6 }, 35, 24],
    // Terms differ only where they were corrected since.
    ['pack-46d097b-65-nodes.json.gz', { node: 69, glossary: 27, source: 28 }, 35, 33],
    ['pack-6280722-66-nodes.json.gz', { node: 69, glossary: 12, source: 20 }, 27, 31],
  ]) {
    const dest = prepareImport(await pack(name), makeInitialVault()).vault;
    const divErr = conflictsOf(currentKbText, dest);
    assert.deepEqual(countBy(divErr.conflicts), expected, name);
    assert.match(divErr.knownPackDivergence?.title ?? '', /Newer release of the reference collection/);
    const reconciled = acceptInRounds(currentKbText, dest, divErr.conflicts);
    assert.equal(reconciled.diagnostics.filter(d => d.severity === 'error').length, 0, name);
    assert.equal(reconciled.vault.sources.filter(s => s.id.endsWith('-import-1')).length, copies, name);
    // A corrected national source is copied. Its international standards must follow the new citation.
    const publication = JSON.parse(previewPublicationExport(reconciled.vault, { publicationVersion: 2 }).json);
    assert.equal(publication.sources.filter(s => s.counterpartOf).length, standards, name);
    // Moved nodes: the old ID ends archived and points to the new one, so old links still resolve.
    assert.equal(latestNodes(reconciled.vault).length, 66, name);
    for (const [from, to] of [['EA000001', 'CB000003'], ['EA000002', 'FD000003']]) {
      const latestOld = latestNodes(reconciled.vault, true).find(node => node.id === from);
      assert.ok(latestOld?.archived && latestOld.changeNote.startsWith(`Moved to ${to}.`), `${name}: ${from}`);
      assert.ok(reconciled.vault.legacyAliases?.some(alias => alias.legacyId === from && alias.canonicalId === to), `${name}: alias ${from}`);
    }
    // Retrying is idempotent: no conflicts, no changes.
    assert.equal(prepareImport(currentKbText, reconciled.vault).noChanges, true, name);
  }

  // 09B: Schema & runtime parity mutations.
  const base = buildRichVault();
  assert.deepEqual(validateAgainstJsonSchema(base, schema), []);

  const badG0 = structuredClone(base);
  badG0.glossary[0].id = 'G-00000';
  assert.ok(validateAgainstJsonSchema(badG0, schema).length > 0);
  assert.ok(errors(badG0).length > 0);

  const badUnknown = structuredClone(base);
  badUnknown.nodes[0].summary.text = null;
  badUnknown.nodes[0].summary.unknownReason = '   ';
  assert.ok(validateAgainstJsonSchema(badUnknown, schema).length > 0);
  assert.ok(errors(badUnknown).length > 0);

  const badSubBlock = structuredClone(base);
  badSubBlock.taxonomyProposals[0] = { ...badSubBlock.taxonomyProposals[0], kind: 'sub-block', branch: undefined };
  assert.ok(validateAgainstJsonSchema(badSubBlock, schema).length > 0);
  assert.ok(errors(badSubBlock).length > 0);

  // Minimal wrapper without exportedAt/validation still imports cleanly.
  const minimalEnvelope = JSON.stringify({ format: 'human-vault-backup', backupVersion: 2, vault: base });
  assert.equal(prepareImport(minimalEnvelope, makeInitialVault()).vault.nodes.length, base.nodes.length);
});

test('10A / 10B / 10C · domain: order-independent depth, per-revision BOM, and 1,000-node iterative chain', () => {
  // 10A: X->A, Y->X, root->[X, Y] vs root->[Y, X]
  const vault = makeInitialVault();
  const a = Object.assign(createNode(vault), { id: 'PA000001', revisionId: 'r-a', title: 'A' });
  const x = Object.assign(createNode(vault), { id: 'PA000002', revisionId: 'r-x', title: 'X', dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: null }] });
  const y = Object.assign(createNode(vault), { id: 'PA000003', revisionId: 'r-y', title: 'Y', dependencies: [{ nodeId: 'PA000002', type: 'prerequisite', version: null }] });
  const root1 = Object.assign(createNode(vault), {
    id: 'PA000004',
    revisionId: 'r-root1',
    title: 'Root',
    dependencies: [{ nodeId: 'PA000002', type: 'prerequisite', version: null }, { nodeId: 'PA000003', type: 'prerequisite', version: null }],
  });
  vault.nodes.push(a, x, y, root1);

  const c1 = getPrerequisiteChain(root1, vault);
  const root2 = { ...structuredClone(root1), dependencies: [...root1.dependencies].reverse() };
  const c2 = getPrerequisiteChain(root2, vault);

  for (const chain of [c1, c2]) {
    assert.deepEqual(chain.map(i => [i.node.id, i.depth]), [['PA000001', 3], ['PA000002', 2], ['PA000003', 1]]);
    assert.deepEqual(chain.find(i => i.node.id === 'PA000002')?.directFor.sort(), ['PA000003', 'PA000004']);
  }

  // 10B: Distinct A v1 and A v2 in BOM without duplicating shared A v1 path.
  const bomVault = buildRichVault();
  bomVault.nodes[0].inputs = [{ glossaryId: 'G-00001', quantity: '2', unit: 'kg', specification: emptyClaim() }];
  bomVault.nodes[1].inputs = [{ glossaryId: 'G-00001', quantity: '2', unit: 'kg', specification: emptyClaim() }];
  bomVault.nodes[2].inputs = []; // PA000002 (pins A v1) has no Clay input of its own
  const path2 = Object.assign(createNode(bomVault), {
    id: 'PA000003',
    revisionId: 'r-path2',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: 1 }],
  });
  const top = Object.assign(createNode(bomVault), {
    id: 'PA000004',
    revisionId: 'r-top',
    dependencies: [
      { nodeId: 'PA000001', type: 'prerequisite', version: 2 },
      { nodeId: 'PA000002', type: 'prerequisite', version: 1 },
      { nodeId: 'PA000003', type: 'prerequisite', version: 1 },
    ],
  });
  bomVault.nodes.push(path2, top);
  const bom = getChainBillOfMaterials(top, bomVault);
  const clayItem = bom.find(i => i.glossaryId === 'G-00001');
  assert.equal(clayItem?.usages.length, 2);
  assert.deepEqual(clayItem?.usages.map(u => u.version).sort(), [1, 2]);

  // 10C: 1,000-node deep chain completes without stack overflow.
  const deepVault = makeInitialVault();
  for (let i = 1; i <= 1000; i += 1) {
    const id = `PA${String(i).padStart(6, '0')}`;
    const n = createNode(deepVault);
    n.id = id;
    n.revisionId = `deep-${i}`;
    n.title = `Step ${i}`;
    if (i > 1) n.dependencies = [{ nodeId: `PA${String(i - 1).padStart(6, '0')}`, type: 'prerequisite', version: null }];
    deepVault.nodes.push(n);
  }
  const deepChain = getPrerequisiteChain(deepVault.nodes[999], deepVault);
  assert.equal(deepChain.length, 999);
  assert.equal(deepChain[0].depth, 999);
});

test('11B / 11C · domain: validateNode suppresses unrelated workspace glossary warnings while preserving global errors & speed', async () => {
  const kbEnvelope = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
  const vault = kbEnvelope.vault;
  const firstNode = vault.nodes[0];
  const nodeFindings = validateNode(firstNode, vault);
  assert.ok(!nodeFindings.some(d => d.path.startsWith('glossary[')), 'Unrelated workspace glossary[i] warnings must stay out of node panel');

  // Global blocking error in another collection still surfaces on validateNode and drops tier to Draft.
  const broken = structuredClone(vault);
  broken.sources[0].url = 'javascript:alert(1)';
  const brokenNodeFindings = validateNode(firstNode, broken);
  assert.ok(brokenNodeFindings.some(d => d.severity === 'error'));
  assert.equal(getRecordedTiers(broken).get(firstNode.revisionId), 'Draft');
  assert.ok(sameRecord({ a: 1, b: undefined }, { a: 1 }));
});
