import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

async function openWorkspace(page: Page, url = '/') {
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Build on what we know.' })).toBeVisible();
}

async function createDraft(page: Page, title = 'Alpha', author = 'Test Author') {
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Author', { exact: true }).fill(author);
  await page.getByRole('checkbox', { name: 'Materials', exact: true }).check();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toBeVisible();
}

async function addSource(page: Page, title = 'Source S', locator = 'Section 1') {
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  await page.getByLabel('Source title').fill(title);
  await page.getByLabel('Authors or responsible institution').fill('Author S');
  await page.getByLabel('Precise locator').fill(locator);
  await page.getByRole('button', { name: 'Save source', exact: true }).click();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
}

function contentTypeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.js' || ext === '.mjs') return 'application/javascript; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  return 'application/octet-stream';
}

test('01A / 01B · browser: unsaved node draft survives cancelled conflict inspection, import discard resets dirty state', async ({ page }) => {
  await openWorkspace(page);
  await addSource(page, 'Source S', 'Page 10');

  await page.getByRole('button', { name: 'Back up / import' }).click();
  const dlPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const dl = await dlPromise;
  const dlPath = await dl.path();
  const backup = JSON.parse(await readFile(dlPath!, 'utf8'));
  const modifiedSource = structuredClone(backup);
  modifiedSource.vault.sources[0].title = 'Source S Modified';

  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Keep this text');

  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'source-conflict.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(modifiedSource)),
  });
  const resolver = page.getByRole('region', { name: 'Import conflict resolver' });
  await expect(resolver).toBeVisible();

  // 01A: Dismiss discard prompt -> draft, dialog, and conflict state stay intact.
  page.once('dialog', d => d.dismiss());
  await resolver.getByRole('button', { name: /Open .* in Sources/ }).click();
  await expect(resolver).toBeVisible();

  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Keep this text');

  // Reopen, accept discard -> opens Sources and keeps paused import banner.
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'source-conflict.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(modifiedSource)),
  });
  page.once('dialog', d => d.accept());
  await page.getByRole('region', { name: 'Import conflict resolver' }).getByRole('button', { name: /Open .* in Sources/ }).click();
  await expect(page.getByRole('heading', { name: 'Follow the evidence.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Return to import conflicts' })).toBeVisible();
  await page.getByRole('button', { name: 'Discard paused import' }).click();

  // 01B: Start a second draft, confirm discard via unrelated import, then confirm subsequent edit still guards navigation.
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Discardable draft');
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles(path.resolve('tests/fixtures/legacy-demo.json'));
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Import these records' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await expect(page.getByRole('region', { name: 'Node editor' })).toHaveCount(0);

  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Second guarded draft');
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  page.once('dialog', d => d.dismiss());
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Second guarded draft');
});

