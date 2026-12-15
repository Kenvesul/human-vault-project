import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { validateVault, latestGlossary, latestTaxonomyProposals } from '../src/domain.ts';
import { validateAgainstJsonSchema, validateMetaSchemaShape } from '../src/schemaValidator.ts';
import { serializePublicationExport, validatePublicationPackage } from '../src/transfer.ts';

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex').toUpperCase();
}

const [
  dataKbBuf,
  publicKbBuf,
  v2SchemaBuf,
  publicV2SchemaBuf,
  pubSchemaBuf,
  publicPubSchemaBuf,
] = await Promise.all([
  readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url)),
  readFile(new URL('../public/data/knowledge-base.json', import.meta.url)),
  readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url)),
  readFile(new URL('../public/schema/human-vault-v2.schema.json', import.meta.url)),
  readFile(new URL('../schema/human-vault-publication-v2.schema.json', import.meta.url)),
  readFile(new URL('../public/schema/human-vault-publication-v2.schema.json', import.meta.url)),
]);

assert.equal(sha256(dataKbBuf), sha256(publicKbBuf), 'data/human-vault-knowledge-base.json and public/data/knowledge-base.json must match byte-for-byte');
assert.equal(sha256(v2SchemaBuf), sha256(publicV2SchemaBuf), 'schema/human-vault-v2.schema.json and public/schema/human-vault-v2.schema.json must match byte-for-byte');
assert.equal(sha256(pubSchemaBuf), sha256(publicPubSchemaBuf), 'schema/human-vault-publication-v2.schema.json and public/schema/human-vault-publication-v2.schema.json must match byte-for-byte');

const v2Schema = JSON.parse(v2SchemaBuf.toString('utf8'));
const pubSchema = JSON.parse(pubSchemaBuf.toString('utf8'));
assert.deepEqual(validateMetaSchemaShape(v2Schema), [], 'v2 schema meta-shape invalid');
assert.deepEqual(validateMetaSchemaShape(pubSchema), [], 'publication schema meta-shape invalid');

const kbEnvelope = JSON.parse(dataKbBuf.toString('utf8'));
assert.deepEqual(validateAgainstJsonSchema(kbEnvelope, v2Schema), [], 'KB backup envelope failed JSON Schema v2 validation');
assert.deepEqual(validateAgainstJsonSchema(kbEnvelope.vault, v2Schema), [], 'KB raw vault failed JSON Schema v2 validation');

const diagnostics = validateVault(kbEnvelope.vault);
const errors = diagnostics.filter(d => d.severity === 'error');
const warnings = diagnostics.filter(d => d.severity === 'warning');
assert.equal(errors.length, 0, 'KB must validate with 0 runtime errors');
assert.equal(kbEnvelope.vault.nodes.length, 65, 'KB must have 65 nodes');
assert.equal(latestGlossary(kbEnvelope.vault, true).length, 136, 'KB must have 136 current glossary terms');
assert.equal(kbEnvelope.vault.glossary.length, 137, 'KB must have 137 glossary revisions');
assert.equal(kbEnvelope.vault.sources.length, 55, 'KB must have 55 sources');
assert.equal(kbEnvelope.vault.reviews.length, 0, 'KB must have 0 reviews');
assert.equal(latestTaxonomyProposals(kbEnvelope.vault).length, 6, 'KB must have 6 taxonomy proposals');
assert.equal(warnings.length, 1926, 'KB warning count must match 1,926 baseline');

const pubObj = JSON.parse(serializePublicationExport(kbEnvelope.vault, { publicationVersion: 2, packageMode: 'self-contained' }));
assert.deepEqual(validateAgainstJsonSchema(pubObj, pubSchema), [], 'Publication export failed publication JSON Schema validation');
assert.deepEqual(validatePublicationPackage(pubObj), [], 'Publication export failed internal package consistency check');
assert.notEqual(validateAgainstJsonSchema(pubObj, v2Schema).length, 0, 'Publication package must not validate as a raw workspace backup');

console.log(`Artifacts verified: KB SHA-256 ${sha256(dataKbBuf)} · 65 nodes · 136/137 glossary · 55 sources · 0 errors · ${warnings.length} warnings · schemas aligned.`);
