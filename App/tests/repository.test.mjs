import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { ConflictError, IndexedDBRepository, MemoryRepository } from '../src/repository.ts';
import { makeInitialVault as makeEmptyVault, makeDemoNodes } from '../src/seed.ts';
import { emptyClaim } from '../src/domain.ts';
import { createImportSession } from '../src/transfer.ts';

function makeInitialVault() {
  const vault = makeDemoNodes(makeEmptyVault());
  const createdAt = new Date().toISOString();
  vault.glossary.push({ id: 'G-00001', revisionId: crypto.randomUUID(), version: 1, name: 'Example term', category: 'Concept', definition: emptyClaim(), aliases: [], regionalVariants: [], substitutions: [], state: 'proposed', reviewedBy: '', archived: false, createdAt, changeNote: 'Test fixture' });
  vault.sources.push({ id: 'test-source', title: 'Test reference', url: 'https://example.org/reference', kind: 'other', authors: 'Test author', locator: 'Test section', license: '', rights: 'reference-only', accessedAt: createdAt, notes: 'Test fixture only' });
  vault.reviews.push({ id: 'test-review', revisionId: vault.nodes[0].revisionId, kind: 'expert', reviewer: 'Test reviewer', qualification: 'Test fixture only', createdAt, outcome: 'changes-requested', notes: 'Needs evidence', evidenceUrl: '', independent: false, conditions: '', measurements: '', deviations: '' });
  return vault;
}

function nextRevision(vault) {
  const next = structuredClone(vault);
  const prior = next.nodes[0];
  next.nodes.push({ ...structuredClone(prior), revisionId: crypto.randomUUID(), version: prior.version + 1, title: `${prior.title} updated`, createdAt: new Date().toISOString(), changeNote: 'Test revision' });
  return next;
}

for (const backend of ['memory', 'indexeddb']) {
  function repository() {
    return backend === 'memory' ? new MemoryRepository() : new IndexedDBRepository(`test-${crypto.randomUUID()}`, new IDBFactory());
  }

  test(`${backend}: durable save contract, isolated values and recovery snapshot`, async () => {
    const repo = repository();
    try {
      assert.equal(await repo.load(), null);
      assert.equal(await repo.loadRecovery(), null);
      const initial = makeInitialVault();
      const saved = await repo.save(initial, null);
      assert.equal(saved.revision, 1);
      assert.notEqual(saved, initial);
      initial.nodes[0].title = 'Changed after save';
      assert.notEqual((await repo.load()).nodes[0].title, 'Changed after save');
      const next = nextRevision(saved);
      next.revision = 999;
      const updated = await repo.save(next, saved.revision);
      assert.equal(updated.revision, 2);
      assert.deepEqual(await repo.loadRecovery(), saved);
      updated.nodes[0].title = 'Changed returned object';
      const reloaded = await repo.load();
      assert.notEqual(reloaded.nodes[0].title, 'Changed returned object');
      assert.equal(reloaded.nodes.length, saved.nodes.length + 1);
      assert.equal(reloaded.nodes.at(-1).version, 2);
    } finally { repo.close(); }
  });

  test(`${backend}: moving graph cards keeps the recovery snapshot from before the last content change`, async () => {
    const repo = repository();
    try {
      const first = await repo.save(makeInitialVault(), null);
      const id = first.nodes[0].id;
      const move = async (vault, x) => repo.save({ ...vault, positions: { ...vault.positions, [id]: { x, y: 7 } } }, vault.revision);
      // With nothing kept yet, even a layout save leaves something to recover.
      const moved = await move(first, 1);
      assert.deepEqual(await repo.loadRecovery(), first);
      const edited = await repo.save(nextRevision(moved), moved.revision);
      assert.deepEqual(await repo.loadRecovery(), moved);
      const twice = await move(await move(edited, 2), 3);
      assert.equal(twice.revision, edited.revision + 2);
      assert.deepEqual((await repo.load()).positions[id], { x: 3, y: 7 });
      assert.deepEqual(await repo.loadRecovery(), moved, 'Two layout saves must not replace the older content');
      await repo.save({ ...twice, sources: [...twice.sources, { ...twice.sources[0], id: 'second-source' }] }, twice.revision);
      assert.deepEqual(await repo.loadRecovery(), twice);
    } finally { repo.close(); }
  });

  test(`${backend}: stale writes and initialization races preserve saved history`, async () => {
    const repo = repository();
    try {
      const saved = await repo.save(makeInitialVault(), null);
      await assert.rejects(repo.save(saved, null), ConflictError);
      const updated = await repo.save(nextRevision(saved), saved.revision);
      await assert.rejects(repo.save(saved, saved.revision), ConflictError);
      assert.deepEqual(await repo.load(), updated);
      assert.deepEqual(await repo.loadRecovery(), saved);
    } finally { repo.close(); }
  });

  test(`${backend}: historical content cannot be mutated or removed`, async () => {
    const repo = repository();
    try {
      const saved = await repo.save(makeInitialVault(), null);
      const changed = structuredClone(saved);
      changed.nodes[0].title += ' silently rewritten';
      await assert.rejects(repo.save(changed, saved.revision), /historical node revision .* changed/);
      const removed = structuredClone(saved);
      removed.nodes = [];
      removed.positions = {};
      await assert.rejects(repo.save(removed, saved.revision), /Cannot save/);
      const identityChanged = { ...saved, workspaceId: crypto.randomUUID() };
      await assert.rejects(repo.save(identityChanged, saved.revision), /identity cannot change/);
      assert.deepEqual(await repo.load(), saved);
      assert.equal(await repo.loadRecovery(), null);
    } finally { repo.close(); }
  });

  test(`${backend}: invalid writes are rejected and closed instances cannot be reused`, async () => {
    const repo = repository();
    const initial = makeInitialVault();
    const invalid = { ...initial, nodes: null };
    await assert.rejects(repo.save(invalid, null), /Cannot save/);
    assert.equal(await repo.load(), null);
    repo.close();
    await assert.rejects(repo.load(), /closed/);
  });

  test(`${backend}: glossary, sources and reviews are append-only`, async () => {
    const repo = repository();
    try {
      const saved = await repo.save(makeInitialVault(), null);
      for (const [collection, field] of [['glossary', 'name'], ['sources', 'title'], ['reviews', 'notes']]) {
        const mutated = structuredClone(saved);
        mutated[collection][0][field] += ' rewritten';
        await assert.rejects(repo.save(mutated, saved.revision), /historical .* changed/);
        const removed = structuredClone(saved);
        removed[collection] = [];
        await assert.rejects(repo.save(removed, saved.revision), /historical .* removed/);
      }
      assert.deepEqual(await repo.load(), saved);
    } finally { repo.close(); }
  });
}