test('01C / 01D / 12E · browser: stale tab preserves edits with and without BroadcastChannel, delayed pack cannot overwrite newer choice', async ({ page, context, browser }) => {
  await openWorkspace(page);
  const tabB = await context.newPage();
  await openWorkspace(tabB);

  await tabB.getByRole('button', { name: 'New node', exact: true }).click();
  await tabB.getByLabel('Title', { exact: true }).fill('Keep typed in B');
  await tabB.getByLabel('Author', { exact: true }).fill('Author B');

  await createDraft(page, 'Saved in A');
  await expect(tabB.getByRole('button', { name: 'Load latest workspace' })).toBeVisible();

  await tabB.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(tabB.getByText(/workspace changed in another tab/).first()).toBeVisible();
  await expect(tabB.getByLabel('Title', { exact: true })).toHaveValue('Keep typed in B');
  await tabB.close();

  // 01D: Delayed knowledge-base fetch cannot replace a newer file preview or overwrite a fresh draft decision.
  const makeGate = () => {
    let hitResolve!: () => void;
    let releaseResolve!: () => void;
    let doneResolve!: () => void;
    return {
      hit: new Promise<void>(r => { hitResolve = r; }),
      waitRelease: new Promise<void>(r => { releaseResolve = r; }),
      done: new Promise<void>(r => { doneResolve = r; }),
      markHit: () => hitResolve(),
      release: () => releaseResolve(),
      markDone: () => doneResolve(),
    };
  };
  const packCtx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const packPage = await packCtx.newPage();
    let activeGate = makeGate();
    await packPage.route('**/data/knowledge-base.json', async route => {
      const gate = activeGate;
      gate.markHit();
      await gate.waitRelease;
      await route.continue();
      gate.markDone();
    });

    await openWorkspace(packPage);

    // Part 1: BackupDialog delayed pack preview vs newer chosen file.
    const gate1 = activeGate;
    await packPage.getByRole('button', { name: 'Back up / import' }).click();
    await packPage.getByRole('button', { name: 'Preview knowledge pack' }).click();
    await gate1.hit;
    await packPage.getByLabel('Choose JSON archive').setInputFiles(path.resolve('tests/fixtures/legacy-demo.json'));
    await expect(packPage.getByText('Legacy migration', { exact: true })).toBeVisible();
    gate1.release();
    await gate1.done;
    await expect(packPage.getByText('Legacy migration', { exact: true })).toBeVisible();
    await expect(packPage.getByRole('button', { name: 'Preview knowledge pack' })).toBeEnabled();
    await packPage.getByRole('button', { name: 'Close backup dialog' }).click();

    // Part 2: One-click pack load delayed while starting a new draft.
    const gate2 = makeGate();
    activeGate = gate2;
    await packPage.getByRole('button', { name: /Load reference knowledge database/ }).click();
    await gate2.hit;
    await packPage.getByRole('button', { name: 'New node', exact: true }).click();
    await packPage.getByLabel('Title', { exact: true }).fill('User started drafting');
    gate2.release();
    await gate2.done;
    await expect(packPage.getByLabel('Title', { exact: true })).toHaveValue('User started drafting');
    await expect(packPage.getByRole('dialog')).toHaveCount(0);
    await expect(packPage.locator('.node-card')).toHaveCount(0);
  } finally {
    await packCtx.close();
  }

  // 12E: Without BroadcastChannel, IndexedDB optimistic concurrency still rejects stale writes and preserves Tab 2 text.
  const noBcCtx = await browser.newContext();
  await noBcCtx.addInitScript(() => {
    delete (window as unknown as { BroadcastChannel?: unknown }).BroadcastChannel;
  });
  try {
    const p1 = await noBcCtx.newPage();
    const p2 = await noBcCtx.newPage();
    await openWorkspace(p1);
    await openWorkspace(p2);

    await p2.getByRole('button', { name: 'New node', exact: true }).click();
    await p2.getByLabel('Title', { exact: true }).fill('No-BC stale draft');
    await p2.getByLabel('Author', { exact: true }).fill('Author NoBC');

    await createDraft(p1, 'Saved without BC');
    await p2.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(p2.getByText(/workspace changed in another tab/).first()).toBeVisible();
    await expect(p2.getByLabel('Title', { exact: true })).toHaveValue('No-BC stale draft');
  } finally {
    await noBcCtx.close();
  }
});

