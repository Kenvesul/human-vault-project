import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareWithCrossref,
  compareWithOpenLibrary,
  extractDoi,
  extractIsbn,
  isbnChecksumValid,
  parseArgs,
  renderReport,
  reportFileName,
} from '../scripts/check-sources.mjs';

// Trimmed Crossref records, as returned on 2026-12-16.
const vanPeer = {
  title: ['A Mechanical Framework of Conchoidal Flaking and Its Place in Lithic Systematics'],
  'container-title': ['Journal of Paleolithic Archaeology'],
  author: [{ given: 'Philip', family: 'Van Peer' }],
  issued: { 'date-parts': [[2021, 4, 16]] },
};
const stepanov = {
  title: ['Assessing the Quality of Iron Ores for Bloomery Smelting: Laboratory Experiments'],
  'container-title': ['Minerals'],
  author: [
    { given: 'Ivan', family: 'Stepanov' },
    { given: 'Konstantin', family: 'Borodianskiy' },
    { given: 'Adi', family: 'Eliyahu-Behar' },
  ],
  issued: { 'date-parts': [[2019, 12, 29]] },
  'published-print': { 'date-parts': [[2020, 1]] },
};

test('extracts DOIs and ISBNs from URLs and locators', () => {
  assert.equal(extractDoi({ url: 'https://doi.org/10.3390/min10010033', locator: '' }), '10.3390/min10010033');
  assert.equal(extractDoi({ url: 'https://example.org', locator: 'DOI: 10.1007/s41982-021-00086-5 (2021)' }), '10.1007/s41982-021-00086-5');
  assert.equal(extractDoi({ url: 'https://onlinelibrary.wiley.com/doi/x', locator: ' https://doi.org/10.1111/arcm.12604' }), '10.1111/arcm.12604');
  assert.equal(extractDoi({ url: 'https://www.fao.org/x.htm', locator: 'FAO Forestry Paper 41' }), null);
  assert.equal(extractIsbn({ locator: 'ISBN 978-0-9602822-2-7 (Taraxacum, 1981)' }), '9780960282227');
  assert.equal(extractIsbn({ locator: 'ISBN 0-9602822-2-X' }), '096028222X');
  assert.ok(isbnChecksumValid('9780960282227'));
  assert.ok(isbnChecksumValid('096028222X'));
  assert.ok(!isbnChecksumValid('9780960282228'));
});

test('flags the placeholder author and wrong journal found in the December 2026 review', () => {
  const draft = {
    title: 'A Mechanical Framework of Conchoidal Flaking and Its Place in Lithic Systematics',
    authors: 'Archaeological and Anthropological Sciences Contributors',
    locator: 'DOI: 10.1007/s12520-021-01332-y (2021)',
  };
  const issues = compareWithCrossref(draft, vanPeer);
  assert.ok(issues.some((issue) => issue.includes('Philip Van Peer')), issues.join(' '));
  assert.ok(issues.some((issue) => issue.startsWith('Journal')), issues.join(' '));

  const corrected = { ...draft, authors: 'Philip Van Peer', locator: 'DOI: 10.1007/s41982-021-00086-5 (Journal of Paleolithic Archaeology 4(2): article 8, 2021)' };
  assert.deepEqual(compareWithCrossref(corrected, vanPeer), []);
});

test('flags co-authors who are not on the paper and accepts online-first years', () => {
  const draft = {
    title: 'Assessing the Quality of Iron Ores for Bloomery Smelting: Laboratory Experiments',
    authors: 'Ivan Stepanov, Lee Sauder, Michael Charlton, Thilo Rehren et al.',
    locator: 'DOI: 10.3390/min10010033 (Minerals 10(1): 33; published online 29 December 2019)',
  };
  const issues = compareWithCrossref(draft, stepanov);
  assert.ok(issues.some((issue) => issue.includes('Lee Sauder') && issue.includes('Thilo Rehren')), issues.join(' '));
  assert.deepEqual(compareWithCrossref({ ...draft, authors: 'Ivan Stepanov, Konstantin Borodianskiy, Adi Eliyahu-Behar' }, stepanov), []);
});

