import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Vault } from '../../src/model';

async function loadReference(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await expect(page.locator('.node-card')).toHaveCount(66);
}

test('Reviewers can work past the old cutoffs and return to the same search, sort and page', async ({ page }) => {
  await loadReference(page);
  await page.getByRole('button', { name: /^Evidence/ }).click();
  const dashboard = page.getByRole('region', { name: 'Review dashboard' });
  await expect(dashboard.getByRole('progressbar')).toHaveCount(3);
  await expect(dashboard.getByRole('status')).toHaveText(/343 items · 1513 tasks/);
  await dashboard.getByRole('button', { name: /^Glossary AI/ }).click();
  await dashboard.getByLabel('Sort queue').selectOption('title');
  await dashboard.getByLabel('Filter queue items').fill('G-00');
  const next = dashboard.getByRole('button', { name: 'Next page' });
  await next.click();
  await next.click();
  await expect(dashboard.getByRole('status')).toHaveText(/41–60 of 136 items · 139 tasks/);
  const first = dashboard.locator('.review-entry').first();
  const id = (await first.locator('.record-id').innerText()).trim();
  await first.click();
  await expect(page.getByLabel('Find a glossary term')).toHaveValue(id);
  await page.getByRole('button', { name: 'Return to curation queue' }).click();
  await expect(dashboard.getByLabel('Filter queue items')).toHaveValue('G-00');
  await expect(dashboard.getByLabel('Sort queue')).toHaveValue('title');
  await expect(first.locator('.record-id')).toHaveText(id);
  await dashboard.getByLabel('Filter queue items').press('Escape');
  await dashboard.getByRole('button', { name: /^Workspace audit/ }).click();
  for (let n = 1; n < 7; n++) await next.click();
  await expect(dashboard.getByRole('status')).toContainText('121–140 of 140 items');
  await expect(next).toBeDisabled();
  await expect(dashboard.locator('.review-diagnostic')).toHaveCount(20);
});

test('A narrow review dashboard can filter, clear and open a citation by DOI', async ({ page }) => {
  await loadReference(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: /^Evidence/ }).click();
  const dashboard = page.getByRole('region', { name: 'Review dashboard' });
  await dashboard.getByRole('button', { name: /^Source checks/ }).click();
  const filter = dashboard.getByLabel('Filter queue items');
  await filter.fill('no-results-expected');
  await expect(dashboard.getByRole('status')).toHaveText('No matching items');
  await dashboard.getByRole('button', { name: 'Clear search' }).click();
  await expect(dashboard.getByRole('status')).toContainText('128 items');
  await filter.fill('10.1038/srep00664');
  await expect(dashboard.locator('.review-entry')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await dashboard.locator('.review-entry').click();
  await expect(page.getByLabel('Find a source')).toHaveValue('src-bergfjord-nettle-2012');
  await page.getByRole('button', { name: 'Return to curation queue' }).click();
  await expect(filter).toHaveValue('10.1038/srep00664');
});

test('Graph jump, arrow navigation and filtering keep keyboard focus and selection distinct', async ({ page }) => {
  await loadReference(page);
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  const frame = page.locator('.graph-viewport');
  const cards = frame.locator('.graph-node');
  const jump = page.getByLabel('Jump to node');
  await page.getByRole('button', { name: 'Fit graph' }).click();
  await jump.selectOption('PB000002');
  const card = frame.getByRole('button', { name: /^PB000002 / });
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await expect(frame.locator('[tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('End');
  await expect(cards.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(cards.first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(cards.first()).not.toBeFocused();
  await expect(frame.locator('.graph-node:focus')).toHaveCount(1);
  await jump.selectOption('PB000002');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('PB000002 · v1');
  await page.getByLabel('Search nodes').fill('PA000001');
  await expect(cards).toHaveCount(1);
  await expect(frame.locator('.dimmed')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show selected node' }).click();
  await expect(cards).toHaveCount(66);
  await page.getByRole('button', { name: 'Center selected node' }).click();
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
});

test('The direct connections view fits on mobile and preserves the saved layout across reload', async ({ page }) => {
  await loadReference(page);
  const graph = page.getByRole('button', { name: 'Graph', exact: true });
  await graph.click();
  // The pack ships with saved positions. Establish the automatic layout before moving a card.
  const reset = page.getByRole('button', { name: 'Reset graph layout' });
  await reset.click();
  await expect(reset).toHaveCount(0);
  const card = page.locator('.graph-viewport').getByRole('button', { name: /^PB000002 / });
  await page.getByLabel('Jump to node').selectOption('PB000002');
  const left = () => card.evaluate(el => parseFloat(el.style.left));
  const original = await left();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(left).toBe(original + 16);
  await page.keyboard.press('Enter');
  await page.setViewportSize({ width: 320, height: 830 });
  await page.getByRole('button', { name: 'Focus connections' }).click();
  await expect(page.locator('.graph-node')).toHaveCount(5);
  await expect(page.locator('.graph-connections button')).toHaveCount(4);
  await expect.poll(() => page.locator('.graph-viewport').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByLabel('Prereqs', { exact: true }).uncheck();
  await expect(page.locator('.graph-node')).toHaveCount(1);
  await page.getByLabel('Prereqs', { exact: true }).check();
  await page.getByRole('button', { name: 'Show full graph' }).click();
  await expect(page.locator('.graph-node')).toHaveCount(66);
  expect(await left()).toBe(original + 16);
  await page.reload();
  await graph.click();
  expect(await left()).toBe(original + 16);
  await reset.click();
  await expect.poll(left).toBe(original);
});

test('A graph connection follows its pinned revision after a rename', async ({ page }) => {
  const { vault }: { vault: Vault } = JSON.parse(await readFile('data/human-vault-knowledge-base.json', 'utf8'));
  const base = vault.nodes.find(node => node.id === 'PB000001')!;
  const child = vault.nodes.find(node => node.id === 'PB000002')!;
  child.dependencies[0].version = 1;
  vault.nodes.push({ ...structuredClone(base), revisionId: 'test-graph-v2', version: 2, title: 'Later title' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'graph.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'human-vault-backup', backupVersion: 2, vault })),
  });
  await page.getByRole('button', { name: 'Import these records' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await page.locator('.graph-viewport').getByRole('button', { name: /^PB000002 / }).click();
  await page.locator('.graph-connections summary').click();
  const pin = page.getByRole('button', { name: /pinned to PB000001 v1/ });
  await expect(pin).toContainText(base.title);
  await pin.click();
  await expect(page.getByLabel('Read revision')).toHaveValue(base.revisionId);
  await expect(page.locator('.graph-selection')).toContainText('Later title');
});
