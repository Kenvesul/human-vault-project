import { expect, test, type Page } from '@playwright/test';
import { revisionWorkspace } from '../fixtures/revision-workspace';

async function openComparison(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'revisions.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(revisionWorkspace())),
  });
  await page.getByRole('button', { name: 'Import these records' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await page.locator('.node-card').filter({ hasText: 'PA000002' }).click();
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  return page.getByRole('dialog', { name: 'Compare revisions' });
}

test('Comparing nonadjacent revisions highlights both texts while keeping the reader and URL unchanged', async ({ page }) => {
  const dialog = await openComparison(page);
  const url = page.url();
  await expect(dialog.getByLabel('Earlier revision')).toHaveValue('2');
  await expect(dialog.getByLabel('Later revision')).toHaveValue('3');
  await dialog.getByLabel('Earlier revision').selectOption('1');
  await dialog.getByLabel('Filter changes by section').selectOption('Summary & provenance');
  await expect(dialog.locator('del')).toHaveText('paper');
  await expect(dialog.locator('ins')).toContainText(['digital', 'and location']);
  await dialog.getByLabel('Search changes').fill('nonexistent');
  await expect(dialog.getByRole('status')).toContainText('0 of');
  await dialog.getByRole('button', { name: 'Clear filters' }).click();
  await expect(dialog.getByText('Waiting for a field assessment')).toBeVisible();
  await dialog.getByLabel('Later revision').selectOption('2');
  await expect(dialog.getByRole('status')).toHaveText('1 of 1 changed field');
  await expect(page).toHaveURL(url);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Compare revisions' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('PA000002 · v3');
});

test('Dependency impact separates current followers, fixed links, improvements and exact older targets', async ({ page }) => {
  const dialog = await openComparison(page);
  await dialog.getByRole('button', { name: 'Dependency impact' }).click();
  await expect(dialog.locator('.revision-totals strong')).toHaveText(['2', '1', '1']);
  await expect(dialog.getByText('2 links away · via PA000003 v1')).toBeVisible();
  await expect(dialog.getByText('Pinned to PA000002 v1')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Notebook improvements/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Updated notebook/ })).toContainText('Follows latest');
  await dialog.getByRole('button', { name: /Field notebook/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/#\/node\/PA000001\/v1$/);
  await expect(page.getByRole('region', { name: 'Node reader' })).toContainText('Field notebook');
});

test('The review timeline shows an attestation only on the reviewed revision and opens the requested version', async ({ page }) => {
  const dialog = await openComparison(page);
  await dialog.getByRole('button', { name: 'Review history' }).click();
  const versions = dialog.locator('.revision-timeline ol > li');
  await expect(versions).toHaveCount(3);
  await expect(versions.nth(0)).toContainText('0 attestations');
  await expect(versions.nth(1)).toContainText('Changes requested');
  await expect(versions.nth(1)).toContainText('Identify the notebook edition.');
  await expect(versions.nth(2)).toContainText('0 attestations');
  await versions.nth(1).getByRole('button', { name: 'Read v2' }).click();
  await expect(page).toHaveURL(/#\/node\/PA000002\/v2$/);
  await expect(page.getByText('Local evidence · 1 attestation')).toBeVisible();
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  await expect(dialog.getByLabel('Earlier revision')).toHaveValue('1');
  await expect(dialog.getByLabel('Later revision')).toHaveValue('2');
  await dialog.getByRole('button', { name: 'Read v1' }).click();
  await expect(page).toHaveURL(/#\/node\/PA000002\/v1$/);
});

test('All revision views fit narrow screens and the browser restores focus on close', async ({ page }) => {
  const dialog = await openComparison(page);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ['Changes', 'Dependency impact', 'Review history']) {
      await dialog.getByRole('button', { name, exact: true }).click();
      await expect(dialog.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
      const overflow = await dialog.evaluate(el => {
        const body = el.querySelector('.revision-scroll')!;
        return Math.max(el.scrollWidth - el.clientWidth, body.scrollWidth - body.clientWidth);
      });
      expect(overflow).toBeLessThanOrEqual(1);
    }
  }
  await dialog.getByRole('button', { name: 'Close revision details' }).click();
  await expect(page.getByRole('button', { name: 'Compare revisions' })).toBeFocused();
});

test('Single-version details preserve unsaved reviewer notes and then show the recorded acceptance', async ({ page }) => {
  await page.goto('/#/node/PB000002');
  await page.getByRole('button', { name: 'Load & open' }).click();
  const review = page.getByRole('region', { name: 'Human review' });
  await review.getByLabel('Reviewer name').fill('Test reviewer');
  await review.getByRole('button', { name: 'Save reviewer profile' }).click();
  await review.locator('summary').click();
  await review.getByRole('checkbox').first().check();
  const note = review.getByLabel('What you checked for Summary');
  await note.fill('Fixture for review navigation');
  await page.getByRole('button', { name: 'Revision details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Changes' })).toHaveCount(0);
  await expect(dialog).toContainText('One revision saved');
  page.once('dialog', prompt => prompt.dismiss());
  await dialog.getByRole('button', { name: /PB000001/ }).click();
  await expect(note).toHaveValue('Fixture for review navigation');
  await review.getByRole('button', { name: 'Record acceptance of 1 claim' }).click();
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  await dialog.getByRole('button', { name: 'Review history' }).click();
  await expect(dialog.getByText('1 new claim acceptance')).toBeVisible();
  await dialog.getByText('Accepted claims and reviewers').click();
  await expect(dialog.locator('.revision-timeline ul')).toContainText('Summary · Test reviewer');
});

test('Preview uses the latest saved version even from a historical reader and keeps the editor open', async ({ page }) => {
  const dialog = await openComparison(page);
  await dialog.getByRole('button', { name: 'Read v2' }).click();
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  const preview = page.getByRole('button', { name: 'Preview changes' });
  const draft = page.getByRole('dialog', { name: 'Preview changes' });
  await preview.click();
  await expect(draft).toContainText('Saved v3 → Unsaved v4');
  await expect(draft).toContainText('No content changes');
  await draft.getByText('See affected records').click();
  await expect(draft).toContainText('2 active records follow the latest version');
  await expect(draft).toContainText('Via PA000003 v1');
  await expect(draft).toContainText('Stays pinned to v1');
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  const title = page.getByLabel('Title', { exact: true });
  await title.fill('Record weekly field observations');
  await page.getByLabel('Revision note').fill('Changed the reporting interval');
  await page.setViewportSize({ width: 320, height: 800 });
  await preview.click();
  await expect(draft).toContainText('Changed the reporting interval');
  await expect(draft.locator('del')).toHaveText('daily');
  await expect(draft.locator('ins')).toHaveText('weekly');
  await expect(draft.getByRole('button', { name: /Save/ })).toHaveCount(0);
  const body = draft.getByRole('region', { name: 'Draft comparison' });
  expect(await body.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await draft.getByRole('button', { name: 'Back to editing' }).click();
  await expect(title).toHaveValue('Record weekly field observations');
  await expect(page.locator('.save-status')).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(4);
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  await expect(dialog.locator('del')).toHaveText('daily');
  await expect(dialog.locator('ins')).toHaveText('weekly');
});

test('A restored private draft previews the same renewed review requirement as its saved revision', async ({ page }) => {
  await page.goto('/#/node/PB000002');
  await page.getByRole('button', { name: 'Load & open' }).click();
  const review = page.getByRole('region', { name: 'Human review' });
  await review.getByLabel('Reviewer name').fill('Fixture reviewer');
  await review.getByRole('button', { name: 'Save reviewer profile' }).click();
  await review.locator('summary').click();
  await review.getByRole('checkbox').first().check();
  await review.getByLabel('What you checked for Summary').fill('Fixture for a new decision');
  await review.getByRole('button', { name: 'Record acceptance of 1 claim' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByRole('textbox', { name: 'Summary text', exact: true }).fill('Changed test wording');
  await page.getByLabel('Revision note').fill('Test of private recovery');
  const preview = page.getByRole('button', { name: 'Preview changes' });
  await preview.click();
  await expect(page.locator('.draft-renewals')).toContainText('Summary');
  await page.reload();
  await page.getByRole('button', { name: 'Restore private draft' }).click();
  await preview.click();
  await expect(page.getByRole('dialog')).toContainText('Saved v2 → Unsaved v3');
  await expect(page.locator('.draft-renewals')).toContainText('1 claim needs renewed review');
  await expect(page.locator('.draft-renewals')).toContainText('Summary');
  await page.getByRole('button', { name: 'Back to editing' }).click();
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await page.getByRole('button', { name: 'Compare revisions' }).click();
  await page.getByRole('button', { name: 'Review history' }).click();
  await expect(page.locator('.revision-timeline ol > li').first()).toContainText('Renewed acceptance needed for Summary');
});
