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
  assert.equal(full.index.length, 66);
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

  // Nothing written about held-back nodes reaches the demo through proposals or source notes.
  const demoVault = JSON.parse(demo.demoJson).vault;
  assert.equal(demoVault.taxonomyProposals, undefined);
  const nodeCited = new Set(demoVault.nodes.flatMap(node => JSON.stringify(node).match(/"src-[^"]+"/g) ?? []).map(id => id.slice(1, -1)));
  // International standards keep their notes when they sit beside a visible record's source.
  const besideVisible = source => source.counterpartOf?.some(id => nodeCited.has(id));
  for (const source of demoVault.sources) if (!nodeCited.has(source.id) && !besideVisible(source)) assert.equal(source.notes, '', source.id);
  const { vault: fullVault } = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
  for (const node of fullVault.nodes.filter(item => hidden.has(item.id))) {
    assert.ok(!demo.demoJson.includes(node.title), `Held-back title leaked: ${node.title}`);
    assert.ok(!demo.demoJson.includes(node.summary.text), `Held-back summary leaked: ${node.id}`);
  }
});

test('Every demo exclusion names a reason, and the safety checklist is written down', async () => {
  const { checklist, excluded } = JSON.parse(await readFile(new URL('../demo/excluded-nodes.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(checklist) && checklist.length >= 5);
  assert.equal(new Set(excluded.map(entry => entry.id)).size, excluded.length);
  for (const entry of excluded) assert.ok(entry.reason.trim(), entry.id);
  // Drinking water, open flame, boats, radio transmission and toxic metals (December 2026 review).
  for (const id of ['AC000002', 'MD000003', 'FA000002', 'FB000001', 'MC000002', 'SA000002', 'EE000002'])
    assert.ok(excluded.some(entry => entry.id === id), id);
  // Structural loads: shelters, walls, load-bearing joints, raised tanks, roofs and lifting gear (FOUNDATION §4).
  for (const id of ['PC000001', 'PC000002', 'PC000003', 'MA000001', 'AC000001', 'AC000004', 'FD000003'])
    assert.ok(excluded.some(entry => entry.id === id), id);
});

test('Search supports mixed fields in any order without changing the collection order', () => {
  const records = referencePack(true).index;
  const index = indexNodes(records);
  const matches = searchNodes(index, '  COMPUTING   gates SA00  ');
  assert.deepEqual(matches.map(node => node.id), ['SA000001']);
  assert.deepEqual(searchNodes(index, '  '), records);
  assert.deepEqual(searchNodes(index, 'computing gates unmatched'), []);
});