test('flags a title that belongs to a different work', () => {
  const issues = compareWithCrossref(
    { title: 'Study of the tensile properties of stinging nettle fibres (Urtica dioica)', authors: 'E. Bodros, C. Baley', locator: 'Materials Letters 62(14), 2008' },
    { title: ['Polyaniline/Fe3O4 nanocomposites synthesized under the direction of cationic surfactant'], 'container-title': ['Materials Letters'], author: [{ given: 'Hongfan', family: 'Guo' }], issued: { 'date-parts': [[2008, 5]] } },
  );
  assert.ok(issues.some((issue) => issue.startsWith('Title differs')));
  assert.ok(issues.some((issue) => issue.includes('Hongfan Guo')));
});

test('accepts a name suffix in the registry and an editor credit that ends in a full stop', () => {
  const andrefsky = {
    title: ['Lithics'],
    author: [{ given: 'William', family: 'Andrefsky, Jr.' }],
    issued: { 'date-parts': [[2005]] },
  };
  const source = { title: 'Lithics', authors: 'William Andrefsky Jr.', locator: '2005' };
  assert.deepEqual(compareWithCrossref(source, andrefsky), []);
  assert.equal(compareWithCrossref({ ...source, authors: 'John Whittaker' }, andrefsky).length, 2);
  const edition = { title: 'Managing cover crops profitably', by_statement: 'project manager and editor, Andy Clark.', publish_date: '2007' };
  const book = { title: 'Managing Cover Crops Profitably, 3rd edition', authors: 'Andy Clark (editor), SARE', locator: '2007' };
  assert.deepEqual(compareWithOpenLibrary(book, edition), []);
  assert.equal(compareWithOpenLibrary({ ...book, authors: 'Someone Else' }, edition).length, 1);
});

test('compares catalogue records for books and renders a report', () => {
  const rye = { id: 'src-rye', title: 'Pottery Technology: Principles and Reconstruction', authors: 'Owen S. Rye', locator: 'ISBN 978-0-9602822-2-7 (Taraxacum, 1981)', url: '' };
  assert.deepEqual(compareWithOpenLibrary(rye, { title: 'Pottery Technology', publish_date: '1981' }, ['Owen S. Rye']), []);
  assert.ok(compareWithOpenLibrary(rye, { title: 'Pottery Technology', publish_date: '1981' }, ['Someone Else']).length);

  const report = renderReport(
    [
      { source: rye, identifier: 'ISBN 9780960282227', result: 'match', registry: 'Open Library', issues: [] },
      { source: { id: 'src-web', title: 'A web page', url: 'https://example.org' }, identifier: '', result: 'no-identifier', registry: '', issues: [] },
    ],
    { checkedAt: '2026-12-16', file: 'kb.json' },
  );
  assert.match(report, /Match: 1 · Mismatch: 0/);
  assert.match(report, /Checked by a named person \(`verifiedBy`\): 0 of 2/);
  assert.match(report, /`src-web`: A web page/);
});

test('chooses the named file, or the bundled knowledge base when none is named', () => {
  const bundled = parseArgs([]).file;
  assert.ok(existsSync(bundled), `${bundled} should exist`);
  assert.deepEqual(parseArgs(['--report', 'out.md']), { strict: false, reportPath: 'out.md', file: bundled });
  assert.deepEqual(parseArgs(['my-backup.json']), { strict: false, reportPath: null, file: 'my-backup.json' });
  assert.deepEqual(parseArgs(['my-backup.json', '--report', 'out.md', '--strict']), { strict: true, reportPath: 'out.md', file: 'my-backup.json' });
  assert.deepEqual(parseArgs(['--report', 'out.md', 'my-backup.json']), { strict: false, reportPath: 'out.md', file: 'my-backup.json' });
});

test('names the checked file in the report without exposing personal folders', () => {
  const app = fileURLToPath(new URL('..', import.meta.url));
  assert.equal(reportFileName(parseArgs([]).file), 'App/data/human-vault-knowledge-base.json');
  assert.equal(reportFileName(join(app, 'data', 'other.json')), 'App/data/other.json');
  assert.equal(reportFileName(resolve(app, '..', '..', 'private-folder', 'my-backup.json')), 'my-backup.json');
});
