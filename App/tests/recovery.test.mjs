import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { reviseNode } from '../src/domain.ts';
import { MemoryRepository } from '../src/repository.ts';
import { makeDemoNodes, makeInitialVault } from '../src/seed.ts';
import {
  createImportSession, inspectBackupSize, MAX_IMPORT_BYTES, MAX_LARGE_ARCHIVE_BYTES, readBackupFiles, serializeBackup,
  serializeMultipartBackup, simulateRecovery, verifyBackupExport,
} from '../src/transfer.ts';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const filesFor = bundle => [bundle.manifestJson, ...bundle.parts.map(part => part.json)];

test('export preflight compares the serialized records and returns the exact UTF-8 checksum', () => {
  const vault = makeDemoNodes(makeInitialVault());
  vault.nodes[0].title = 'İstanbul · 𐀀';
  const { json, exportedAt } = inspectBackupSize(vault);
  const expected = { sha256: digest(json), byteLength: Buffer.byteLength(json) };
  assert.deepEqual(verifyBackupExport(vault, json), expected);
  const bundle = serializeMultipartBackup(vault, { exportedAt, maxPartBytes: 4096 });
  assert.deepEqual(verifyBackupExport(vault, bundle), expected);
  assert.throws(() => verifyBackupExport(vault, json.replace('İstanbul', 'Different')), /node revisions/);
  assert.throws(() => verifyBackupExport(vault, serializeBackup({ ...vault, revision: 18 })), /identity or revision/);
  bundle.parts[0].json += ' ';
  assert.throws(() => verifyBackupExport(vault, bundle), /byte count/);
});

test('a simulated restore checks interleaved histories, private reviews, source checks and archived nodes', async () => {
  const vault = makeDemoNodes(makeInitialVault());
  const revised = reviseNode(vault.nodes[0], 'Archive for a test');
  vault.nodes[1].dependencies[0].version = 1;
  revised.archived = true;
  vault.nodes.push(revised);
  vault.reviews.push({
    id: 'review-one', revisionId: vault.nodes[0].revisionId, kind: 'expert', reviewer: 'Test reader',
    qualification: 'Test only', createdAt: revised.createdAt, outcome: 'changes-requested', notes: 'Private review',
    evidenceUrl: '', independent: false, conditions: '', measurements: '', deviations: '',
  });
  vault.sources.push({
    id: 'book', title: 'Test book', url: '', kind: 'book', authors: 'Test author', locator: 'Page 1',
    license: '', rights: 'reference-only', accessedAt: '', notes: '',
  });
  vault.sourceChecks = [{
    id: 'check', sourceId: 'book', checkedBy: 'Test reader', checkedOn: '2024-02-29', outcome: 'matched', notes: 'Private check',
  }];
  const raw = serializeBackup(vault);
  const report = await simulateRecovery(raw);
  assert.equal(report.sha256, digest(raw));
  assert.deepEqual(report.counts, {
    nodes: 3, positions: 2, glossary: 0, reviews: 1, sources: 1, sourceChecks: 1, legacyAliases: 0, taxonomyProposals: 0,
  });
  assert.equal(report.nodes.length, 2);
  assert.deepEqual(report.nodes[0], { id: revised.id, version: 2, title: revised.title, archived: true });
  assert.ok(report.diagnostics.length > 0 && report.diagnostics.every(item => item.severity === 'warning'));
  assert.doesNotMatch(JSON.stringify(report), /Private review|Private check/);
});

test('a structurally valid record change during read-back fails the simulation and releases storage', async t => {
  const original = MemoryRepository.prototype.load;
  t.mock.method(MemoryRepository.prototype, 'load', async function () {
    const vault = await original.call(this);
    vault.nodes[0].title += ' changed during save';
    vault.positions[vault.nodes[0].id].x += 5;
    return vault;
  });
  const close = t.mock.method(MemoryRepository.prototype, 'close');
  await assert.rejects(simulateRecovery(serializeBackup(makeDemoNodes(makeInitialVault()))), /node revisions, graph positions/);
  assert.equal(close.mock.callCount(), 1);
});

