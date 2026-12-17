import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { latestNodes, validateVault } from '../src/domain.ts';
import { collectSourceIds, serializeBackup, withCounterparts } from '../src/transfer.ts';
import type { Vault } from '../src/model.ts';

const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

// Filter before generating either the searchable title index or the downloadable pack.
// Never include a held-back node's title in the demo's JS bundle.
export function referencePack(demo: boolean) {
  const { vault, exportedAt }: { vault: Vault; exportedAt: string } = readJson('../data/human-vault-knowledge-base.json');
  if (demo) {
    // A private backup can contain local reviewer names and notes.
    delete vault.sourceChecks;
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
    // Also keep the international standards listed as counterparts of the sources that remain.
    vault.sources = withCounterparts(vault.sources, sources);
    // A visible glossary term can cite a source that otherwise only held-back nodes use. Keep the
    // citation, so provenance stays true, but drop the AI-written description of the source.
    const citedByNodes = collectSourceIds(vault.nodes, []);
    vault.sources = vault.sources.map(source =>
      citedByNodes.has(source.id) || source.counterpartOf?.some(id => citedByNodes.has(id)) ? source : { ...source, notes: '' },
    );
    // Taxonomy proposals describe the whole collection, held-back topics included.
    delete vault.taxonomyProposals;
    // An alias would name a held-back node's ID.
    vault.legacyAliases = vault.legacyAliases?.filter(alias => !drop.has(alias.legacyId) && !drop.has(alias.canonicalId));
    if (!vault.legacyAliases?.length) delete vault.legacyAliases;

    const errors = validateVault(vault, { policy: 'reference' }).filter(d => d.severity === 'error');
    assert.deepEqual(errors, [], 'Invalid demo knowledge base');
  }

  return {
    index: latestNodes(vault).map(({ id, title, epoch, tags, version }) => ({ id, title, epoch, tags, version })),
    // Old citations need a version range even when the archived ID is absent from search.
    archived: latestNodes(vault, true).filter(node => node.archived).map(({ id, title, version }) => ({ id, title, version })),
    // Moved nodes, so that a link to an old ID can find the new record before the pack is loaded.
    aliases: (vault.legacyAliases ?? []).filter(alias => alias.kind === 'node').map(({ legacyId, canonicalId }) => ({ legacyId, canonicalId })),
    demoJson: demo ? serializeBackup(vault, { exportedAt }) : null,
  };
}
