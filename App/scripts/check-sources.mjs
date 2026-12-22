#!/usr/bin/env node
/**
 * Check cited DOIs against Crossref and ISBNs against Open Library.
 *
 *   node scripts/check-sources.mjs [backup.json] [--report ../docs/SOURCE_CHECK.md] [--strict]
 *
 * With no file it checks the bundled knowledge base. Behind an HTTPS proxy on
 * Node 22.21 or later, run it with NODE_USE_ENV_PROXY=1 so fetch uses the proxy.
 * Set CROSSREF_MAILTO to join Crossref's polite pool.
 *
 * A match here means the bibliographic record exists and agrees with the
 * citation. It does not show that the source supports any claim: that needs a
 * person to read it and record verifiedBy / verifiedAt on the source.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));

const STOPWORDS = new Set(['a', 'an', 'and', 'the', 'of', 'in', 'on', 'for', 'to', 'its', 'with', 'by', 'from', 'as', 'at', 'ed', 'nd']);

export function fold(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function tokens(text) {
  return new Set(
    fold(text)
      .replace(/<[^>]+>/g, ' ')
      .split(/[^a-z0-9]+/)
      .filter((word) => word && !STOPWORDS.has(word)),
  );
}

/** Share of `part` tokens found in `whole`. */
export function containment(part, whole) {
  const a = tokens(part);
  const b = tokens(whole);
  if (!a.size) return 1;
  let hits = 0;
  for (const word of a) if (b.has(word)) hits += 1;
  return hits / a.size;
}

export function extractDoi(source) {
  const fromUrl = /doi\.org\/(10\.\d{4,9}\/[^\s?#]+)/i.exec(source.url ?? '');
  if (fromUrl) return decodeURIComponent(fromUrl[1]).replace(/[.,;)]+$/, '');
  const fromLocator = /(?:\bDOI:?\s*|doi\.org\/)(10\.\d{4,9}\/[^\s,;]+)/i.exec(source.locator ?? '');
  return fromLocator ? fromLocator[1].replace(/[.,;)]+$/, '') : null;
}

export function extractIsbn(source) {
  const match = /\bISBN(?:-1[03])?:?\s*([\dXx][\dXx -]{8,16}[\dXx])/.exec(source.locator ?? '');
  if (!match) return null;
  const digits = match[1].replace(/[^\dXx]/g, '').toUpperCase();
  return digits.length === 10 || digits.length === 13 ? digits : null;
}

