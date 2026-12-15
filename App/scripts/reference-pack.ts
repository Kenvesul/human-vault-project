import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { latestNodes, validateVault } from '../src/domain.ts';
import { collectSourceIds, serializeBackup } from '../src/transfer.ts';
import type { Vault } from '../src/model.ts';

const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

// Filter before generating either the searchable title index or the downloadable pack.
// Never include a held-back node's title in the demo's JS bundle.
export function referencePack(demo: boolean) {
  const { vault, exportedAt }: { vault: Vault; exportedAt: string } = readJson('../public/data/knowledge-base.json');
  if (demo) {
    const { excluded }: { excluded: { id: string }[] } = readJson('../demo/excluded-nodes.json');
    const drop = new Set(excluded.map(entry => entry.id));
    const known = new Set(vault.nodes.map(node => node.id));
    for (const id of drop) assert.ok(known.has(id), `Unknown demo exclusion: ${id}`);

    vault.nodes = vault.nodes.filter(node => !drop.has(node.id));
    const terms = new Set<string>();
    for (const node of vault.nodes) {
      node.dependencies = node.dependencies.filter(dep => !drop.has(dep.nodeId));
      for (const id of node.tools) terms.add(id);
      for (const item of [...node.inputs, ...node.outputs]) terms.add(item.glossaryId);
    }
    for (const id of drop) delete vault.positions[id];
    vault.glossary = vault.glossary.filter(term => terms.has(term.id));
    const sources = collectSourceIds(vault.nodes, vault.glossary);
    vault.sources = vault.sources.filter(source => sources.has(source.id));

    const errors = validateVault(vault).filter(d => d.severity === 'error');
    assert.deepEqual(errors, [], 'Invalid demo knowledge base');
  }

  return {
    index: latestNodes(vault).map(({ id, title, epoch, tags }) => ({ id, title, epoch, tags })),
    demoJson: demo ? serializeBackup(vault, { exportedAt }) : null,
  };
}
