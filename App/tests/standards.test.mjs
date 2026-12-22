import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { referencePack } from '../scripts/reference-pack.ts';
import { INTERNATIONAL_STANDARDS } from '../scripts/kb/standards.mjs';
import { latestNodes, validateVault } from '../src/domain.ts';
import { makeInitialVault } from '../src/seed.ts';
import { collectSourceIds, prepareImport, previewPublicationExport, validatePublicationPackage, withCounterparts } from '../src/transfer.ts';
import { validateAgainstJsonSchema } from '../src/schemaValidator.ts';

const { vault: kb } = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
const schema = JSON.parse(await readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url), 'utf8'));
const byId = new Map(kb.sources.map(source => [source.id, source]));
const cited = collectSourceIds(kb.nodes, kb.glossary);

test('every US agency source the drafts cite has an international standard listed first', () => {
  for (const id of [
    'src-army-tm9-243', 'src-nist-tn-1297', 'src-nist-fips-180-4', 'src-loc-sustainability-factors', 'src-nist-fips186-5', 'src-osha-electrical', 'src-uscg-stability',
    'src-twdb-rainwater', 'src-doe-thermosiphon', 'src-doe-solar-pv', 'src-doe-small-wind-guidebook', 'src-doe-motors-sourcebook',
    'src-nasa-workmanship-solder', 'src-acs-stopthebleed', 'src-usu-stop-the-bleed', 'src-who-redcross-burns-splint', 'src-cdc-sws-chlorine',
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
  // Once someone cites a standard directly, its other links still have to stay inside the package.
  assert.deepEqual(withCounterparts(sources, new Set(['both'])), [{ id: 'both' }]);
  assert.deepEqual(withCounterparts(sources, new Set(['a', 'both'])), [{ id: 'a' }, { id: 'both', counterpartOf: ['a'] }]);
  assert.deepEqual(sources[2].counterpartOf, ['a', 'b']);

  const preview = previewPublicationExport(kb, { publicationVersion: 2, packageMode: 'self-contained' });
  const published = new Map(JSON.parse(preview.json).sources.map(source => [source.id, source]));
  for (const standard of INTERNATIONAL_STANDARDS) assert.ok(published.has(standard.id), standard.id);
});

test('publication checks catch a broken link between a standard and its national source', () => {
  const pkg = JSON.parse(previewPublicationExport(kb, { publicationVersion: 2 }).json);
  const index = pkg.sources.findIndex(source => source.counterpartOf);
  pkg.sources[index].counterpartOf = ['missing'];
  const errors = validatePublicationPackage(pkg);
  assert.ok(errors.some(d => d.path === `sources[${index}].counterpartOf[0]` && d.message.includes('missing')));
});

test('a standard follows a copied source in either file order and a second import reuses both', () => {
  const national = { ...kb.sources[0], id: 'national', title: 'Corrected manual' };
  const standard = { ...kb.sources[1], id: 'standard', counterpartOf: [national.id] };
  const local = makeInitialVault();
  local.sources = [{ ...national, title: 'Old manual' }, { ...standard, title: 'Old standard' }];
  for (const sources of [[standard, national], [national, standard]]) {
    const text = JSON.stringify({ ...makeInitialVault(), sources });
    const result = prepareImport(text, local, { 'source:national': 'import-as-copy', 'source:standard': 'import-as-copy' });
    assert.deepEqual(result.vault.sources.find(s => s.id === 'standard-import-1').counterpartOf, ['national-import-1']);
    assert.deepEqual(result.vault.sources.find(s => s.id === 'standard').counterpartOf, ['national']);
    assert.equal(prepareImport(text, result.vault).noChanges, true);
    assert.deepEqual(standard.counterpartOf, ['national']);
  }
});

test('reimporting can repair earlier links by appending copies, including a chain of standards', () => {
  const manual = { ...kb.sources[0], id: 'manual', title: 'Corrected manual' };
  const standard = { ...kb.sources[1], id: 'standard', counterpartOf: ['manual'] };
  const index = { ...kb.sources[2], id: 'index', counterpartOf: ['standard'] };
  const workspace = makeInitialVault();
  workspace.sources = [{ ...manual, title: 'Old manual' }, { ...manual, id: 'manual-import-1' }, standard, index];
  const text = JSON.stringify({ ...makeInitialVault(), sources: [index, standard, manual] });
  assert.throws(() => prepareImport(text, workspace), error => error.conflicts[0].key === 'source:standard');
  const result = prepareImport(text, workspace, { 'source:standard': 'import-as-copy', 'source:index': 'import-as-copy' });
  assert.deepEqual(result.vault.sources.slice(0, 4), workspace.sources);
  assert.deepEqual(result.vault.sources.find(s => s.id === 'standard-import-1').counterpartOf, ['manual-import-1']);
  assert.deepEqual(result.vault.sources.find(s => s.id === 'index-import-1').counterpartOf, ['standard-import-1']);
  assert.equal(prepareImport(text, result.vault).noChanges, true);

  // A pre-fix copy can look identical until its national source is resolved.
  workspace.sources[2] = { ...standard, title: 'Different local standard' };
  workspace.sources.push({ ...standard, id: 'standard-import-1' });
  assert.throws(() => prepareImport(text, workspace), error => error.conflicts[0].key === 'source:standard');
  const repaired = prepareImport(text, workspace, { 'source:standard': 'import-as-copy', 'source:index': 'import-as-copy' });
  assert.deepEqual(repaired.vault.sources.find(s => s.id === 'standard-import-2').counterpartOf, ['manual-import-1']);
  assert.equal(prepareImport(text, repaired.vault).noChanges, true);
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
