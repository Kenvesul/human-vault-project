import type { Diagnostic, Vault, VaultNode } from '../../model.ts';
import { indexNodes } from '../revisions.ts';
import type { ContentIndex } from './content.ts';
import { contentDiagnostics } from './content.ts';

function checkCycles(
  adjacency: Map<string, string[]>,
  nodeRevisionMap: Map<string, VaultNode>,
  error: (path: string, message: string) => void,
) {
  // Iterative DFS keeps malformed or very large imports from exhausting the call stack.
  const colors = new Map<string, number>();
  for (const root of adjacency.keys()) {
    if (colors.get(root)) continue;
    const stack = [{ id: root, cursor: 0 }];
    colors.set(root, 1);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const targets = adjacency.get(frame.id) ?? [];
      if (frame.cursor >= targets.length) {
        colors.set(frame.id, 2);
        stack.pop();
        continue;
      }
      const target = targets[frame.cursor++];
      if (colors.get(target) === 1)
        error(
          'nodes',
          `Prerequisite cycle includes ${nodeRevisionMap.get(target)?.id ?? target}. Improvement feedback links are allowed.`,
        );
      else if (!colors.get(target)) {
        colors.set(target, 1);
        stack.push({ id: target, cursor: 0 });
      }
    }
  }
}

export function checkNodeGraph(
  vault: Vault,
  content: ContentIndex,
  diagnostics: Diagnostic[],
  staleSet: ReadonlySet<string>,
) {
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const { latestById: latestNodeMap, resolve } = indexNodes(vault);
  const nodeRevisionMap = new Map(vault.nodes.map((node) => [node.revisionId, node]));
  const { glossary } = content;
  const adjacency = new Map<string, string[]>();
  vault.nodes.forEach((node, index) => {
    const at = `nodes[${index}]`;
    const isCurrent = latestNodeMap.get(node.id) === node && !node.archived;
    const nestedIds = new Set<string>();
    node.steps.forEach((step, index) => {
      for (const item of [step, ...step.failures]) {
        if (nestedIds.has(item.id))
          error(`${at}.steps[${index}]`, 'Step and failure identifiers must be unique within a revision.');
        nestedIds.add(item.id);
      }
    });
    if (new Set(node.tags).size !== node.tags.length) error(`${at}.tags`, 'Tags must be unique.');
    if (new Set(node.tools).size !== node.tools.length) error(`${at}.tools`, 'Tool references must be unique.');
    for (const kind of ['inputs', 'outputs'] as const)
      if (new Set(node[kind].map((item) => item.glossaryId)).size !== node[kind].length)
        error(`${at}.${kind}`, 'Resource references must be unique within this list.');
    for (const id of [
      ...node.inputs.map((item) => item.glossaryId),
      ...node.outputs.map((item) => item.glossaryId),
      ...node.tools,
    ]) {
      const entry = glossary.get(id);
      if (!entry) error(`${at}.glossary`, `Glossary term ${id} does not exist.`);
      else if (isCurrent && (entry.archived || entry.state === 'rejected'))
        error(`${at}.glossary`, `Active node references unavailable glossary term ${id}.`);
    }
    for (const id of node.tools)
      if (glossary.has(id) && glossary.get(id)!.category !== 'Tool')
        error(`${at}.tools`, `Glossary term ${id} is not a tool.`);
    const dependencyIds = new Set<string>();
    const edges: string[] = [];
    node.dependencies.forEach((dependency, depIndex) => {
      const path = `${at}.dependencies[${depIndex}]`;
      const dependencyKey = `${dependency.nodeId}:${dependency.type}`;
      if (dependencyIds.has(dependencyKey)) error(path, 'A dependency of this type already exists for this node.');
      dependencyIds.add(dependencyKey);
      const target = resolve(dependency.nodeId, dependency.version);
      if (!target)
        error(
          path,
          `Dependency target ${dependency.nodeId}${dependency.version === null ? '' : ` version ${dependency.version}`} does not exist.`,
        );
      else {
        if (isCurrent && target.archived)
          error(path, 'An active node cannot depend on an archived revision. Pin an earlier available revision.');
        if (dependency.type === 'prerequisite') edges.push(target.revisionId);
      }
      if (dependency.type === 'prerequisite' && dependency.nodeId === node.id)
        error(path, 'A node cannot be its own prerequisite.');
    });
    adjacency.set(node.revisionId, edges);
    for (const diagnostic of contentDiagnostics(node, content, true, staleSet))
      diagnostics.push({ ...diagnostic, path: `${at}.${diagnostic.path}` });
  });
  checkCycles(adjacency, nodeRevisionMap, error);
  return { latestNodeMap, nodeRevisionMap };
}
