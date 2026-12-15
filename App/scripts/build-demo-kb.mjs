// Builds the public demo's knowledge base: the bundled one minus the nodes listed in
// demo/excluded-nodes.json. Run after `vite build` and before `build-offline.mjs`.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { validateVault } from '../src/domain.ts';
import { serializeBackup } from '../src/transfer.ts';

const target = new URL('../dist/data/knowledge-base.json', import.meta.url);
const { excluded } = JSON.parse(await readFile(new URL('../demo/excluded-nodes.json', import.meta.url), 'utf8'));
const envelope = JSON.parse(await readFile(target, 'utf8'));
const vault = envelope.vault;
const drop = new Set(excluded.map(entry => entry.id));
const known = new Set(vault.nodes.map(node => node.id));
for (const id of drop) assert.ok(known.has(id), `Excluded node ${id} is not in the knowledge base.`);

vault.nodes = vault.nodes
  .filter(node => !drop.has(node.id))
  .map(node => ({ ...node, dependencies: node.dependencies.filter(dependency => !drop.has(dependency.nodeId)) }));
for (const id of drop) delete vault.positions[id];

const errors = validateVault(vault).filter(d => d.severity === 'error');
assert.equal(errors.length, 0, `Demo knowledge base has errors: ${JSON.stringify(errors.slice(0, 5))}`);

await writeFile(target, serializeBackup(vault, { exportedAt: envelope.exportedAt }));
console.log(`Demo knowledge base: ${vault.nodes.length} nodes kept, ${drop.size} safety-critical nodes held back.`);
