import { createNode, emptyClaim, reviseNode } from '../../src/domain.ts';
import { makeInitialVault } from '../../src/seed.ts';
import type { Dependency, VaultNode } from '../../src/model.ts';

/** Isolated browser fixture with a floating dependency, an older pin and a renamed prerequisite. */
export function revisionWorkspace() {
  const vault = makeInitialVault();
  const link = (node: VaultNode, version: number | null = null): Dependency => ({
    type: 'prerequisite', nodeId: node.id, version,
  });
  const add = (title: string, dependencies: Dependency[] = []) => {
    const node = createNode(vault);
    node.title = title;
    node.author = 'Test author';
    node.tags = ['Tools'];
    node.dependencies = dependencies;
    vault.nodes.push(node);
    return node;
  };
  const source = add('Field notebook');
  vault.nodes.push({ ...reviseNode(source), title: 'Updated notebook' });
  const v1 = add('Record field observations', [link(source)]);
  v1.summary = { ...emptyClaim(), text: 'Use a paper notebook and record the time.', unknownReason: '', contributor: v1.author };
  const v2 = reviseNode(v1, 'Include a location in the notes.');
  v2.summary.text = 'Use a paper notebook and record the time and location.';
  const v3 = reviseNode(v2, 'Use the first notebook edition and clarify the summary.');
  v3.title = 'Record daily field observations';
  v3.summary.text = 'Use a digital notebook and record the time and location.';
  v3.dependencies = [link(source, 1)];
  v3.safety = [emptyClaim('Waiting for a field assessment')];
  vault.nodes.push(v2, v3);
  const related = add('Observation log', [link(v3)]);
  add('Weekly index', [link(related)]);
  add('Survey notes', [link(v1, 1)]);
  add('Notebook improvements', [{ ...link(v3), type: 'improves' }]);
  vault.reviews.push({
    id: 'test-review', revisionId: v2.revisionId, kind: 'expert', outcome: 'changes-requested',
    reviewer: 'Fixture reviewer', qualification: 'Test role', independent: true, createdAt: v2.createdAt,
    notes: 'Identify the notebook edition.', conditions: '', measurements: '', deviations: '', evidenceUrl: '',
  });
  return { format: 'human-vault-backup', backupVersion: 2, vault };
}
