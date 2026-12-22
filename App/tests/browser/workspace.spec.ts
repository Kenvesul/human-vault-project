import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

async function openWorkspace(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Build on what we know.' })).toBeVisible();
}

async function createDraft(page: Page, title = 'Recorded material observation') {
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Author', { exact: true }).fill('Test contributor');
  await page.getByRole('checkbox', { name: 'Materials', exact: true }).check();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toBeVisible();
}

test('drafts survive reload and edits preserve readable history', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openWorkspace(page);
  await createDraft(page);
  await expect(page.getByRole('region', { name: 'Node reader' }).getByText('Draft', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Revised material observation');
  await page.getByLabel('Revision note').fill('Clarified the title; no procedural claim added.');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  const originalRevision = await page.getByLabel('Read revision').locator('option').nth(1).getAttribute('value');
  await page.getByLabel('Read revision').selectOption(originalRevision!);
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Recorded material observation', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Revised material observation/ }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('sources and glossary proposals are durable and usable in an authored node', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  await page.getByLabel('Source title').fill('FAIR Guiding Principles');
  await page.getByLabel('Authors or responsible institution').fill('Wilkinson et al.');
  await page.getByLabel('Source URL').fill('https://www.nature.com/articles/sdata201618');
  await page.getByLabel('Precise locator').fill('Box 2');
  await page.getByLabel('Reuse status').selectOption('reference-only');
  await page.getByRole('button', { name: 'Save source', exact: true }).click();
  await expect(page.getByRole('link', { name: 'FAIR Guiding Principles', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await page.getByRole('button', { name: 'Propose term' }).click();
  await page.getByLabel('Term name').fill('Observation record');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Concept');
  await page.getByLabel('Aliases (one per line)').fill('Field note\nSample record');
  await page.getByRole('button', { name: 'Save glossary revision' }).click();
  await expect(page.getByRole('heading', { name: 'Observation record', exact: true })).toBeVisible();
  await page.reload();
  await createDraft(page);
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByText('Inputs, outputs, and tools', { exact: true }).click();
  await page.getByRole('button', { name: 'Add output', exact: true }).click();
  await page.getByRole('combobox', { name: 'Glossary item', exact: true }).selectOption('G-00001');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toBeVisible();
});

test('backup restores all revisions into a separate browser workspace', async ({ page, browser }) => {
  await openWorkspace(page); await createDraft(page, 'Portable record');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.getByLabel('Revision note').fill('A second preserved revision');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await page.getByRole('button', { name: 'Back up / import' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const download = await downloadPromise;
  const archivePath = await download.path();
  expect(archivePath).toBeTruthy();
  const archive = JSON.parse(await readFile(archivePath!, 'utf8'));
  expect(archive.vault.nodes).toHaveLength(2);
  expect(archive.validation.errorCount).toBe(0);
  const context = await browser.newContext();
  const restored = await context.newPage();
  await restored.goto(new URL('/', page.url()).href);
  await restored.getByRole('button', { name: 'Back up / import' }).click();
  await restored.getByLabel('Choose JSON archive').setInputFiles(archivePath!);
  await expect(restored.getByText('Import preview', { exact: true })).toBeVisible();
  await restored.getByRole('button', { name: 'Import these records' }).click();
  await restored.getByRole('button', { name: 'Close backup dialog' }).click();
  await restored.getByRole('button', { name: /Portable record/ }).click();
  await expect(restored.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await context.close();
});

test('legacy imports migrate identifiers and never inherit verified labels', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles(path.resolve('tests/fixtures/legacy-demo.json'));
  await expect(page.getByText('Legacy migration', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Import these records' }).click();
  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await expect(page.locator('.node-card')).toHaveCount(5);
  await expect(page.locator('.node-card .record-id').first()).toHaveText('PA000001');
  await expect(page.locator('.node-card .badge.draft')).toHaveCount(5);
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await expect(page.locator('.graph-node')).toHaveCount(5);
  await page.getByLabel('Search nodes').fill('Copper');
  await expect(page.locator('.graph-node')).toHaveCount(1);
  await expect(page.locator('.graph-edges > path')).toHaveCount(0);
});

test('invalid import leaves the workspace untouched and dialog supports Escape', async ({ page }) => {
  await openWorkspace(page); await createDraft(page);
  await page.getByRole('button', { name: 'Back up / import' }).click();
  await page.getByLabel('Choose JSON archive').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{invalid}') });
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import these records' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.node-card')).toHaveCount(1);
});

test('production shell reloads and saves offline', async ({ page, context }) => {
  await openWorkspace(page); await createDraft(page, 'Offline record');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: /Offline record/ })).toBeVisible();
  await createDraft(page, 'Created without a connection');
  await page.reload();
  await expect(page.getByRole('button', { name: /Created without a connection/ })).toBeVisible();
  await context.setOffline(false);
});

test('narrow viewport supports authoring without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspace(page); await createDraft(page, 'Mobile draft');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'artifacts/mobile.png', fullPage: true });
});

test('a second tab cannot silently overwrite a newer saved workspace', async ({ page, context }) => {
  await openWorkspace(page);
  const other = await context.newPage(); await openWorkspace(other);
  await other.getByRole('button', { name: 'New node', exact: true }).click();
  await other.getByLabel('Title', { exact: true }).fill('Stale draft');
  await other.getByLabel('Author', { exact: true }).fill('Second contributor');
  await createDraft(page, 'Saved in first tab');
  await expect(other.getByRole('button', { name: 'Load latest workspace' })).toBeVisible();
  await other.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(other.getByText(/workspace changed in another tab/).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Saved in first tab/ })).toBeVisible();
});

