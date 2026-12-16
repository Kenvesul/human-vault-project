import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { referencePack } from '../scripts/reference-pack.ts';
import { INTERNATIONAL_STANDARDS } from '../scripts/kb/standards.mjs';
import { latestNodes, validateVault } from '../src/domain.ts';
import { makeInitialVault } from '../src/seed.ts';
import { collectSourceIds, previewPublicationExport, withCounterparts } from '../src/transfer.ts';
import { validateAgainstJsonSchema } from '../src/schemaValidator.ts';

const { vault: kb } = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
const schema = JSON.parse(await readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url), 'utf8'));
const byId = new Map(kb.sources.map(source => [source.id, source]));
const cited = collectSourceIds(kb.nodes, kb.glossary);

test('every US agency source the drafts cite has an international standard listed first', () => {
  for (const id of [
    'src-army-tm9-243', 'src-nist-fips180-tn1297-loc', 'src-nist-fips186-5', 'src-osha-electrical', 'src-uscg-stability',
    'src-twdb-rainwater', 'src-doe-thermosiphon', 'src-doe-solar-pv', 'src-doe-wind-hydro', 'src-doe-motors-sourcebook',
    'src-nasa-workmanship-solder', 'src-acs-stopthebleed', 'src-who-redcross-burns-splint', 'src-cdc-sws-chlorine',
    'src-epa-gac-water', 'src-usda-wood-handbook',
  ]) {
    assert.ok(byId.has(id), id);
    assert.ok(kb.sources.some(source => source.counterpartOf?.includes(id)), `No international counterpart for ${id}`);
  }
});

test('international standards point at cited sources, and no claim cites one before a person has checked it', () => {
  assert.equal(INTERNATIONAL_STANDARDS.length, 23);
  for (const standard of INTERNATIONAL_STANDARDS) {
    assert.deepEqual(byId.get(standard.id), standard, standard.id);
    assert.ok(standard.counterpartOf.length, standard.id);
    for (const id of standard.counterpartOf) assert.ok(cited.has(id), `${standard.id} -> ${id} is cited by no claim`);
    assert.equal(standard.rights, 'reference-only', standard.id);
    assert.match(standard.notes, /No claim cites it yet/, standard.id);
    if (cited.has(standard.id)) assert.ok(standard.verifiedBy?.trim(), `${standard.id} is cited before a human check`);
  }
});

test('no node title names a standard or an agency', () => {
  const pattern = /\b(WHO|OSHA|NIST|USDA|USCG|NASA|DOE|EPA|CDC|FAO|ISO|IEC|EN|ASTM|ANSI|NMAC|FIPS|RFC|TM \d)\b/;
  for (const node of latestNodes(kb)) assert.doesNotMatch(node.title, pattern, `${node.id}: ${node.title}`);
});

test('counterpart references are validated in the data and the schema', () => {
  const vault = makeInitialVault();
  const national = { id: 'src-national', title: 'National manual', url: '', kind: 'standard', authors: 'Agency', locator: '', license: '', rights: 'reuse-permitted', accessedAt: '', notes: '' };
  const international = { ...national, id: 'src-international', title: 'International standard', rights: 'reference-only', counterpartOf: ['src-national'] };
  const errors = sources => validateVault({ ...vault, sources }).filter(d => d.severity === 'error').map(d => `${d.path}: ${d.message}`);
  const schemaErrors = sources => validateAgainstJsonSchema({ ...vault, sources }, schema);

  assert.deepEqual(errors([national, international]), []);
  assert.deepEqual(schemaErrors([national, international]), []);
  assert.match(errors([international]).join('\n'), /counterpartOf\[0\]: Source src-national does not exist/);
  assert.match(errors([national, { ...international, counterpartOf: ['src-international'] }]).join('\n'), /cannot be its own counterpart/);
  assert.match(errors([national, { ...international, counterpartOf: ['src-national', 'src-national'] }]).join('\n'), /must be unique/);
  assert.match(errors([national, { ...international, counterpartOf: [] }]).join('\n'), /at least one source/);
  assert.match(errors([national, { ...international, counterpartOf: [''] }]).join('\n'), /nonempty string/);
  assert.ok(schemaErrors([national, { ...international, counterpartOf: [] }]).length > 0);
  assert.ok(schemaErrors([national, { ...international, counterpartOf: [3] }]).length > 0);
});

test('packages keep the counterparts of the sources they include, trimmed to those sources', () => {
  const sources = [
    { id: 'a' }, { id: 'b' },
    { id: 'both', counterpartOf: ['a', 'b'] },
    { id: 'only-b', counterpartOf: ['b'] },
  ];
  assert.deepEqual(withCounterparts(sources, new Set(['a'])), [{ id: 'a' }, { id: 'both', counterpartOf: ['a'] }]);
  assert.deepEqual(withCounterparts(sources, new Set()), []);

  const preview = previewPublicationExport(kb, { publicationVersion: 2, packageMode: 'self-contained' });
  const published = new Map(JSON.parse(preview.json).sources.map(source => [source.id, source]));
  for (const standard of INTERNATIONAL_STANDARDS) assert.ok(published.has(standard.id), standard.id);
});

test('the demo keeps international standards only beside the national sources it still shows', () => {
  const demo = JSON.parse(referencePack(true).demoJson).vault;
  const demoIds = new Set(demo.sources.map(source => source.id));
  const demoCited = collectSourceIds(demo.nodes, demo.glossary);
  for (const standard of INTERNATIONAL_STANDARDS) {
    const visible = standard.counterpartOf.filter(id => demoCited.has(id));
    const kept = demo.sources.find(source => source.id === standard.id);
    if (visible.length) assert.deepEqual(kept?.counterpartOf, visible, standard.id);
    else assert.ok(!demoIds.has(standard.id), `${standard.id} kept although its national sources are hidden`);
  }
  // Standards that sit beside visible records do reach the demo.
  for (const id of ['src-iso-3611-2023', 'src-iec-62548-1-2023', 'src-rfc-8032']) assert.ok(demoIds.has(id), id);
});
