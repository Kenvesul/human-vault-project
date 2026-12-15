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