export function isbnChecksumValid(isbn) {
  if (isbn.length === 13) {
    const sum = [...isbn].reduce((total, ch, i) => total + Number(ch) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }
  if (isbn.length === 10) {
    const sum = [...isbn].reduce((total, ch, i) => total + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  return false;
}

function yearsIn(text) {
  return [...String(text ?? '').matchAll(/\b(1[5-9]\d{2}|20\d{2})\b/g)].map((m) => Number(m[1]));
}

function hasWord(haystack, needle) {
  const folded = fold(needle).trim();
  if (!folded) return true;
  const escaped = folded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(fold(haystack));
}

/** A family name without a suffix: Crossref files "William Andrefsky, Jr." under the family name "Andrefsky, Jr.". */
const familyName = (author) => author.family.replace(/,?\s+(jr|sr|i{2,3}|iv)\.?$/i, '');

/** Split an author string into person-like entries, dropping "et al." and institutions in brackets. */
function recordAuthorEntries(authors) {
  return String(authors ?? '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/,|;|\s&\s|\sand\s/)
    .map((part) => part.replace(/\bet al\.?/gi, '').trim())
    .filter(Boolean);
}

/** Compare a source record with a Crossref work message. Returns human-readable issues. */
export function compareWithCrossref(source, work) {
  const issues = [];
  const title = [work.title?.[0], work.subtitle?.[0]].filter(Boolean).join(': ');
  if (title) {
    const registryInRecord = containment(title, source.title);
    const recordInRegistry = containment(source.title, title);
    if (registryInRecord < 0.8 || recordInRegistry < 0.5) issues.push(`Title differs. Registry: "${title}".`);
  }
  const journal = work['container-title']?.[0];
  if (journal && containment(journal, `${source.locator} ${source.title}`) < 0.8)
    issues.push(`Journal or book not named in the locator. Registry: "${journal}".`);

  const registryYears = new Set(
    ['issued', 'published-print', 'published-online', 'published']
      .map((key) => work[key]?.['date-parts']?.[0]?.[0])
      .filter(Boolean),
  );
  const recordYears = yearsIn(source.locator);
  if (recordYears.length && registryYears.size && !recordYears.some((year) => registryYears.has(year)))
    issues.push(`Year differs. Registry: ${[...registryYears].sort().join(' or ')}.`);

  const people = (work.author ?? []).filter((author) => author.family);
  if (people.length) {
    const missing = people.slice(0, 3).filter((author) => !hasWord(source.authors, familyName(author)));
    if (missing.length)
      issues.push(`Registry authors missing from the record: ${missing.map((a) => [a.given, a.family].filter(Boolean).join(' ')).join(', ')}.`);
    const extra = recordAuthorEntries(source.authors).filter(
      (entry) => !people.some((author) => hasWord(entry, familyName(author))),
    );
    if (extra.length) issues.push(`Record names authors who are not on the registry record: ${extra.join(', ')}.`);
  }
  return issues;
}

/** Compare a source record with an Open Library edition and its author names. */
export function compareWithOpenLibrary(source, edition, authorNames = []) {
  const issues = [];
  const title = [edition.title, edition.subtitle].filter(Boolean).join(': ');
  if (title && containment(edition.title, source.title) < 0.8) issues.push(`Title differs. Catalogue: "${title}".`);
  const names = authorNames.length ? authorNames : [edition.by_statement].filter(Boolean);
  if (names.length) {
    const surnames = names.map((name) => fold(name).replace(/[\s.]+$/, '').trim().split(/\s+/).pop()).filter(Boolean);
    if (!surnames.some((surname) => hasWord(source.authors, surname)))
      issues.push(`Author differs. Catalogue: ${names.join(', ')}.`);
  }
  const catalogueYears = yearsIn(edition.publish_date);
  const recordYears = yearsIn(source.locator);
  if (catalogueYears.length && recordYears.length && !recordYears.some((year) => catalogueYears.includes(year)))
    issues.push(`Year differs. Catalogue: ${edition.publish_date}.`);
  return issues;
}

const USER_AGENT = `source-check/1.0 (Node.js)${process.env.CROSSREF_MAILTO ? ` mailto:${process.env.CROSSREF_MAILTO}` : ''}`;

async function getJson(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(25_000) });
      if (response.status === 404) return { status: 404 };
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { status: 200, body: await response.json() };
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1_000 * attempt));
    }
  }
  return { status: 0, error: lastError instanceof Error ? lastError.message : String(lastError) };
}

async function checkDoi(source, doi) {
  const crossref = await getJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (crossref.status === 200) {
    const issues = compareWithCrossref(source, crossref.body.message);
    return { result: issues.length ? 'mismatch' : 'match', registry: 'Crossref', issues };
  }
  if (crossref.status === 404) {
    // Some DOIs are registered with DataCite or other agencies; the handle API says whether it exists at all.
    const handle = await getJson(`https://doi.org/api/handles/${encodeURIComponent(doi)}`);
    if (handle.status === 200 && handle.body.responseCode === 1)
      return { result: 'unchecked', registry: 'doi.org', issues: ['DOI exists but is not registered with Crossref; metadata not compared.'] };
    if (handle.status === 0) return { result: 'not-found', registry: 'Crossref', issues: ['DOI is not registered with Crossref (doi.org could not be reached to check other agencies).'] };
    return { result: 'not-found', registry: 'doi.org', issues: ['DOI does not resolve: no such DOI is registered.'] };
  }
  return { result: 'unchecked', registry: 'Crossref', issues: [`Lookup failed: ${crossref.error}.`] };
}

async function checkIsbn(source, isbn) {
  if (!isbnChecksumValid(isbn)) return { result: 'not-found', registry: 'checksum', issues: [`ISBN ${isbn} fails its checksum.`] };
  const edition = await getJson(`https://openlibrary.org/isbn/${isbn}.json`);
  if (edition.status === 404) return { result: 'unchecked', registry: 'Open Library', issues: ['ISBN not in Open Library; check a library catalogue.'] };
  if (edition.status !== 200) return { result: 'unchecked', registry: 'Open Library', issues: [`Lookup failed: ${edition.error}.`] };
  const names = [];
  for (const { key } of edition.body.authors ?? []) {
    const author = await getJson(`https://openlibrary.org${key}.json`);
    if (author.status === 200 && author.body.name) names.push(author.body.name);
  }
  const issues = compareWithOpenLibrary(source, edition.body, names);
  return { result: issues.length ? 'mismatch' : 'match', registry: 'Open Library', issues };
}

