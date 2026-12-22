import type { Diagnostic, Vault } from './model.ts';
import { validateVault } from './domain.ts';
import { sameRecord } from './domain/equality.ts';

export { sameRecord, vaultsSemanticallyEqual } from './domain/equality.ts';

export interface VaultRepository {
  load(): Promise<Vault | null>;
  save(next: Vault, expectedRevision: number | null): Promise<Vault>;
  loadRecovery(): Promise<Vault | null>;
  close(): void;
}

export class ConflictError extends Error {
  readonly expectedRevision: number | null;
  readonly actualRevision: number | null;

  constructor(expectedRevision: number | null, actualRevision: number | null) {
    super('This workspace changed in another tab. Reload the latest saved workspace before saving again. Your pending changes have not been written.');
    this.name = 'ConflictError';
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export class VaultValidationError extends Error {
  readonly diagnostics: Diagnostic[];

  constructor(diagnostics: Diagnostic[], action = 'save') {
    const errors = diagnostics.filter(item => item.severity === 'error');
    super(`Cannot ${action}: ${errors.slice(0, 4).map(item => `${item.path}: ${item.message}`).join('; ')}${errors.length > 4 ? `; and ${errors.length - 4} more errors` : ''}`);
    this.name = 'VaultValidationError';
    this.diagnostics = diagnostics;
  }
}

function assertValid(value: unknown, action: string): asserts value is Vault {
  const diagnostics = validateVault(value);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, action);
}

function assertRetained<T>(before: T[], after: T[], key: (record: T) => string, label: string): void {
  const records = new Map(after.map(record => [key(record), record]));
  for (const record of before) {
    const id = key(record);
    if (!records.has(id)) throw new Error(`Cannot save: historical ${label} ${id} was removed. Archive records instead of deleting history.`);
    if (!sameRecord(record, records.get(id))) throw new Error(`Cannot save: historical ${label} ${id} was changed. Create a new revision instead.`);
  }
}

function prepareSave(next: Vault, current: Vault | null, expectedRevision: number | null): Vault {
  const actualRevision = current?.revision ?? null;
  if (actualRevision !== expectedRevision) throw new ConflictError(expectedRevision, actualRevision);
  if (current) {
    if (next.workspaceId !== current.workspaceId) throw new Error('Cannot save: workspace identity cannot change. Import records into the current workspace instead.');
    assertRetained(current.nodes, next.nodes, record => record.revisionId, 'node revision');
    assertRetained(current.glossary, next.glossary, record => record.revisionId, 'glossary revision');
    assertRetained(current.sources, next.sources, record => record.id, 'source');
    assertRetained(current.sourceChecks ?? [], next.sourceChecks ?? [], record => record.id, 'source check');
    assertRetained(current.reviews, next.reviews, record => record.id, 'review');
    if (current.taxonomyProposals?.length) assertRetained(current.taxonomyProposals, next.taxonomyProposals ?? [], record => record.revisionId, 'taxonomy proposal revision');
    if (current.legacyAliases?.length) assertRetained(current.legacyAliases, next.legacyAliases ?? [], record => `${record.kind}:${record.legacyId}->${record.canonicalId}`, 'legacy alias');
  }
  const saved = { ...next, revision: (current?.revision ?? 0) + 1, updatedAt: new Date().toISOString() };
  assertValid(saved, 'save');
  return saved;
}

/**
 * Moving graph cards must not use up the only recovery snapshot. Every record list only grows and keeps
 * its old records unchanged (prepareSave checks this), so equal lengths mean that no record changed.
 */
function onlyLayoutChanged(current: Vault, saved: Vault): boolean {
  return (['nodes', 'glossary', 'sources', 'sourceChecks', 'reviews', 'taxonomyProposals', 'legacyAliases'] as const)
    .every(list => (current[list]?.length ?? 0) === (saved[list]?.length ?? 0));
}

/** A single read/write transaction compares the revision and writes both snapshots. */
export class IndexedDBRepository implements VaultRepository {
  private databasePromise: Promise<IDBDatabase> | null = null;
  private closed = false;
  private readonly databaseName: string;
  private readonly factory: IDBFactory | undefined;

  constructor(databaseName = 'human-vault', factory: IDBFactory | undefined = globalThis.indexedDB) {
    this.databaseName = databaseName;
    this.factory = factory;
  }

