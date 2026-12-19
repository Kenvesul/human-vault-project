import { expect, test, type Download, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// Read the current and previous snapshots together in one read-only transaction.
async function snapshots(page: Page) {
  const values = await page.evaluate(() => new Promise<unknown[]>((resolve, reject) => {
    const open = indexedDB.open('human-vault');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction('snapshots', 'readonly').objectStore('snapshots').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      db.close();
    };
  }));
  expect(values).toHaveLength(2);
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

async function openBackups(page: Page, load = true) {
  await page.goto('/');
  if (load) {
    await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
    await expect(page.locator('.node-card')).toHaveCount(66);
  }
  await page.getByRole('button', { name: 'Back up / import' }).click();
  return page.getByRole('dialog');
}

test('downloaded bytes, pending choices and both workspace snapshots survive a test restore', async ({ page }) => {
  const dialog = await openBackups(page);
  const before = await snapshots(page);
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download JSON' }).click()]);
  const buffer = await readFile(await download.path());
  const sha = createHash('sha256').update(buffer).digest('hex');
  await expect(dialog.getByText(sha)).toBeVisible();
  const changed = JSON.parse(buffer.toString('utf8'));
  changed.vault.sources[0].title += ' (revised)';
  const file = { name: 'changed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(changed)) };
  await dialog.getByLabel('Choose JSON archive').setInputFiles(file);
  await dialog.getByRole('radio', { name: /^Keep existing/ }).check();
  const commit = dialog.getByRole('button', { name: 'Apply resolutions & import' });
  await expect(commit).toBeEnabled();

  await dialog.getByRole('button', { name: 'Test a restore' }).click();
  await expect(commit).toHaveCount(0);
  const picker = dialog.getByLabel('Choose a backup to test');
  const checksum = dialog.getByLabel('Saved SHA-256 checksum');
  await expect(checksum).toHaveValue(sha);
  await picker.setInputFiles(file);
  await expect(dialog.getByRole('alert')).toContainText('saved checksum differs');
  await expect(dialog.getByText('Restore test passed')).toHaveCount(0);
  await picker.setInputFiles({ ...file, buffer });
  const result = dialog.getByRole('region', { name: 'Restore test result' });
  await expect(result).toContainText('Saved checksum matches');
  await expect(result.getByText(sha)).toBeVisible();
  await expect(result.getByText('Active nodes').locator('..')).toContainText('66');
  await expect(result.getByText('Node revisions').locator('..')).toContainText('71');
  await expect(result.getByText('Archived nodes').locator('..')).toContainText('2');
  await result.getByText('Inspect restored nodes', { exact: false }).click();
  await result.getByLabel('Find a node by ID or title').fill('PB000002');
  await expect(result.getByRole('listitem')).toHaveCount(1);
  await expect(result.getByRole('listitem')).toContainText('PB000002');
  await checksum.fill('abc');
  await expect(dialog.getByRole('alert')).toContainText('64 hexadecimal characters');
  await expect(result.getByText('Restore test passed')).toHaveCount(0);
  await checksum.fill(' ' + sha.toUpperCase() + ' ');
  await expect(result).toContainText('Saved checksum matches');
  await dialog.getByRole('button', { name: 'Back to backups' }).click();
  await expect(commit).toBeEnabled();
  await expect(dialog.getByText('changed.json', { exact: true })).toBeVisible();
  expect(await snapshots(page)).toEqual(before);
  await dialog.getByRole('button', { name: 'Close backup dialog' }).click();
  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(66);
  expect(await snapshots(page)).toEqual(before);
});

test('testing a multipart download checks its manifest and catches a changed part', async ({ page }) => {
  const dialog = await openBackups(page);
  const downloads: Download[] = [];
  page.on('download', download => downloads.push(download));
  await dialog.getByRole('button', { name: 'Download multipart archive' }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const files = await Promise.all(downloads.map(async download => ({
    name: download.suggestedFilename(), mimeType: 'application/json', buffer: await readFile(await download.path()),
  })));
  const manifest = files.find(file => file.name.endsWith('.manifest.json'))!;
  const part = files.find(file => file.name.includes('.part-'))!;
  await dialog.getByRole('button', { name: 'Test a restore' }).click();
  const picker = dialog.getByLabel('Choose a backup to test');
  await picker.setInputFiles([part, manifest]);
  await expect(dialog.getByText('Restore test passed')).toBeVisible();
  await expect(dialog).toContainText('Manifest, 1 part and assembled checksum verified');
  await expect(dialog).toContainText('Saved checksum matches');
  const damaged = JSON.parse(part.buffer.toString('utf8'));
  damaged.payload = '!' + damaged.payload.slice(1);
  await picker.setInputFiles([manifest, { ...part, buffer: Buffer.from(JSON.stringify(damaged)) }]);
  await expect(dialog.getByRole('alert')).toContainText('checksum mismatch');
  await expect(dialog.getByText('Restore test passed')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Back to backups' }).click();
  await dialog.getByText('Bounded Large-Archive / Multipart Recovery', { exact: false }).click();
  await dialog.getByLabel('Choose multipart backup files').setInputFiles([manifest, part]);
  await expect(dialog.getByText('Already up to date', { exact: true })).toBeVisible();
});

test('the mobile simulator accepts an empty workspace and a retried legacy file without importing', async ({ page }) => {
  const dialog = await openBackups(page, false);
  await page.setViewportSize({ width: 320, height: 750 });
  await dialog.getByRole('button', { name: 'Test a restore' }).click();
  await dialog.getByRole('button', { name: 'Test current backup' }).click();
  await expect(dialog.getByText(/This backup is empty/)).toBeVisible();
  const picker = dialog.getByLabel('Choose a backup to test');
  const file = { name: 'legacy-demo.json', mimeType: 'application/json' };
  await picker.setInputFiles({ ...file, buffer: Buffer.from('{') });
  await expect(dialog.getByRole('alert')).toContainText('not valid JSON');
  await expect(dialog.getByText('Restore test passed')).toHaveCount(0);
  await expect(picker).toHaveValue('');
  await picker.setInputFiles({ ...file, buffer: await readFile('tests/fixtures/legacy-demo.json') });
  await expect(dialog.getByText('Restore test passed')).toBeVisible();
  await expect(dialog).toContainText('Legacy migration');
  await expect(dialog).toContainText('No saved checksum supplied');
  await expect(dialog.getByText('Legacy aliases').locator('..')).toContainText('21');
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole('button', { name: 'Clear result' }).click();
  await expect(dialog.getByRole('region', { name: 'Restore test result' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Load reference knowledge database' })).toBeVisible();
  await expect(page.locator('.node-card')).toHaveCount(0);
});

test('an external backup can be tested even when browser storage is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('IndexedDB is unavailable');
  await expect(page.getByRole('button', { name: 'Download recovery snapshot' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download raw data' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Test a restore' }).click();
  await expect(page.getByRole('button', { name: 'Test previous snapshot' })).toHaveCount(0);
  await page.getByLabel('Choose a backup to test').setInputFiles('tests/fixtures/legacy-demo.json');
  await expect(page.getByText('Restore test passed')).toBeVisible();
  await expect(page.getByText('Active nodes').locator('..')).toContainText('5');
  await page.getByRole('button', { name: 'Close restore test' }).click();
  await expect(page.getByRole('alert')).toContainText('IndexedDB is unavailable');
  await expect(page.getByText('Restore test passed')).toHaveCount(0);
});

test('a workspace that fails validation can still be downloaded, corrected and restored', async ({ page }) => {
  await openBackups(page);
  await page.keyboard.press('Escape');
  // Put one value outside the rules into both snapshots, so neither can be opened.
  const validTags = await page.evaluate(() => new Promise<string[]>((resolve, reject) => {
    const open = indexedDB.open('human-vault');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('snapshots', 'readwrite');
      const store = transaction.objectStore('snapshots');
      const request = store.get('current');
      let tags: string[] = [];
      request.onsuccess = () => {
        tags = request.result.nodes[0].tags;
        request.result.nodes[0].tags = ['Retired tag'];
        store.put(request.result, 'current');
        store.put(request.result, 'previous');
      };
      transaction.oncomplete = () => { db.close(); resolve(tags); };
      transaction.onabort = () => reject(transaction.error);
    };
  }));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Cannot load the saved workspace');
  await expect(page.getByRole('button', { name: 'Download recovery snapshot' })).toBeDisabled();
  const before = await snapshots(page);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download raw data' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('human-vault-raw-workspace.json');
  const raw = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(raw.nodes[0].tags).toEqual(['Retired tag']);
  expect(await snapshots(page)).toBe(before);

  raw.nodes[0].tags = validTags;
  await page.getByRole('button', { name: 'Test a restore' }).click();
  await page.getByLabel('Choose a backup to test').setInputFiles({ name: 'corrected.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(raw)) });
  await expect(page.getByText('Restore test passed')).toBeVisible();
  await expect(page.getByText('Active nodes').locator('..')).toContainText('66');
});