test('desktop overview renders without runtime errors', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  await page.screenshot({ path: 'artifacts/desktop.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});


test('unsaved forms require a deliberate navigation decision', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Keep this unsaved draft');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Keep this unsaved draft');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add source', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  await page.getByLabel('Source title').fill('Keep this unsaved citation');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await expect(page.getByLabel('Source title')).toHaveValue('Keep this unsaved citation');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: /^Glossary/ }).click();
  await expect(page.getByRole('button', { name: 'Propose term' })).toBeVisible();
});

test('branch identifiers allocate correctly and archives retain all revisions', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'New node', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Branch-specific draft');
  await page.getByLabel('Author', { exact: true }).fill('Human contributor');
  await page.getByRole('combobox', { name: 'Knowledge branch', exact: true }).selectOption('M');
  await page.getByRole('combobox', { name: 'Sub-block', exact: true }).selectOption('Z');
  await expect(page.getByLabel('Node identifier', { exact: true })).toHaveValue('MZ000001');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.getByRole('button', { name: 'Archive node', exact: true }).click();
  await expect(page.locator('.node-card')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Archived', exact: true }).check();
  await expect(page.locator('.node-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Restore node', exact: true }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('.node-card .record-id')).toHaveText('MZ000001');
});

test('form dependency editing rejects cycles and preserves saved versions', async ({ page }) => {
  await openWorkspace(page); await createDraft(page, 'Prerequisite A'); await createDraft(page, 'Dependent B');
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.locator('summary').filter({ hasText: /^Dependencies/ }).click();
  await page.getByRole('button', { name: 'Add dependency', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target node', exact: true }).selectOption('PA000001');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await page.locator('.node-card').filter({ hasText: 'Prerequisite A' }).click();
  await page.getByRole('button', { name: 'Edit latest revision' }).click();
  await page.locator('summary').filter({ hasText: /^Dependencies/ }).click();
  await page.getByRole('button', { name: 'Add dependency', exact: true }).click();
  await page.getByRole('combobox', { name: 'Target node', exact: true }).selectOption('PA000002');
  await page.getByRole('button', { name: 'Save new revision' }).click();
  await expect(page.getByRole('region', { name: 'Node editor' })).toBeVisible();
  await expect(page.getByText(/cycle/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(1);
});

test('bundled knowledge database loads cleanly with chain BOM and AI acceptance workflow', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: /Load reference knowledge database/ }).click();
  await expect(page.locator('.node-card')).toHaveCount(66);
  await page.locator('.node-card').filter({ hasText: 'Solar Water Disinfection (SODIS)' }).click();
  await expect(page.getByRole('region', { name: 'Node reader' })).toBeVisible();
  await page.locator('summary').filter({ hasText: /Build sequence, dependents & full bill of materials/ }).click();
  await expect(page.getByText('Ordered prerequisite build chain')).toBeVisible();
  await expect(page.getByText('Full-chain bill of materials & tools')).toBeVisible();
  const review = page.getByRole('region', { name: 'Human review' });
  await review.getByLabel('Reviewer name').fill('Dr. Test Curator');
  await review.getByLabel('ORCID iD (optional)').fill('0000-0002-1825-0097');
  await review.getByRole('button', { name: 'Save reviewer profile' }).click();
  await expect(review.getByText('Reviewing as Dr. Test Curator (ORCID 0000-0002-1825-0097)')).toBeVisible();
  await review.locator('summary').filter({ hasText: /Review claims one at a time/ }).click();
  await review.getByRole('checkbox', { name: 'Summary', exact: true }).check();
  await review.getByLabel('What you checked for Summary').fill('Eawag SODIS manual, section 3');
  await review.getByRole('button', { name: 'Record acceptance of 1 claim' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await expect(page.getByText('Accepted by Dr. Test Curator').first()).toBeVisible();
  await expect(page.getByText(/Human acceptance by Dr\. Test Curator \(ORCID 0000-0002-1825-0097\) · Summary \(low confidence\): checked Eawag SODIS manual, section 3/)).toBeVisible();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await expect(page.locator('.graph-node')).toHaveCount(66);
});

test('import conflicts identify affected nodes, link directly to workspace, compare diffs, and adopt new versions', async ({ page }) => {
  await openWorkspace(page);
  await createDraft(page, 'Local Hearth Design');

  await page.getByRole('button', { name: 'Back up / import' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  const backup = JSON.parse(await readFile(downloadPath!, 'utf8'));

  const modified = structuredClone(backup);
  modified.vault.nodes[0].title = 'Proposed Improved Hearth Design';
  modified.vault.nodes[0].changeNote = 'Improved air intake draft note';
  modified.vault.nodes.push({
    ...structuredClone(backup.vault.nodes[0]),
    id: 'PA000002',
    revisionId: crypto.randomUUID(),
    version: 1,
    title: 'Kiln Airflow Check',
    changeNote: 'Added downstream airflow check node',
  });

  await page.getByLabel('Choose JSON archive').setInputFiles({
    name: 'conflicting-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(modified)),
  });

  const resolver = page.getByRole('region', { name: 'Import conflict resolver' });
  await expect(resolver).toBeVisible();
  await expect(resolver.getByText(/PA000001 · Local Hearth Design/)).toBeVisible();
  await expect(resolver.getByText('Proposed Improved Hearth Design')).toBeVisible();

  await resolver.getByRole('button', { name: /Open PA000001 in workspace/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Local Hearth Design', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Return to import conflicts' })).toBeVisible();

  await page.getByRole('button', { name: 'Return to import conflicts' }).click();
  const resumedResolver = page.getByRole('region', { name: 'Import conflict resolver' });
  await expect(resumedResolver).toBeVisible();
  await resumedResolver.getByRole('radio', { name: /Accept proposed as v2/ }).click();
  await resumedResolver.getByRole('button', { name: 'Apply resolutions & import' }).click();

  await page.getByRole('button', { name: 'Close backup dialog' }).click();
  await expect(page.locator('.node-card')).toHaveCount(2);
  await page.locator('.node-card').filter({ hasText: 'PA000001' }).click();
  await expect(page.getByLabel('Read revision').locator('option')).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Node reader' }).getByRole('heading', { name: 'Proposed Improved Hearth Design', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.locator('.node-card')).toHaveCount(2);
});