  private open(): Promise<IDBDatabase> {
    if (this.closed) return Promise.reject(new Error('The workspace repository is closed. Reload the application to reopen it.'));
    if (!this.factory) return Promise.reject(new Error('IndexedDB is unavailable. Enable browser storage to save this workspace.'));
    if (this.databasePromise) return this.databasePromise;
    const factory = this.factory;
    this.databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(this.databaseName, 1);
      let settled = false;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('snapshots')) request.result.createObjectStore('snapshots');
      };
      request.onerror = () => {
        settled = true;
        reject(request.error ?? new Error('Could not open local workspace storage.'));
      };
      request.onblocked = () => {
        settled = true;
        reject(new Error('Local storage is blocked by another tab. Close other Human Vault tabs and reload.'));
      };
      request.onsuccess = () => {
        if (settled || this.closed) {
          request.result.close();
          if (!settled) reject(new Error('The workspace repository was closed.'));
          return;
        }
        const database = request.result;
        database.onversionchange = () => { database.close(); this.databasePromise = null; };
        resolve(database);
      };
    });
    this.databasePromise.catch(() => { this.databasePromise = null; });
    return this.databasePromise;
  }

  private async readStored(key: 'current' | 'previous'): Promise<unknown> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('snapshots', 'readonly');
      const request = transaction.objectStore('snapshots').get(key);
      transaction.onabort = () => reject(transaction.error ?? new Error('Reading local workspace storage failed.'));
      transaction.oncomplete = () => resolve(request.result);
    });
  }

  private async readSnapshot(key: 'current' | 'previous'): Promise<Vault | null> {
    const stored = await this.readStored(key);
    if (stored === undefined) return null;
    assertValid(stored, key === 'current' ? 'load the saved workspace (try the recovery snapshot or a backup)' : 'load the recovery snapshot');
    return structuredClone(stored);
  }

  load(): Promise<Vault | null> { return this.readSnapshot('current'); }
  loadRecovery(): Promise<Vault | null> { return this.readSnapshot('previous'); }
  /** The current workspace exactly as stored, or undefined if none. For exporting data that fails validation; never open it as a Vault. */
  loadUnchecked(): Promise<unknown> { return this.readStored('current'); }

  async save(next: Vault, expectedRevision: number | null): Promise<Vault> {
    // Clone before awaiting so later form edits cannot mutate an in-flight save.
    const candidate = structuredClone(next);
    assertValid(candidate, 'save');
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('snapshots', 'readwrite');
      const store = transaction.objectStore('snapshots');
      const request = store.get('current');
      let saved: Vault;
      let failure: unknown;
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Saving local workspace storage failed. No changes were committed.'));
      transaction.oncomplete = () => resolve(structuredClone(saved));
      request.onsuccess = () => {
        try {
          const current: unknown = request.result ?? null;
          if (current !== null) assertValid(current, 'update the saved workspace (restore a valid backup first)');
          saved = prepareSave(candidate, current, expectedRevision);
          store.put(saved, 'current');
          if (current === null) return;
          if (!onlyLayoutChanged(current, saved)) {
            store.put(current, 'previous');
            return;
          }
          const existing = store.getKey('previous');
          existing.onsuccess = () => { if (existing.result === undefined) store.put(current, 'previous'); };
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  }

  close(): void {
    this.closed = true;
    void this.databasePromise?.then(database => database.close(), () => undefined);
    this.databasePromise = null;
  }
}

/** Isolated storage for tests and restore simulations. Never a persistence fallback. */
export class MemoryRepository implements VaultRepository {
  private current: Vault | null = null;
  private previous: Vault | null = null;
  private closed = false;

  private assertOpen(): void {
    if (this.closed) throw new Error('The workspace repository is closed.');
  }

  async load(): Promise<Vault | null> { this.assertOpen(); return structuredClone(this.current); }
  async loadRecovery(): Promise<Vault | null> { this.assertOpen(); return structuredClone(this.previous); }
  async save(next: Vault, expectedRevision: number | null): Promise<Vault> {
    this.assertOpen();
    const candidate = structuredClone(next);
    assertValid(candidate, 'save');
    const saved = prepareSave(candidate, this.current, expectedRevision);
    if (this.current && (!this.previous || !onlyLayoutChanged(this.current, saved))) this.previous = this.current;
    this.current = saved;
    return structuredClone(saved);
  }
  close(): void { this.closed = true; }
}
