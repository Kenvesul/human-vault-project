import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { referencePack } from '../scripts/reference-pack.ts';
import { latestNodes } from '../src/domain.ts';
import { indexNodes, searchNodes } from '../src/nodeSearch.ts';
import { makeInitialVault } from '../src/seed.ts';
import { prepareImport } from '../src/transfer.ts';

test('The public index and the imported demo contain exactly the permitted reference nodes', async () => {
  const { excluded } = JSON.parse(await readFile(new URL('../demo/excluded-nodes.json', import.meta.url), 'utf8'));
  const hidden = new Set(excluded.map(node => node.id));
  const full = referencePack(false);
  const demo = referencePack(true);
  assert.equal(full.index.length, 65);
  assert.equal(full.demoJson, null);
  assert.deepEqual(demo.index, full.index.filter(node => !hidden.has(node.id)));
  const { vault } = prepareImport(demo.demoJson, makeInitialVault());
  assert.deepEqual(latestNodes(vault).map(node => node.id), demo.index.map(node => node.id));
  assert.ok(vault.nodes.every(node => node.dependencies.every(dep => !hidden.has(dep.nodeId))));
  assert.ok(Object.keys(vault.positions).every(id => !hidden.has(id)));
  assert.ok(!demo.index.some(node => 'steps' in node || 'summary' in node));
  const termIds = new Set(vault.nodes.flatMap(node => [
    ...node.tools, ...[...node.inputs, ...node.outputs].map(item => item.glossaryId),
  ]));
  assert.deepEqual(new Set(vault.glossary.map(term => term.id)), termIds);
});

test('Search supports mixed fields in any order without changing the collection order', () => {
  const records = referencePack(true).index;
  const index = indexNodes(records);
  const matches = searchNodes(index, '  COMPUTING   gates SA00  ');
  assert.deepEqual(matches.map(node => node.id), ['SA000001']);
  assert.deepEqual(searchNodes(index, '  '), records);
  assert.deepEqual(searchNodes(index, 'computing gates unmatched'), []);
});