test('empty workspaces and legacy exports restore without upgrading their evidence', async () => {
  const empty = await simulateRecovery(JSON.stringify(makeInitialVault()));
  assert.equal(empty.nodes.length, 0);
  assert.equal(empty.migrated, false);
  const legacy = await readFile(new URL('fixtures/legacy-demo.json', import.meta.url), 'utf8');
  const report = await simulateRecovery(legacy);
  assert.equal(report.migrated, true);
  assert.equal(report.terms, 16);
  assert.equal(report.counts.legacyAliases, 21);
  assert.equal(report.counts.reviews, 0);
  assert.equal(report.sha256, digest(legacy));
});

test('multipart restores verify the part table, payloads and assembled digest in any order', async () => {
  const bundle = serializeMultipartBackup(makeDemoNodes(makeInitialVault()), { maxPartBytes: 4096 });
  const files = filesFor(bundle);
  const report = await simulateRecovery(files.toReversed());
  assert.ok(report.parts > 1);
  assert.equal(report.sha256, bundle.manifest.archiveSha256);
  await assert.rejects(simulateRecovery(files.slice(1)), /Missing multipart manifest/);
  await assert.rejects(simulateRecovery(files.slice(0, -1)), /missing part/);
  await assert.rejects(simulateRecovery([files[0], files[1].replace('Example', 'Changed'), ...files.slice(2)]), /checksum/);
  const manifest = structuredClone(bundle.manifest);
  manifest.archiveSha256 = '0'.repeat(64);
  await assert.rejects(simulateRecovery([JSON.stringify(manifest), ...files.slice(1)]), /SHA-256/);
  manifest.parts[0] = null;
  await assert.rejects(simulateRecovery([JSON.stringify(manifest), ...files.slice(1)]), /part metadata/);
});

test('invalid files, unsupported packages and broken references cannot pass a restore test', async () => {
  const vault = makeDemoNodes(makeInitialVault());
  vault.nodes[1].dependencies[0].nodeId = 'PA999999';
  await assert.rejects(simulateRecovery(JSON.stringify(vault)), /Cannot import/);
  await assert.rejects(simulateRecovery('{'), /not valid JSON/);
  await assert.rejects(simulateRecovery('{"format":"human-vault-publication"}'), /publication package/);
  await assert.rejects(simulateRecovery('{"format":"human-vault-backup-manifest"}'), /all part JSON files/);
});

test('preflight bounds file reads and preserves single-file bytes including a UTF-8 BOM', async () => {
  const large = { size: MAX_LARGE_ARCHIVE_BYTES + 1, arrayBuffer: () => assert.fail('read past ceiling') };
  await assert.rejects(readBackupFiles([large]), /128 MiB/);
  await assert.rejects(readBackupFiles([large, large, large]), /too large/);
  await assert.rejects(readBackupFiles([new File([new Uint8Array([0xff])], 'broken.json')]), /invalid UTF-8/);
  const raw = '\uFEFF' + serializeBackup(makeInitialVault()) + '\r\n';
  const [text] = await readBackupFiles([new File([raw], 'example.json')]);
  const report = await simulateRecovery(text);
  assert.equal(report.sha256, digest(raw));
  assert.equal(report.byteLength, Buffer.byteLength(raw));
});

test('the simulator can test a single file above the ordinary import limit without changing that limit', async () => {
  const json = serializeBackup(makeDemoNodes(makeInitialVault())).padEnd(MAX_IMPORT_BYTES + 1);
  assert.throws(() => createImportSession(json), /20 MiB/);
  const report = await simulateRecovery(json);
  assert.equal(report.nodes.length, 2);
  assert.equal(report.byteLength, MAX_IMPORT_BYTES + 1);
  assert.equal(report.sha256, digest(json));
});
