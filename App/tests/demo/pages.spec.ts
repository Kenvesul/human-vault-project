import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Vault } from '../../src/model';

test('Pages serves only the demo pack and can open it offline at its repository path', async ({ page, context }) => {
  const { excluded }: { excluded: { id: string }[] } = JSON.parse(await readFile('demo/excluded-nodes.json', 'utf8'));
  const { vault: full }: { vault: Vault } = JSON.parse(await readFile('data/human-vault-knowledge-base.json', 'utf8'));
  const hidden = new Set(excluded.map(entry => entry.id));
  const expected = full.nodes.filter(node => !hidden.has(node.id)).map(node => node.id);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./');
  const response = await page.request.get(new URL('data/knowledge-base.json', page.url()).href);
  expect(response.ok()).toBe(true);
  const { vault }: { vault: Vault } = await response.json();
  expect(vault.sourceChecks).toBeUndefined();
  expect(vault.nodes.map(node => node.id)).toEqual(expected);
  await expect(page.getByRole('note')).toContainText('Do not follow the procedures');
  await page.locator('.library-cover img').evaluate(image => (image as HTMLImageElement).decode());
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (const width of [320, 390, 620, 781, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width === 390 || width === 1440) await page.screenshot({ path: `artifacts/demo-${width}.png`, fullPage: width === 390 });
  }
  await page.getByRole('button', { name: /^All nodes/ }).click();
  await expect(page.locator('.preview-row .record-id')).toHaveText(expected);
  // The demo keeps authoring tools in a menu, out of a first-time reader's way.
  await expect(page.getByRole('button', { name: 'New node' })).toBeHidden();
  await page.locator('.topbar-menu summary').click();
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await expect(page.getByRole('dialog')).toContainText(`Demo knowledge base (${expected.length} nodes)`);
  await page.keyboard.press('Escape');
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Load the demo knowledge base' }).click();
  await expect(page.locator('.node-card .record-id')).toHaveText(expected);
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name))).toEqual(['human-vault-demo']);
  expect(await page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/^human-vault-demo-shell-/)]);
  await page.screenshot({ path: 'artifacts/demo-loaded.png' });
  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(expected.length);
  await page.locator('.node-card').first().click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toBeVisible();
  await expect(page.getByText('Awaiting human confidence assessment').first()).toBeVisible();
  const review = page.getByRole('region', { name: 'Human review' });
  await expect(review).toContainText('Accepting claims is turned off in the public demo');
  await expect(review.getByRole('button')).toHaveCount(0);
  await expect(review.getByRole('textbox')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/demo-reader.png' });
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await expect(page.locator('.source-card')).toHaveCount(vault.sources.length);
  await expect(page.getByRole('button', { name: 'Record source check' })).toHaveCount(0);
  await page.getByLabel(/DOI or ISBN/).check();
  await expect(page.getByRole('button', { name: /^To check/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add source' }).click();
  await expect(page.getByLabel('Source title')).toBeVisible();
  await expect(page.getByLabel(/Checked by/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('A shared link to a demo record opens it, and held-back records are not served', async ({ page }) => {
  await page.goto('./#/node/PB000002');
  await expect(page.getByRole('status').filter({ hasText: 'This link opens' })).toContainText('Cordage');
  await page.getByRole('button', { name: 'Load & open' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: /Cordage/ })).toBeVisible();
  await expect(page).toHaveURL(/#\/node\/PB000002$/);
  // FA000002 is held back from the demo, so a link to it finds nothing.
  await page.goto('./#/node/FA000002');
  await expect(page.getByRole('alert')).toContainText('No record FA000002');
  await page.goto('./#/node/EA000002/v1');
  await expect(page.getByRole('alert')).toContainText('No record EA000002');
  await expect(page.getByRole('button', { name: 'Load & open' })).toHaveCount(0);
});

test('The demo can share a fixed version while preserving the ordinary latest link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/node/PB000002');
  await page.getByRole('button', { name: 'Load & open' }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await reader.getByRole('button', { name: 'Copy version link' }).click();
  await expect(reader.getByRole('button', { name: 'Version link copied' })).toBeVisible();
  const pinned = await page.evaluate(() => navigator.clipboard.readText());
  expect(pinned).toBe(page.url() + '/v1');
  await page.goto(pinned);
  await expect(reader).toContainText('PB000002 · v1');
  await reader.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(reader.getByRole('button', { name: 'Link copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(pinned);
  await page.reload();
  await expect(page).toHaveURL(pinned);
  await expect(reader).toContainText('PB000002 · v1');
});

test('the recovery simulator reopens the filtered demo backup offline without another database', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/node/PB000002');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Load & open' }).click();
  await page.locator('.topbar-menu summary').click();
  await page.getByRole('button', { name: 'Back up / import' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Test a restore' }).click();
  await dialog.getByRole('button', { name: 'Test current backup' }).click();
  await expect(dialog.getByText('Restore test passed')).toBeVisible();
  await expect(dialog.getByText('Active nodes').locator('..')).toContainText('20');
  await expect(dialog.getByText('Glossary terms').locator('..')).toContainText('52');
  await expect(dialog.getByText('Sources', { exact: true }).locator('..')).toContainText('78');
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name))).toEqual(['human-vault-demo']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('PB000002');
});

test('Direct connections and the review dashboard work offline with only the demo collection', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/node/PB000002/v1');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Load & open' }).click();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await expect(page.locator('.graph-node')).toHaveCount(20);
  await page.getByRole('button', { name: 'Focus connections' }).click();
  await expect(page.locator('.graph-connections')).toContainText('PB000001');
  await expect(page.locator('.graph-node.dimmed')).toHaveCount(0);
  await page.getByRole('button', { name: /^Evidence/ }).click();
  const dashboard = page.getByRole('region', { name: 'Review dashboard' });
  await dashboard.getByRole('button', { name: /^Node AI/ }).click();
  await dashboard.getByLabel('Filter queue items').fill('FA000002');
  await expect(dashboard.getByRole('status')).toContainText('No matching items');
  await dashboard.getByLabel('Filter queue items').fill('PB000002');
  await expect(dashboard.locator('.review-entry')).toHaveCount(1);
  await dashboard.locator('.review-entry').click();
  await expect(page.getByRole('region', { name: 'Human review' })).toContainText('Accepting claims is turned off');
});

test('The offline demo compares a local title edit and opens the original revision without recording a review', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 830 });
  await page.goto('./#/node/PB000002');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Load & open' }).click();
  await page.getByRole('button', { name: 'Revision details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Current downstream impact');
  await expect(dialog).toContainText('PB000001');
  await expect(dialog).not.toContainText('FA000002');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  const title = page.getByLabel('Title', { exact: true });
  await title.fill((await title.inputValue()) + ' (example)');
  await page.getByLabel('Revision note').fill('Offline comparison example');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  await expect(dialog.locator('ins')).toHaveText('(example)');
  await expect(dialog).not.toContainText('FA000002');
  await dialog.getByRole('button', { name: 'Back to editing' }).click();
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  await expect(dialog.locator('ins')).toHaveText('(example)');
  await expect(dialog.getByRole('status')).toHaveText('1 of 1 changed field');
  await dialog.getByRole('button', { name: 'Review history' }).click();
  await expect(dialog.getByText('0 attestations')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Read v1' }).click();
  await expect(page).toHaveURL(/#\/node\/PB000002\/v1$/);
  await page.getByRole('button', { name: 'View latest v2' }).click();
  await expect(page.getByRole('region', { name: 'Human review' })).toContainText('Accepting claims is turned off');
});
