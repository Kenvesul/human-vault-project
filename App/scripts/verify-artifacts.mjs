import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateVault, latestGlossary, latestNodes, latestTaxonomyProposals } from '../src/domain.ts';
import { validateAgainstJsonSchema, validateMetaSchemaShape } from '../src/schemaValidator.ts';
import { serializePublicationExport, validatePublicationPackage } from '../src/transfer.ts';
import { hasDoiOrIsbn, isSourceVerified } from '../src/sourceStatus.ts';

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex').toUpperCase();
}

// Each served file has one committed source (scripts/served-files.ts), so there are no copies to compare.
const [dataKbBuf, v2SchemaBuf, pubSchemaBuf, budgetBuf] = await Promise.all([
  readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url)),
  readFile(new URL('../schema/human-vault-v2.schema.json', import.meta.url)),
  readFile(new URL('../schema/human-vault-publication-v2.schema.json', import.meta.url)),
  readFile(new URL('./warning-budget.json', import.meta.url)),
]);

const v2Schema = JSON.parse(v2SchemaBuf.toString('utf8'));
const pubSchema = JSON.parse(pubSchemaBuf.toString('utf8'));
assert.deepEqual(validateMetaSchemaShape(v2Schema), [], 'v2 schema meta-shape invalid');
assert.deepEqual(validateMetaSchemaShape(pubSchema), [], 'publication schema meta-shape invalid');

// Cross-check the built-in validator against Ajv, a full Draft 2020-12 implementation, so a
// schema keyword the built-in one ignores cannot pass unnoticed.
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, validateFormats: false });
const ajvV2 = ajv.compile(v2Schema);
const ajvPub = ajv.compile(pubSchema);
function bothValidators(label, instance, schema, ajvValidate, shouldPass = true) {
  const builtIn = validateAgainstJsonSchema(instance, schema);
  const ajvOk = ajvValidate(instance);
  if (shouldPass) {
    assert.deepEqual(builtIn, [], `${label} failed JSON Schema validation (built-in)`);
    assert.ok(ajvOk, `${label} failed JSON Schema validation (Ajv): ${ajv.errorsText(ajvValidate.errors)}`);
  } else {
    assert.notEqual(builtIn.length, 0, `${label} must not validate (built-in)`);
    assert.equal(ajvOk, false, `${label} must not validate (Ajv)`);
  }
}

const kbEnvelope = JSON.parse(dataKbBuf.toString('utf8'));
bothValidators('KB backup envelope', kbEnvelope, v2Schema, ajvV2);
bothValidators('KB raw vault', kbEnvelope.vault, v2Schema, ajvV2);

const diagnostics = validateVault(kbEnvelope.vault);
const errors = diagnostics.filter(d => d.severity === 'error');
const warnings = diagnostics.filter(d => d.severity === 'warning');
assert.equal(errors.length, 0, 'KB must validate with 0 runtime errors');
assert.equal(latestNodes(kbEnvelope.vault).length, 66, 'KB must have 66 active nodes');
assert.equal(kbEnvelope.vault.nodes.length, 72, 'KB must have 72 node revisions: 66 active, two earlier revisions of PE000001, and two moved nodes kept as archived v1 and v2');
assert.deepEqual(kbEnvelope.vault.legacyAliases.map(alias => `${alias.legacyId}->${alias.canonicalId}`), ['EA000001->CB000003', 'EA000002->FD000003'], 'Moved nodes must keep aliases');
assert.equal(latestGlossary(kbEnvelope.vault, true).length, 158, 'KB must have 158 current glossary terms');
assert.equal(kbEnvelope.vault.glossary.length, 159, 'KB must have 159 glossary revisions');
assert.equal(kbEnvelope.vault.sources.length, 135, 'KB must have 135 sources: 112 cited, plus 23 international standards listed as counterparts');
assert.equal(kbEnvelope.vault.sources.filter(source => source.counterpartOf?.length).length, 23, 'KB must list 23 international counterparts');
assert.equal(kbEnvelope.vault.reviews.length, 0, 'KB must have 0 reviews');
assert.equal(latestTaxonomyProposals(kbEnvelope.vault).length, 6, 'KB must have 6 taxonomy proposals');

// Warnings are honest review debt, not failures, but the count must never grow unnoticed.
// Lower the budget in scripts/warning-budget.json when review work brings a group down.
const budget = JSON.parse(budgetBuf.toString('utf8'));
const warningGroup = message =>
  message.startsWith('AI-inferred content needs') ? 'ai-claim-awaiting-acceptance'
  : /^Glossary term \S+ is awaiting review/.test(message) ? 'glossary-term-awaiting-review'
  : message.startsWith('Unknown:') ? 'documented-unknown'
  : message.startsWith('Document sensory observations') ? 'step-without-cue'
  : message.startsWith('Document failure modes') ? 'step-without-failure-mode'
  : 'other';
const groups = { 'ai-claim-awaiting-acceptance': 0, 'glossary-term-awaiting-review': 0, 'documented-unknown': 0, 'step-without-cue': 0, 'step-without-failure-mode': 0, other: 0 };
for (const warning of warnings) groups[warningGroup(warning.message)] += 1;
console.log('KB warnings by type:');
for (const [group, count] of Object.entries(groups)) {
  const allowed = budget.warnings[group] ?? 0;
  console.log(`  ${group}: ${count} (budget ${allowed})`);
  assert.ok(count <= allowed, `KB warnings of type "${group}" rose to ${count}, above the budget of ${allowed}. Fix the new warnings, or raise the budget in scripts/warning-budget.json with a reason in the commit message.`);
  if (count < allowed) console.log(`  ::notice title=Warning budget::"${group}" fell to ${count}; lower its budget in scripts/warning-budget.json to lock in the progress.`);
}

// A DOI or ISBN looks authoritative even when no person has opened it. Say so in CI.
const bibliographic = kbEnvelope.vault.sources.filter(hasDoiOrIsbn);
const unchecked = bibliographic.filter(source => !isSourceVerified(source));
if (unchecked.length) {
  console.log(`::warning title=Unverified citations::${unchecked.length} of ${bibliographic.length} sources with a DOI or ISBN have no named human check (verifiedBy). Run npm run check:sources and see docs/SOURCE_CHECK.md.`);
  console.log(`  Unchecked: ${unchecked.map(source => source.id).join(', ')}`);
}

const pubObj = JSON.parse(serializePublicationExport(kbEnvelope.vault, { publicationVersion: 2, packageMode: 'self-contained' }));
bothValidators('Publication export', pubObj, pubSchema, ajvPub);
assert.deepEqual(validatePublicationPackage(pubObj), [], 'Publication export failed internal package consistency check');
bothValidators('Publication package read as a workspace backup', pubObj, v2Schema, ajvV2, false);

console.log(`Artifacts verified: KB SHA-256 ${sha256(dataKbBuf)} · 66 active nodes (2 moved) · 158/159 glossary · 135 sources (23 international counterparts) · 0 errors · ${warnings.length} warnings within budget · built-in and Ajv schema validation agree.`);