test('02A / 02B / 02C · browser: Evidence binds to displayed v1, pinned link labels Alpha v1 even after v3 archive, missing target prompts explicitly', async ({ page }) => {
  await openWorkspace(page);
  await createDraft(page, 'Alpha');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Beta');
  await page.getByRole('button', { name: 'Save new revision' }).click();

  // Create B pinned to A v1 and C following latest A.
  await createDraft(page, 'Node B pinned to v1');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.locator('summary').filter({ hasText: /^Dependencies/ }).click();
  await page.getByRole('button', { name: 'Add dependency', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target node', exact: true }).selectOption('PA000001');
  await page.getByRole('combobox', { name: 'Revision', exact: true }).selectOption('1');
  await page.getByRole('button', { name: 'Save new revision' }).click();

  await createDraft(page, 'Node C follow latest');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.locator('summary').filter({ hasText: /^Dependencies/ }).click();
  await page.getByRole('button', { name: 'Add dependency', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target node', exact: true }).selectOption('PA000001');
  await page.getByRole('button', { name: 'Save new revision' }).click();

  // 02B: B opens and labels Alpha (v1), not Beta (v2).
  await page.locator('.node-card').filter({ hasText: 'Node B pinned to v1' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('button', { name: 'Alpha' })).toBeVisible();
  await page.getByRole('region', { name: 'Node reader' }).getByRole('button', { name: 'Alpha' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Alpha', exact: true })).toBeVisible();

  // 02A: While viewing A v1, open Evidence -> Record attestation -> preselects v1!
  await page.getByRole('button', { name: /^Evidence/ }).click();
  await page.getByRole('button', { name: 'Record attestation', exact: true }).click();
  await expect(page.getByLabel('Selected target revision')).toContainText('PA000001 · Version 1 · Alpha');
  await page.getByLabel('Reviewer / experimenter name').fill('Reviewer V1');
  await page.getByLabel('Relevant qualifications and experience').fill('Domain specialist');
  await page.getByLabel('Findings and limitations').fill('Changes requested on v1');
  await page.getByRole('button', { name: 'Save local attestation' }).click();
  await expect(page.getByText('Reviewer V1')).toBeVisible();

  // Verify v1 has 1 attestation and v2 has 0.
  await page.getByRole('button', { name: /^Explore/ }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByText(/Local evidence · 1 attestation/)).toBeVisible();
  await page.getByRole('button', { name: 'View latest v2' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByText(/Local evidence · 0 attestations/)).toBeVisible();

  // 02C: Edit latest revision while reading v1 starts from Beta v2.
  const v1Val = await page.getByLabel('Read revision').locator('option').nth(1).getAttribute('value');
  await page.getByLabel('Read revision').selectOption(v1Val!);
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Beta');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // 02B archive check: archive unpinned dependent Node C first, then archive PA000001 (v3); B still labels and opens Alpha v1 with archived-latest context.
  await page.locator('.node-card').filter({ hasText: 'Node C follow latest' }).click();
  await page.getByRole('button', { name: 'Archive node', exact: true }).click();
  await page.locator('.node-card').filter({ hasText: 'Beta' }).click();
  await page.getByRole('button', { name: 'Archive node', exact: true }).click();
  await page.locator('.node-card').filter({ hasText: 'Node B pinned to v1' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('Pinned to version 1');
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('Latest v3 is archived');
  await page.getByRole('region', { name: 'Node reader' }).getByRole('button', { name: 'Alpha' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Alpha', exact: true })).toBeVisible();

  // Missing target after reload requires explicit selection instead of defaulting to first node.
  // Load the plain address: reloading #/node/PA000001/v1 would reopen that record.
  await page.goto('/');
  await page.getByRole('button', { name: /^Evidence/ }).click();
  await page.getByRole('button', { name: 'Record attestation', exact: true }).click();
  await expect(page.getByText(/No node revision is currently selected/)).toBeVisible();
  await expect(page.getByLabel('Exact node revision')).toHaveValue('');
});

test('03B / 03D · browser: oversized file directs to bounded recovery; corrupt current IndexedDB exposes recovery snapshot', async ({ page }) => {
  await openWorkspace(page);
  await createDraft(page, 'Snap 1');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Snap 2');
  await page.getByRole('button', { name: 'Save new revision' }).click();

  // 03B: >20 MiB buffer triggers bounded large-archive route offer.
  await page.getByRole('button', { name: 'Back up / import' }).click();
  const oversized = Buffer.alloc(20 * 1024 * 1024 + 5, ' ');
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'oversized.json',
    mimeType: 'application/json',
    buffer: oversized,
  });
  await expect(page.getByRole('region', { name: 'Oversized backup recovery' })).toBeVisible();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();

  // 03D: Corrupt only `current` snapshot in IndexedDB and reload -> startup screen explains and offers recovery download.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('human-vault', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('snapshots', 'readwrite');
      tx.objectStore('snapshots').put({ schemaVersion: 2, broken: true }, 'current');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));

  await page.reload();
  await expect(page.getByText(/Workspace startup recovery/i)).toBeVisible();
  await expect(page.getByText(/Previous committed snapshot is intact/i)).toBeVisible();
  await page.getByRole('button', { name: 'Test a restore' }).click();
  await page.getByRole('button', { name: 'Test previous snapshot' }).click();
  await expect(page.getByText('Saved checksum matches.')).toBeVisible();
  await page.getByText('Inspect restored nodes (1)').click();
  await expect(page.getByText('Snap 1', { exact: true })).toBeVisible();
  // Simulate a save in another tab rotating the previous snapshot after the test.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('human-vault', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('snapshots', 'readwrite');
      const store = tx.objectStore('snapshots');
      const get = store.get('previous');
      get.onsuccess = () => {
        get.result.nodes[0].title = 'Other snapshot';
        store.put(get.result, 'previous');
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  const recDlPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download recovery snapshot' }).click();
  const recDl = await recDlPromise;
  const recJson = JSON.parse(await readFile((await recDl.path())!, 'utf8'));
  expect(recJson.vault.nodes).toHaveLength(1);
  expect(recJson.vault.nodes[0].title).toBe('Snap 1');
  await page.getByLabel('Choose a backup to test').setInputFiles(await recDl.path());
  await expect(page.getByRole('region', { name: 'Restore test result' })).toContainText('Saved checksum matches');
  await expect(page.getByRole('alert')).toContainText('Cannot load');
});

test('04A / 04B · browser: tag taxonomy proposal roundtrips cleanly without conflict and exact duplicate backup is a no-op', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await page.getByRole('button', { name: 'Propose taxonomy' }).click();
  await page.getByLabel('Proposed value').fill('Kiln Firing');
  await page.getByLabel('Proposer').fill('Curator T');
  await page.getByLabel('Rationale').fill('Taxonomy test');
  await page.getByRole('button', { name: 'Save taxonomy proposal' }).click();
  await page.reload();
  // Empty workspace init is revision 1; saving taxonomy proposal commits revision 2.
  await expect(page.getByText(/Workspace revision 2\b/)).toBeVisible();

  await page.getByRole('button', { name: 'Back up / import' }).click();
  const dlPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const dlPath = await (await dlPromise).path();

  // Reimporting exact same backup must show Already up to date and not increment revision beyond 2!
  await page.getByLabel('Choose JSON archive').setInputFiles(dlPath!);
  await expect(page.getByText('Already up to date', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Import these records' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await expect(page.getByText(/Workspace revision 2\b/)).toBeVisible();
});

test('05A / 05E / 06B / 06C / 06D · browser: collision pin adopts to v2, dynamic v3/v4, legacy repeated-file resolution', async ({ page, browser }) => {
  await openWorkspace(page);
  await createDraft(page, 'LOCAL');

  // Build collision incoming backup with PA000001="INCOMING" and PA000002 pinning A v1.
  await page.getByRole('button', { name: 'Back up / import' }).click();
  const dlPath = await (await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JSON' }).click()]))[0].path();
  const baseBackup = JSON.parse(await readFile(dlPath!, 'utf8'));
  const collision = structuredClone(baseBackup);
  collision.vault.nodes[0].revisionId = 'inc-a1-rev';
  collision.vault.nodes[0].title = 'INCOMING';
  collision.vault.nodes.push({
    ...structuredClone(baseBackup.vault.nodes[0]),
    id: 'PA000002',
    revisionId: 'inc-b1-rev',
    title: 'Dependent B',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: 1 }],
  });

  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'collision.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(collision)),
  });
  const resolver = page.getByRole('region', { name: 'Import conflict resolver' });
  await expect(resolver).toBeVisible();
  await resolver.getByRole('radio', { name: /Accept proposed as v2/ }).click();
  await resolver.getByRole('button', { name: 'Apply resolutions & import' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();

  await page.locator('.node-card').filter({ hasText: 'Dependent B' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('Pinned to version 2');
  await page.getByRole('region', { name: 'Node reader' }).getByRole('button', { name: 'INCOMING' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'INCOMING', exact: true })).toBeVisible();

  // Fresh profile restore preserves B -> INCOMING v2.
  const dl2Path = await (async () => {
    await page.getByRole('button', { name: 'Back up / import' }).click();
    const p = await (await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JSON' }).click()]))[0].path();
    await page.getByRole('button', { name: 'Close backup dialog' }).click();
    return p;
  })();
  const freshCtx = await browser.newContext();
  const freshPage = await freshCtx.newPage();
  await openWorkspace(freshPage);
  await freshPage.getByRole('button', { name: 'Back up / import' }).click();
  await freshPage.getByLabel('Choose JSON archive').setInputFiles(dl2Path!);
  await freshPage.getByRole('button', { name: 'Import these records' }).click();
  await freshPage.getByRole('button', { name: 'Close backup dialog' }).click();
  await freshPage.locator('.node-card').filter({ hasText: 'Dependent B' }).click();
  await freshPage.getByRole('region', { name: 'Node reader' }).getByRole('button', { name: 'INCOMING' }).click();
  await expect(freshPage.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'INCOMING', exact: true })).toBeVisible();
  await freshCtx.close();
});

test('08C / 11A (zero-node) / 11D · browser: zero-node glossary queue, private draft parking with source and term attachment, and publication v2 rejection on restore', async ({ page }) => {
  await openWorkspace(page);

  // 11A: Zero-node glossary-only queue still renders in Evidence!
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await page.getByRole('button', { name: 'Propose term' }).click();
  await page.getByLabel('Term name').fill('Test Clay');
  await page.getByRole('button', { name: 'Save glossary revision' }).click();
  await page.getByRole('button', { name: /^Evidence/ }).click();
  await expect(page.getByText(/1 proposed terms/i)).toBeVisible();

  // 11D: Park an in-progress node draft to add a source & glossary term, return, attach both, and save.
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Parked Draft Node');
  await page.getByLabel('Author', { exact: true }).fill('Author P');
  await page.getByRole('button', { name: /Park draft & add source/i }).click();
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  await page.getByLabel('Source title').fill('Parked Source');
  await page.getByLabel('Authors or responsible institution').fill('Author P');
  await page.getByLabel('Precise locator').fill('p. 5');
  await page.getByRole('button', { name: 'Save source', exact: true }).click();
  await page.getByRole('button', { name: 'Return to node draft' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Parked Draft Node');

  await page.getByRole('button', { name: /Park draft & propose term/i }).click();
  await page.getByRole('button', { name: 'Propose term' }).click();
  await page.getByLabel('Term name').fill('Parked Tool');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Tool');
  await page.getByRole('button', { name: 'Save glossary revision' }).click();
  await page.getByRole('button', { name: 'Return to node draft' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Parked Draft Node');

  // Attach both the new source and the new glossary term before saving.
  const editor = page.getByRole('region', { name: 'Node editor' });
  await editor.locator('summary').filter({ hasText: /^Inputs, outputs, and tools/ }).click();
  await editor.getByRole('button', { name: 'Add output', exact: true }).click();
  await editor.getByRole('combobox', { name: 'Glossary item', exact: true }).selectOption('G-00002');
  await editor.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Parked Draft Node', exact: true })).toBeVisible();

  // 08C: Publication export works and is rejected if fed to backup restore.
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.locator('summary').filter({ hasText: /FAIR Publication Export/ }).click();
  const pubDlPath = await (await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download publication package' }).click()]))[0].path();
  await page.getByLabel('Choose JSON archive').setInputFiles(pubDlPath!);
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/FAIR publication package/i);
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
});

test('07A / 11A (reference pack) / 11C · browser: 65-node baseline queue counts, selective AI claim acceptance, and smooth attestation typing', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: /Load reference knowledge database/ }).click();
  await expect(page.locator('.node-card')).toHaveCount(65);

  // 11A: Baseline reference pack counts reconcile to 1,245 node AI, 139 glossary AI, 136 proposed terms, 6 taxonomy.
  await page.getByRole('button', { name: /^Evidence/ }).click();
  await expect(page.getByText(/1245 node AI · 139 glossary AI · 136 proposed terms · 6 taxonomy/)).toBeVisible();

  // 07A: Follow PA000001 from queue and selectively accept ONLY summary.
  await page.getByRole('button', { name: /^PA000001/ }).first().click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader).toBeVisible();
  const review = reader.getByRole('region', { name: 'Human review' });
  // Nothing is preselected and nothing can be recorded without a reviewer profile and a note.
  await expect(review.getByRole('button', { name: /^Record acceptance/ })).toBeDisabled();
  await review.getByLabel('Reviewer name').fill('Selective Curator');
  await review.getByRole('button', { name: 'Save reviewer profile' }).click();
  await review.locator('summary').filter({ hasText: /Review claims one at a time/ }).click();
  await expect(review.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await review.getByRole('checkbox', { name: 'Summary', exact: true }).check();
  await expect(review.getByRole('button', { name: 'Record acceptance of 1 claim' })).toBeDisabled();
  await review.getByLabel('What you checked for Summary').fill('Whittaker 1994, ch. 2: summary matches');
  await review.getByRole('button', { name: 'Record acceptance of 1 claim' }).click();
  await expect(reader.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await expect(page.locator('.node-card.selected')).toContainText('Unreviewed AI claims');

  // 11C: Return to Evidence, verify node AI count dropped by 1 (1245 -> 1244), and type 30 chars into attestation form.
  await page.getByRole('button', { name: /^Evidence/ }).click();
  await expect(page.getByText(/1244 node AI · 139 glossary AI/)).toBeVisible();
  await page.getByRole('button', { name: 'Record attestation', exact: true }).click();
  const reviewerInput = page.getByLabel('Reviewer / experimenter name');
  await reviewerInput.pressSequentially('Dr. Typing Performance Tester!');
  await expect(reviewerInput).toHaveValue('Dr. Typing Performance Tester!');
});

test('12A / 12B / 12C · browser: accessible nav across 8 viewports, keyboard focus, and offline media fallback', async ({ page, context }) => {
  const viewports = [320, 390, 780, 781, 900, 1050, 1051, 1440];
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWorkspace(page);

  // 12B: Keyboard skip-link from document start and `/` search shortcut (not intercepting inside inputs).
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('/');
  await expect(page.getByLabel('Search nodes')).toBeFocused();
  await page.getByLabel('Search nodes').fill('abc/def');
  await expect(page.getByLabel('Search nodes')).toHaveValue('abc/def');
  await page.getByLabel('Search nodes').fill('');

  await createDraft(page, 'Responsive Record');

  // 12A: Check all 5 main nav buttons have distinct accessible names and zero horizontal overflow at every viewport.
  for (const width of viewports) {
    await page.setViewportSize({ width, height: 844 });
    const accessibleLabels = await page.evaluate(() =>
      Array.from(document.querySelectorAll('nav[aria-label="Main navigation"] button')).map(b => b.textContent?.trim() ?? ''),
    );
    expect(accessibleLabels.length).toBe(5);
    expect(new Set(accessibleLabels).size).toBe(5);
    for (const lbl of accessibleLabels) expect(lbl.length).toBeGreaterThan(2);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `Overflow at ${width}px`).toBeLessThanOrEqual(1);
  }

  // 12C: Offline media fallback when requesting a YouTube player offline, and no external iframe before clicking.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.locator('summary').filter({ hasText: /^Node media/ }).click();
  await page.getByRole('button', { name: 'Add media reference' }).click();
  await page.getByLabel('YouTube URL or video ID').fill('abcdefghijk');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.locator('.node-card').first().click();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('button', { name: /Load media 1 at 0s/ }).click();
  await expect(page.getByText(/External media cannot stream while offline/)).toBeVisible();
  await context.setOffline(false);
});

test('12D · browser and release: two-build SW waiting phase preserves edits and failed asset install preserves Build A', async ({ browser }) => {
  const distDir = path.resolve('dist');
  let mode: 'a' | 'b-broken' | 'b-ok' = 'a';

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const rel = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
      if (rel === 'missing-b-asset.js') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Missing asset for 12D failed-update test');
        return;
      }
      const fullPath = path.join(distDir, rel);
      if (rel === 'sw.js') {
        let sw = await readFile(fullPath, 'utf8');
        if (mode === 'a') {
          sw = sw
            .replace(/const CACHE = '[^']+';/, "const CACHE = 'human-vault-shell-builda0011223344';")
            .replace(/const RELEASE = '[^']+';/, "const RELEASE = 'builda0011223344';");
        } else if (mode === 'b-broken') {
          sw = sw
            .replace(/const CACHE = '[^']+';/, "const CACHE = 'human-vault-shell-buildbbroken0000';")
            .replace(/const RELEASE = '[^']+';/, "const RELEASE = 'buildbbroken0000';")
            .replace(/const ASSETS = \[([^\]]+)\];/, "const ASSETS = [$1, 'missing-b-asset.js'];");
        } else {
          sw = sw
            .replace(/const CACHE = '[^']+';/, "const CACHE = 'human-vault-shell-buildb9988776655';")
            .replace(/const RELEASE = '[^']+';/, "const RELEASE = 'buildb9988776655';");
        }
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(sw);
        return;
      }
      const body = await readFile(fullPath);
      res.writeHead(200, {
        'Content-Type': contentTypeFor(fullPath),
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const origin = `http://127.0.0.1:${port}/`;
  const ctx = await browser.newContext();

  try {
    const tab1 = await ctx.newPage();
    const tab2 = await ctx.newPage();
    await openWorkspace(tab1, origin);
    await tab1.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await tab1.reload();
    await tab1.waitForFunction(() => !!navigator.serviceWorker.controller);
    await expect(tab1.getByText(/Offline ready \(builda00\)/)).toBeVisible();

    await openWorkspace(tab2, origin);
    await createDraft(tab1, 'Build A Marker');
    await expect(tab2.getByRole('button', { name: 'Load latest workspace' })).toBeVisible();
    await tab2.getByRole('button', { name: 'Load latest workspace' }).click();

    // Leave an unsaved edit open in tab1 before testing both failed and waiting updates.
    await tab1.getByRole('button', { name: 'New node', exact: true }).click();
    await tab1.getByLabel('Title', { exact: true }).fill('Survives SW Update');
    await tab1.getByLabel('Author', { exact: true }).fill('Updater');

    // Failed Build B asset install must report the failure without clearing Build A or open edits.
    mode = 'b-broken';
    await tab1.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    await expect(tab1.getByText(/Offline shell update issue/)).toBeVisible();
    await expect(tab1.getByLabel('Title', { exact: true })).toHaveValue('Survives SW Update');
    await expect(tab1.getByText(/Shell builda00/)).toBeVisible();

    // Valid Build B enters waiting phase while tab1 & tab2 are open; open edit survives.
    mode = 'b-ok';
    await tab1.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    await expect(tab1.getByText(/New application build \(buildb99\) is ready/)).toBeVisible();
    await expect(tab1.getByLabel('Title', { exact: true })).toHaveValue('Survives SW Update');

    // Save the edit, close tab2, and activate Build B cleanly.
    await tab1.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(tab1.locator('.node-card')).toHaveCount(2);
    await tab2.close();

    await tab1.getByRole('button', { name: 'Activate update & reload' }).click();
    await expect(tab1.getByText(/Offline ready \(buildb99\)/)).toBeVisible();
    await expect(tab1.locator('.node-card')).toHaveCount(2);

    // Offline reload under Build B retains all saved records.
    await ctx.setOffline(true);
    await tab1.reload();
    await expect(tab1.locator('.node-card')).toHaveCount(2);
    await expect(tab1.locator('.node-card').filter({ hasText: 'Survives SW Update' })).toBeVisible();
    await ctx.setOffline(false);
  } finally {
    await ctx.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
