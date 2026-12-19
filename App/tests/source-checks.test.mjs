import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getRecordedTiers, validateVault } from '../src/domain.ts';
import { MemoryRepository, vaultsSemanticallyEqual } from '../src/repository.ts';
import { validateAgainstJsonSchema } from '../src/schemaValidator.ts';
import { makeDemoNodes, makeInitialVault } from '../src/seed.ts';
import { hasDoiOrIsbn, indexSourceChecks, sourceStatus } from '../src/sourceStatus.ts';
import { prepareImport, previewPublicationExport, serializeBackup } from '../src/transfer.ts';
import { sourceUsage } from '../src/components/catalog/sourceUsage.ts';

const schema = JSON.parse(await readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url), 'utf8'));
const source = {
  id: 'book', title: 'Example book', url: '', kind: 'book', authors: 'Test author', locator: 'ISBN 9780000000000, p. 1',
  license: '', rights: 'reference-only', accessedAt: '', notes: '',
};
const check = {
  id: 'test-check', sourceId: source.id, checkedBy: 'Private test reader', checkedOn: '2024-02-29',
  outcome: 'matched', notes: 'Private note about page 1',
};
const mismatch = { ...check, id: 'second-check', checkedOn: '2025-01-02', outcome: 'mismatch' };
const workspace = () => ({ ...makeInitialVault(), sources: [{ ...source }] });

test('schema and runtime accept old backups and require complete source checks', () => {
  const vault = workspace();
  const errors = snapshot => validateVault(snapshot).filter(item => item.severity === 'error');
  for (const value of [vault, { ...vault, sourceChecks: [check, mismatch] }]) {
    assert.deepEqual(validateAgainstJsonSchema(value, schema), []);
    assert.deepEqual(errors(value), []);
  }
  for (const invalid of [
    null, {}, [null], [{ ...check, checkedBy: ' ' }], [{ ...check, outcome: 'approved' }],
    [{ ...check, checkedOn: 'yesterday' }], [{ ...check, notes: '' }], [{ ...check, id: '' }],
  ]) {
    const value = { ...vault, sourceChecks: invalid };
    assert.ok(validateAgainstJsonSchema(value, schema).length);
    assert.ok(errors(value).some(error => error.path.startsWith('sourceChecks')));
  }
  for (const invalid of [[{ ...check, checkedOn: '2025-02-29' }], [{ ...check, sourceId: 'missing' }], [check, check]]) {
    assert.ok(errors({ ...vault, sourceChecks: invalid }).some(error => error.path.startsWith('sourceChecks')));
  }
});

test('checks are append-only, recoverable and independent of claim acceptance and tiers', async () => {
  const repo = new MemoryRepository();
  const initial = await repo.save(makeDemoNodes(workspace()), null);
  const saved = await repo.save({ ...initial, sourceChecks: [check] }, initial.revision);
  assert.deepEqual(saved.sources, initial.sources);
  assert.deepEqual(saved.nodes, initial.nodes);
  assert.deepEqual(getRecordedTiers(saved), getRecordedTiers(initial));
  assert.deepEqual(await repo.loadRecovery(), initial);
  await assert.rejects(repo.save({ ...saved, sourceChecks: [] }, saved.revision), /historical source check .* removed/);
  await assert.rejects(repo.save({ ...saved, sourceChecks: [{ ...check, notes: 'Changed' }] }, saved.revision), /historical source check .* changed/);
  const next = await repo.save({ ...saved, sourceChecks: [check, mismatch] }, saved.revision);
  assert.deepEqual(next.sourceChecks, [check, mismatch]);
  assert.deepEqual(await repo.loadRecovery(), saved);
});

test('a mismatch stays visible even with an original confirmation or later matching check', () => {
  const original = { ...source, verifiedBy: 'Another reader', verifiedAt: '2023-01-01' };
  assert.equal(sourceStatus(source), 'unchecked');
  assert.equal(sourceStatus(original), 'matched');
  assert.equal(sourceStatus(source, [check]), 'matched');
  const later = { ...check, id: 'later', checkedOn: '2025-04-12' };
  const checks = [check, later, mismatch];
  const history = indexSourceChecks(checks).get(source.id);
  assert.deepEqual(history, [later, mismatch, check]);
  assert.equal(sourceStatus(original, history), 'mismatch');
  assert.equal(sourceStatus(source, history), 'mismatch');
  assert.deepEqual(checks, [check, later, mismatch]);
});

