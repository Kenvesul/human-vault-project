import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('Reviewers can inspect citations, keep unsaved notes and cancel an identity change', async ({ page }) => {
  await page.goto('/#/node/PB000002');
  await page.getByRole('button', { name: 'Load & open' }).click();
  const review = page.getByRole('region', { name: 'Human review' });
  const saved = page.locator('.save-status');
  await review.getByLabel('Reviewer name').fill('Test Reviewer');
  await review.getByLabel('ORCID iD (optional)').fill('0000-0002-1825-0097');
  await expect(saved).toHaveText('Unsaved changes');
  await review.getByRole('button', { name: 'Save reviewer profile' }).click();
  await expect(saved).toHaveText('Saved locally');
  await review.locator('summary').click();
  const first = review.locator('.review-item').first();
  await expect(first.getByRole('link').first()).toHaveAttribute('href', /^https?:\/\//);
  await expect(first.getByRole('link').first()).toHaveAttribute('target', '_blank');
  await expect(first).toContainText('citation not yet checked by a person');
  await first.getByRole('checkbox').check();
  const note = first.getByLabel('What you checked for Summary');
  await note.fill('Test comparison with source, page 6');
  await expect(saved).toHaveText('Unsaved changes');

  for (const button of ['Edit latest revision', 'Close node workbench', 'Record attestation for v1']) {
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByRole('button', { name: button }).click();
    await expect(note).toHaveValue('Test comparison with source, page 6');
  }
  const accept = review.getByRole('button', { name: 'Record acceptance of 1 claim' });
  await expect(accept).toBeEnabled();
  await review.getByRole('button', { name: 'Change reviewer' }).click();
  await review.getByLabel('Reviewer name').fill('Different Reviewer');
  await expect(accept).toBeDisabled();
  await review.getByRole('button', { name: 'Cancel' }).click();
  await expect(accept).toBeEnabled();
  await accept.click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await expect(page.getByText(/Human acceptance by Test Reviewer/)).toBeVisible();
  await expect(saved).toHaveText('Saved locally');

  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.locator('summary').filter({ hasText: /FAIR Publication Export/ }).click();
  const privateNotes = page.getByLabel('Include source notes & change notes');
  await privateNotes.check();
  await page.getByLabel('Redact personal names & ORCID iDs').check();
  await expect(privateNotes).toBeDisabled();
  await expect(privateNotes).not.toBeChecked();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download publication package' }).click();
  const json = await readFile(await (await download).path(), 'utf8');
  expect(JSON.parse(json).privacy.includePrivateNotes).toBe(false);
  expect(json).not.toMatch(/Test Reviewer|0000-0002-1825-0097/);
});

test('One reviewer profile covers the glossary and unsaved review notes survive cancelled navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load reference knowledge database' }).click();
  await expect(page.locator('.node-card')).toHaveCount(65);
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await expect(page.getByLabel('Reviewer name')).toHaveCount(1);
  await page.getByLabel('Reviewer name').fill('Glossary Reviewer');
  await page.getByRole('button', { name: 'Save reviewer profile' }).click();
  await expect(page.getByRole('button', { name: 'Change reviewer' })).toHaveCount(1);
  await page.getByLabel('Find a glossary term').fill('G-00003');
  const note = page.getByLabel('What you checked for the definition of G-00003');
  await note.fill('Test source and definition comparison');
  await expect(page.locator('.save-status')).toHaveText('Unsaved changes');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: /^Sources/ }).click();
  await expect(note).toHaveValue('Test source and definition comparison');
  await page.getByRole('button', { name: 'Accept definition' }).click();
  await expect(page.getByText(/Accepted the definition of/)).toBeVisible();
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  const attribution = page.getByText('Accepted by Glossary Reviewer', { exact: true }).filter({ visible: true });
  await expect(attribution).toHaveCount(1);
  await page.locator('summary').filter({ hasText: 'Immutable history' }).click();
  await expect(attribution).toHaveCount(2);
});
