import { expect, test } from '@playwright/test';

test('Branch previews leave the workspace empty until a chosen node is loaded', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Computing 7 nodes' }).click();
  await expect(page.locator('.preview-row')).toHaveCount(7);
  await page.getByLabel('Search nodes').fill('gates binary');
  await expect(page.locator('.preview-row')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Browse by branch' })).toBeVisible();
  await page.getByLabel('Search nodes').fill('gates computing');
  await page.getByRole('button', { name: /SA000001.*Load & open/ }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader).toBeFocused();
  await expect(reader.getByRole('heading', { name: /Boolean Logic Gates/ })).toBeVisible();
  await expect(page.locator('.node-card')).toHaveCount(65);
  await reader.getByRole('button', { name: 'Close node workbench' }).click();
  await expect(page.locator('.node-card').filter({ hasText: 'SA000001' })).toBeFocused();
  await page.getByLabel('Search nodes').fill('computing gates');
  await expect(page.locator('.node-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.getByLabel('Sort order').selectOption('id');
  const ids = await page.locator('.node-card .record-id').allTextContents();
  expect(ids).toEqual([...ids].sort());
});

test('Fit graph keeps the entire collection in the viewport on desktop and mobile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  const frame = page.locator('.graph-viewport');
  await expect(frame.locator('.graph-node')).toHaveCount(65);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    await page.getByRole('button', { name: 'Fit graph' }).click();
    await expect.poll(() => frame.evaluate(el =>
      Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight),
    )).toBeLessThanOrEqual(1);
    await expect(frame.locator('.graph-node').last()).toBeInViewport();
  }
});

test('Looking around after reload preserves private draft recovery', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Unsubmitted notes');
  await page.getByRole('button', { name: 'Park draft & add source' }).click();
  await expect(page.getByRole('button', { name: 'Return to node draft' })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Uncommitted private draft found/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Field guide' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Restore private draft' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Unsubmitted notes');
});

test('Shared node links open the record, and Back and Forward follow the open record', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/node/SA000001');
  await expect(page.getByRole('status').filter({ hasText: 'This link opens' })).toContainText('Boolean Logic Gates');
  await expect(page.locator('.node-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Load & open' }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader.getByRole('heading', { name: /Boolean Logic Gates/ })).toBeVisible();
  await expect(page).toHaveURL(/#\/node\/SA000001$/);

  await page.locator('.node-card').filter({ hasText: 'PB000002' }).click();
  await expect(reader.getByRole('heading', { name: /Cordage/ })).toBeVisible();
  await expect(page).toHaveURL(/#\/node\/PB000002$/);
  await reader.getByRole('button', { name: 'Copy link' }).click();
  await expect(reader.getByRole('button', { name: 'Link copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http:\/\/127\.0\.0\.1:4173\/#\/node\/PB000002$/);

  await page.goBack();
  await expect(reader.getByRole('heading', { name: /Boolean Logic Gates/ })).toBeVisible();
  await page.goForward();
  await expect(reader.getByRole('heading', { name: /Cordage/ })).toBeVisible();
  await reader.getByRole('button', { name: 'Close node workbench' }).click();
  await expect(reader).toHaveCount(0);
  await expect(page).toHaveURL('http://127.0.0.1:4173/');
  await page.goBack();
  await expect(reader.getByRole('heading', { name: /Cordage/ })).toBeVisible();

  // A link to a record that does not exist says so instead of failing silently.
  await page.goto('/#/node/PZ999999');
  await expect(page.getByRole('alert')).toContainText('No record PZ999999');
});

test('First-time visitors get a dismissable introduction with links to start from', async ({ page }) => {
  await page.goto('/');
  const intro = page.getByRole('region', { name: 'What is Human Vault?' });
  await expect(intro).toContainText('evidence tier');
  await expect(intro.getByRole('link')).toHaveCount(3);
  await intro.getByRole('link', { name: /PD000002/ }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader.getByRole('heading', { name: /Ceramic Forming/ })).toBeVisible();
  await expect(page).toHaveURL(/#\/node\/PD000002$/);
  await reader.getByRole('button', { name: 'Close node workbench' }).click();
  await intro.getByRole('button', { name: 'Dismiss introduction' }).click();
  await expect(intro).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(65);
  await expect(intro).toHaveCount(0);
});

test('A link to a moved record opens it at its new ID, while a versioned link keeps the old version', async ({ page }) => {
  await page.goto('/#/node/EA000002');
  await expect(page.getByRole('status').filter({ hasText: 'has moved to' })).toContainText('EA000002 has moved to FD000003');
  await expect(page).toHaveURL(/#\/node\/FD000003$/);
  await page.getByRole('button', { name: 'Load & open' }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader.getByRole('heading', { name: /Thermosiphon/ })).toBeVisible();
  await expect(reader).toContainText('FD000003');
  await expect(page.locator('.node-card').filter({ hasText: 'EA000002' })).toHaveCount(0);

  // A citation of an exact version of the old ID still opens that version.
  await page.goto('/#/node/EA000002/v1');
  await expect(reader).toContainText('EA000002 · v1');
  await expect(reader).toContainText('viewing historical revision; latest is v2');
});

test('The reader lists international standards before the national source they parallel', async ({ page }) => {
  await page.goto('/#/node/ME000002');
  await page.getByRole('button', { name: 'Load & open' }).click();
  const reader = page.getByRole('region', { name: 'Node reader' });
  await expect(reader.getByRole('heading', { name: /Precision Metrology/ })).toBeVisible();
  const sources = reader.locator('details').filter({ has: page.locator('summary', { hasText: 'Cited sources' }) });
  await expect(sources.locator('summary')).toContainText('6 international standards');
  await sources.locator('summary').click();
  const headings = await sources.locator('h4, h5').allTextContents();
  const iso = headings.findIndex(text => text.startsWith('ISO 3611:2023'));
  const army = headings.findIndex(text => text.startsWith('TM 9-243'));
  expect(iso).toBeGreaterThan(-1);
  expect(army).toBeGreaterThan(iso);
  await expect(sources).toContainText('No claim cites them yet');
  await expect(sources).toContainText('Counterpart of: TM 9-243');
});