test('IndexedDB survives repository close and reopening', async () => {
  const factory = new IDBFactory();
  const first = new IndexedDBRepository('persistent', factory);
  const saved = await first.save(makeInitialVault(), null);
  first.close();
  const second = new IndexedDBRepository('persistent', factory);
  try { assert.deepEqual(await second.load(), saved); }
  finally { second.close(); }
});

test('IndexedDB compares revisions inside serialized transactions across tabs', async () => {
  const factory = new IDBFactory();
  const first = new IndexedDBRepository('concurrent', factory);
  const second = new IndexedDBRepository('concurrent', factory);
  try {
    const saved = await first.save(makeInitialVault(), null);
    const results = await Promise.allSettled([
      first.save(nextRevision(saved), saved.revision),
      second.save(nextRevision(saved), saved.revision),
    ]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    const rejection = results.find(result => result.status === 'rejected');
    assert.ok(rejection.reason instanceof ConflictError);
    assert.equal((await first.load()).revision, 2);
    assert.deepEqual(await first.loadRecovery(), saved);
  } finally { first.close(); second.close(); }
});

test('IndexedDB rolls back both writes when storage fails after queuing recovery', async () => {
  const repo = new IndexedDBRepository('quota', new IDBFactory());
  const saved = await repo.save(makeInitialVault(), null);
  const updated = await repo.save(nextRevision(saved), saved.revision);
  const originalPut = IDBObjectStore.prototype.put;
  try {
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'current') throw new DOMException('Disk quota exhausted', 'QuotaExceededError');
      return originalPut.call(this, value, key);
    };
    await assert.rejects(repo.save({ ...updated, positions: {} }, updated.revision), error => error.name === 'QuotaExceededError');
    assert.deepEqual(await repo.load(), updated);
    assert.deepEqual(await repo.loadRecovery(), saved);
  } finally { IDBObjectStore.prototype.put = originalPut; repo.close(); }
});

test('IndexedDB reports unavailable storage instead of silently using memory', async () => {
  const repo = new IndexedDBRepository('unavailable', undefined);
  await assert.rejects(repo.load(), /IndexedDB is unavailable/);
  repo.close();
});

test('IndexedDB can export a stored workspace that fails validation without changing it', async () => {
  const factory = new IDBFactory();
  const repo = new IndexedDBRepository('damaged', factory);
  try {
    assert.equal(await repo.loadUnchecked(), undefined);
    const saved = await repo.save(makeInitialVault(), null);
    const damaged = structuredClone(saved);
    const validTags = damaged.nodes[0].tags;
    damaged.nodes[0].tags = ['Retired tag'];
    await new Promise((resolve, reject) => {
      const request = factory.open('damaged', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const transaction = request.result.transaction('snapshots', 'readwrite');
        for (const key of ['current', 'previous']) transaction.objectStore('snapshots').put(damaged, key);
        transaction.oncomplete = () => { request.result.close(); resolve(); };
        transaction.onabort = () => reject(transaction.error);
      };
    });

    await assert.rejects(repo.load(), /Cannot load the saved workspace/);
    await assert.rejects(repo.loadRecovery(), /Cannot load the recovery snapshot/);
    await assert.rejects(repo.save(nextRevision(saved), saved.revision), /Cannot update the saved workspace/);
    const raw = await repo.loadUnchecked();
    assert.deepEqual(raw, damaged);

    // The exported JSON is a raw workspace: the importer accepts it once the bad value is corrected.
    assert.throws(() => createImportSession(JSON.stringify(raw)), /Cannot import this backup/);
    raw.nodes[0].tags = validTags;
    assert.deepEqual(createImportSession(JSON.stringify(raw)).incoming, saved);
  } finally { repo.close(); }
});
