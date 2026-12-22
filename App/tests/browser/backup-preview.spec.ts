import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Vault } from '../../src/model';

test('A corrected file can be retried by name and a late archive read cannot replace its preview', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Back up / import' }).click();
  const picker = page.getByLabel('Choose JSON archive');
  const dialog = page.getByRole('dialog');
  const commit = dialog.getByRole('button', { name: 'Import these records' });
  const legacy = await readFile('tests/fixtures/legacy-demo.json');
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name !== 'slow.json') return read.call(this);
      const release = new Promise(resolve => window.addEventListener('finish-test-read', resolve, { once: true }));
      const contents = await read.call(this);
      await release;
      window.dispatchEvent(new Event('test-read-finished'));
      return contents;
    };
  });
  await picker.setInputFiles({ name: 'slow.json', mimeType: 'application/json', buffer: legacy });
  const filename = { name: 'corrected.json', mimeType: 'application/json' };
  await picker.setInputFiles({ ...filename, buffer: Buffer.from([0xff]) });
  await expect(dialog.getByRole('alert')).toContainText('invalid UTF-8');
  await picker.setInputFiles({ ...filename, buffer: Buffer.from('{invalid') });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(picker).toHaveValue('');
  await picker.setInputFiles({ ...filename, buffer: legacy });
  await expect(commit).toBeEnabled();
  await page.evaluate(async () => {
    const done = new Promise(resolve => window.addEventListener('test-read-finished', resolve, { once: true }));
    window.dispatchEvent(new Event('finish-test-read'));
    await done;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(dialog).toContainText('corrected.json');
  await expect(dialog).not.toContainText('slow.json');
  await picker.setInputFiles({ ...filename, buffer: Buffer.from('{invalid') });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(commit).toHaveCount(0);
});

test('A paused conflict requires acknowledgement after a save even if the record is inspected twice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await expect(page.locator('.node-card')).toHaveCount(66);
  const { vault }: { vault: Vault } = JSON.parse(await readFile('data/human-vault-knowledge-base.json', 'utf8'));
  for (const source of vault.sources.slice(0, 2)) source.title += ' (test update)';
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'changed-sources.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'human-vault-backup', backupVersion: 2, vault })),
  });
  const dialog = page.getByRole('dialog');
  const inspect = dialog.getByRole('button', { name: /Open .* in Sources/ }).first();
  const resume = page.getByRole('button', { name: 'Return to import conflicts' });
  const commit = dialog.getByRole('button', { name: 'Apply resolutions & import' });
  await dialog.getByRole('button', { name: 'Keep all existing' }).click();
  await expect(commit).toBeEnabled();
  await inspect.click();
  await page.getByRole('button', { name: /^Explore/ }).click();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  const reset = page.getByRole('button', { name: 'Reset graph layout' });
  await reset.click();
  await expect(reset).toHaveCount(0);
  await resume.click();
  await expect(commit).toBeDisabled();
  await inspect.click();
  await resume.click();
  await expect(commit).toBeDisabled();
  await dialog.getByRole('button', { name: 'Acknowledge current workspace' }).click();
  await expect(commit).toBeEnabled();
});