export async function checkSources(sources, log = () => {}) {
  const rows = [];
  for (const source of sources) {
    const doi = extractDoi(source);
    const isbn = doi ? null : extractIsbn(source);
    if (!doi && !isbn) {
      rows.push({ source, identifier: '', result: 'no-identifier', registry: '', issues: [] });
      continue;
    }
    const outcome = doi ? await checkDoi(source, doi) : await checkIsbn(source, isbn);
    rows.push({ source, identifier: doi ? `DOI ${doi}` : `ISBN ${isbn}`, ...outcome });
    log(`${outcome.result.padEnd(9)} ${source.id} ${doi ? `DOI ${doi}` : `ISBN ${isbn}`}${outcome.issues.length ? `\n          ${outcome.issues.join('\n          ')}` : ''}`);
  }
  return rows;
}

export function renderReport(rows, { checkedAt, file }) {
  const count = (result) => rows.filter((row) => row.result === result).length;
  const withId = rows.filter((row) => row.identifier);
  const verified = rows.filter((row) => row.source.verifiedBy?.trim()).length;
  const escape = (text) => String(text).replace(/\|/g, '\\|');
  const lines = [
    '# Source check',
    '',
    `Generated by \`scripts/check-sources.mjs\` on ${checkedAt} from \`${file}\`. Do not edit by hand: rerun the script.`,
    '',
    'A **match** means the DOI or ISBN exists and its registry record agrees with the citation\'s title, authors, journal and year. It does not show that the source supports any claim. Only a person who opens the source can confirm that, and records it in the source\'s `verifiedBy` and `verifiedAt` fields.',
    '',
    `- Sources: ${rows.length}, of which ${withId.length} cite a DOI or ISBN`,
    `- Match: ${count('match')} · Mismatch: ${count('mismatch')} · Not found: ${count('not-found')} · Could not check: ${count('unchecked')}`,
    `- No DOI or ISBN (institutional pages, standards, web resources): ${count('no-identifier')}`,
    `- Checked by a named person (\`verifiedBy\`): ${verified} of ${rows.length}`,
    '',
    '| Source | Identifier | Result | Notes |',
    '| --- | --- | --- | --- |',
    ...withId.map((row) => `| \`${row.source.id}\` | ${escape(row.identifier)} | ${row.result}${row.registry ? ` (${row.registry})` : ''} | ${escape(row.issues.join(' ') || '—')} |`),
    '',
    '## Sources without a DOI or ISBN',
    '',
    'These need a person to open the URL and confirm the document, edition and section cited.',
    '',
    ...rows.filter((row) => !row.identifier).map((row) => `- \`${row.source.id}\`: ${row.source.title}${row.source.url ? ` (<${row.source.url}>)` : ''}`),
    '',
  ];
  return lines.join('\n');
}

export function parseArgs(args) {
  const reportIndex = args.indexOf('--report');
  const isReportPath = (index) => reportIndex >= 0 && index === reportIndex + 1;
  return {
    strict: args.includes('--strict'),
    reportPath: reportIndex >= 0 ? args[reportIndex + 1] : null,
    file: args.find((arg, index) => !arg.startsWith('--') && !isReportPath(index)) ?? resolve(APP_DIR, 'data/human-vault-knowledge-base.json'),
  };
}

/** Name the checked file in the report without exposing folders outside the project. */
export function reportFileName(file) {
  const path = relative(APP_DIR, resolve(file));
  return path.startsWith('..') || isAbsolute(path) ? basename(file) : `App/${path.replaceAll('\\', '/')}`;
}

async function main(argv) {
  const { strict, reportPath, file } = parseArgs(argv.slice(2));
  const parsed = JSON.parse(await readFile(file, 'utf8'));
  const sources = (parsed.vault ?? parsed).sources ?? [];
  const rows = await checkSources(sources, (line) => console.log(line));
  const problems = rows.filter((row) => row.result === 'mismatch' || row.result === 'not-found');
  const unchecked = rows.filter((row) => row.result === 'unchecked');
  console.log(`\n${rows.length} sources · ${problems.length} with problems · ${unchecked.length} could not be checked`);
  if (reportPath) {
    await writeFile(reportPath, renderReport(rows, { checkedAt: new Date().toISOString().slice(0, 10), file: reportFileName(file) }), 'utf8');
    console.log(`Report written to ${reportPath}`);
  }
  if (strict && problems.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main(process.argv);
