import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function loadReference(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await expect(page.locator('.node-card')).toHaveCount(66);
}

test.describe('without the offline cache', () => {
  // A cached copy would answer the request that this test needs to fail.
  test.use({ serviceWorkers: 'block' });

  test('a screen that fails to load leaves a way to keep the data and carry on', async ({ page }) => {
    await page.route('**/assets/FieldGuide-*.js', route => route.abort());
    await loadReference(page);
    await page.goto('/#/node/PB000002');
    await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('PB000002');
    await page.getByRole('navigation').getByRole('button', { name: 'Field guide' }).click();
    await expect(page.getByRole('heading', { name: 'Human Vault stopped working' })).toBeVisible();

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download saved data' }).click();
    const saved = JSON.parse(await readFile(await (await downloading).path(), 'utf8'));
    expect(saved.nodes).toHaveLength(72);

    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
    await page.getByRole('button', { name: 'Reload Human Vault' }).click();
    await expect(page.locator('.node-card')).toHaveCount(66);
    await expect(page).toHaveURL(/\/$/);
  });
});

test('the author is told when the browser cannot keep a draft', async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('human-vault-private-draft') && !('allowDrafts' in window)) throw new DOMException('Full', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  });
  await page.goto('/');
  const warning = page.getByRole('alert').filter({ hasText: 'could not keep a copy of your node draft' });
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await expect(warning).toHaveCount(0);
  await page.getByLabel('Title', { exact: true }).fill('Notes the browser cannot store');
  await expect(warning).toBeVisible();
  // Parking a draft also relies on the refused write, so the warning follows the author to the next screen.
  await page.getByRole('button', { name: 'Park draft & add source' }).click();
  await expect(page.getByRole('button', { name: 'Return to node draft' })).toBeVisible();
  await expect(warning).toBeVisible();
  await page.getByRole('button', { name: 'Return to node draft' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Notes the browser cannot store');
  await expect(warning).toBeVisible();
  // It clears as soon as a write succeeds.
  await page.evaluate(() => Object.assign(window, { allowDrafts: true }));
  await page.getByLabel('Title', { exact: true }).fill('Notes the browser stored');
  await expect(warning).toHaveCount(0);
});

test('an unanswered recovery prompt never stops the next draft from being kept', async ({ page }) => {
  await loadReference(page);
  const note = page.getByLabel('Revision note');
  const edit = async (id: string, text: string) => {
    await page.goto(`/#/node/${id}`);
    await expect(page.getByRole('region', { name: 'Node reader' })).toContainText(id);
    await page.getByRole('button', { name: 'Edit latest revision' }).click();
    await note.fill(text);
  };
  const prompt = page.getByRole('status').filter({ hasText: 'Uncommitted private draft found' });
  await edit('PB000002', 'First unsaved note');
  await page.reload();
  await expect(prompt).toHaveCount(1);
  // The first draft waits while another record, and then the same record again, is edited.
  await edit('SA000001', 'Second unsaved note');
  await page.reload();
  await expect(prompt).toHaveCount(2);
  await edit('PB000002', 'Third unsaved note');
  await page.reload();
  await expect(prompt).toHaveCount(3);

  // Newest first. Restoring or discarding one leaves the others alone.
  await prompt.first().getByRole('button', { name: 'Restore private draft' }).click();
  await expect(note).toHaveValue('Third unsaved note');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await expect(prompt).toHaveCount(2);
  await page.reload();
  await expect(prompt).toHaveCount(2);
  await prompt.filter({ hasText: 'Boolean Logic' }).getByRole('button', { name: 'Discard' }).click();
  await expect(prompt).toHaveCount(1);
  await page.reload();
  await prompt.getByRole('button', { name: 'Compare & rebase onto v2' }).click();
  await expect(note).toHaveValue('First unsaved note');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Close node workbench' }).click();
  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(66);
  await expect(prompt).toHaveCount(0);
});

test('a draft kept by an earlier version of the app is still offered', async ({ page }) => {
  await loadReference(page);
  await page.goto('/#/node/PB000002');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByLabel('Revision note').fill('Kept under the old key');
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(name => name.startsWith('human-vault-private-draft:'))!;
    localStorage.setItem(key.split(':').slice(0, 2).join(':'), localStorage.getItem(key)!);
    localStorage.removeItem(key);
  });
  // Leave without letting the open editor write its own copy again.
  await page.reload();
  await page.getByRole('button', { name: 'Restore private draft' }).click();
  await expect(page.getByLabel('Revision note')).toHaveValue('Kept under the old key');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(name => name.startsWith('human-vault-private-draft')))).toEqual([]);
});

test('the first save asks the browser to protect the workspace, once', async ({ page }) => {
  await page.addInitScript(() => {
    const requests: number[] = [];
    Object.assign(window, { persistRequests: requests });
    navigator.storage.persist = async () => { requests.push(Date.now()); return false; };
  });
  const requests = () => page.evaluate(() => (window as unknown as { persistRequests: number[] }).persistRequests.length);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Load reference knowledge database' })).toBeVisible();
  expect(await requests()).toBe(0);
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await expect(page.locator('.node-card')).toHaveCount(66);
  expect(await requests()).toBe(1);
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  await page.getByLabel('Source title').fill('Second save');
  await page.getByLabel('Authors or responsible institution').fill('Test author');
  await page.getByLabel('Source URL').fill('https://example.org/second');
  await page.getByLabel('Precise locator').fill('Section 1');
  await page.getByRole('button', { name: 'Save source' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Source added' })).toBeVisible();
  expect(await requests()).toBe(1);
});

test('the content security policy blocks foreign code and data without breaking any screen', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', event => blocked.push(`${event.effectiveDirective} ${event.blockedURI}`));
  });
  const blocked = () => page.evaluate(() => (window as unknown as { blocked: string[] }).blocked);
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Player</p>' }));
  const elsewhere: string[] = [];
  await page.route('https://example.org/**', route => { elsewhere.push(route.request().url()); return route.fulfill({ body: '' }); });

  await loadReference(page);
  for (const name of [/^Glossary/, 'Sources', /^Evidence/, 'Field guide', /^Explore/]) {
    await page.getByRole('navigation').getByRole('button', { name }).click();
    await expect(page.locator('#main-content h1').first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await expect(page.locator('#main-content svg').first()).toBeVisible();
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('A record with a film');
  await page.locator('summary').filter({ hasText: /^Node media/ }).click();
  await page.getByRole('button', { name: 'Add media reference' }).click();
  expect(await blocked()).toEqual([]);

  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.name = 'player';
    frame.src = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
    document.body.append(frame);
  });
  await expect(page.frameLocator('iframe[name="player"]').getByText('Player')).toBeVisible();
  expect(await blocked()).toEqual([]);

  const ran = await page.evaluate(async () => {
    const inline = document.createElement('script');
    inline.textContent = 'window.inlineRan = true';
    const foreign = document.createElement('script');
    foreign.src = 'https://example.org/code.js';
    document.body.append(inline, foreign);
    const sent = await fetch('https://example.org/collect', { method: 'POST', body: 'private' }).then(() => true, () => false);
    return { inline: 'inlineRan' in window, sent };
  });
  expect(ran).toEqual({ inline: false, sent: false });
  expect(elsewhere).toEqual([]);
  await expect.poll(async () => (await blocked()).map(entry => entry.split(' ')[0]).sort()).toEqual(['connect-src', 'script-src-elem', 'script-src-elem']);
});