test('check-only imports survive repeated backup restores and preserve the original citation', () => {
  const local = workspace();
  const incoming = { ...local, sourceChecks: [check] };
  assert.equal(vaultsSemanticallyEqual(local, { ...local, sourceChecks: [] }), true);
  assert.equal(vaultsSemanticallyEqual(local, incoming), false);
  const backup = serializeBackup(incoming);
  const result = prepareImport(backup, local);
  assert.equal(result.noChanges, false);
  assert.equal(result.additionCounts.sourceChecks, 1);
  assert.match(result.summary, /1 source check/);
  assert.deepEqual(result.vault.sourceChecks, [check]);
  assert.deepEqual(result.vault.sources, local.sources);
  assert.equal(prepareImport(backup, result.vault).noChanges, true);
  const conflict = prepareImport(serializeBackup({ ...local, sourceChecks: [{ ...check, notes: 'Other notes' }] }), result.vault);
  assert.equal(conflict.noChanges, true);
  assert.match(conflict.summary, /Skipped 1 incoming source check/);
  assert.deepEqual(conflict.vault.sourceChecks, [check]);
});

test('a check follows an imported source copy and cannot transfer to a different retained work', () => {
  const local = workspace();
  const incoming = { ...workspace(), sources: [{ ...source, title: 'A different book' }], sourceChecks: [check] };
  const backup = serializeBackup(incoming);
  const kept = prepareImport(backup, local, { 'source:book': 'keep-existing' });
  assert.equal(kept.noChanges, true);
  assert.equal(kept.additionCounts.sourceChecks, 0);
  assert.ok(kept.diagnostics.some(item => item.path === 'sourceChecks' && item.message.includes('different work')));
  const copied = prepareImport(backup, local, { 'source:book': 'import-as-copy' });
  assert.equal(copied.vault.sources.length, 2);
  assert.equal(copied.vault.sourceChecks[0].sourceId, copied.vault.sources[1].id);
  assert.equal(copied.vault.sourceChecks[0].sourceId, 'book-import-1');
  assert.equal(prepareImport(backup, copied.vault).noChanges, true);
  const sameWork = { ...incoming, sources: [{ ...source, verifiedBy: 'Example', verifiedAt: '2025-01-01' }] };
  const retained = prepareImport(serializeBackup(sameWork), local, { 'source:book': 'keep-existing' });
  assert.deepEqual(retained.vault.sourceChecks, [check]);
});

test('publication exports omit local check history and suppress disputed confirmations', () => {
  const vault = makeDemoNodes(workspace());
  vault.nodes[0].summary.sourceIds = [source.id];
  vault.sources[0].verifiedBy = 'Original reviewer';
  vault.sources[0].verifiedAt = '2024-01-01';
  vault.sourceChecks = [check, mismatch];
  for (const publicationVersion of [1, 2]) {
    for (const includePrivateNotes of [true, false]) {
      const preview = previewPublicationExport(vault, { publicationVersion, includePrivateNotes });
      assert.equal(preview.includedSourceCount, 1);
      assert.ok(preview.disclosures.some(line => line.includes('discrepancies')));
      assert.doesNotMatch(preview.json, /sourceChecks|Private test reader|Private note|Original reviewer|verifiedAt/);
    }
  }
  assert.equal(vault.sources[0].verifiedBy, 'Original reviewer');
  assert.match(serializeBackup(vault), /Private note about page 1/);
});

test('source usage counts the latest node and glossary claims and recognises identifiers', async () => {
  const { vault } = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
  assert.equal(vault.sources.filter(hasDoiOrIsbn).length, 23);
  const usage = sourceUsage(vault);
  const uses = usage.get('src-who-hwts-2011');
  assert.ok(uses.some(use => use.kind === 'node'));
  assert.ok([...usage.values()].flat().some(use => use.kind === 'term'));
  assert.equal(new Set(uses.map(use => use.id)).size, uses.length);
  assert.ok(uses.some(use => use.count > 1));
});
