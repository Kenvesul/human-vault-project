import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import {
  detectNearDuplicates,
  getAuditSummary,
  getPendingReviewItems,
  getTier,
  validateNode,
  validateVault,
} from '../src/domain.ts';
import { serializeBackup } from '../src/transfer.ts';

function cloneCorpus(baseVault, batches) {
  const nodes = [];
  for (let b = 0; b < batches; b += 1) {
    const idMap = new Map();
    const baseNodes = baseVault.nodes;
    for (let i = 0; i < baseNodes.length; i += 1) {
      const serial = b * baseNodes.length + i + 1;
      const newId = `PA${String(serial).padStart(6, '0')}`;
      idMap.set(baseNodes[i].id, newId);
    }
    for (const orig of baseNodes) {
      const cloned = structuredClone(orig);
      cloned.id = idMap.get(orig.id);
      cloned.revisionId = `${orig.revisionId}-${b}`;
      cloned.dependencies = orig.dependencies.map(dep => ({
        ...dep,
        nodeId: idMap.get(dep.nodeId) ?? dep.nodeId,
      }));
      nodes.push(cloned);
    }
  }
  return {
    ...structuredClone(baseVault),
    nodes,
    positions: {},
  };
}

function measure(fn, warmups = 2, iterations = 11) {
  for (let i = 0; i < warmups; i += 1) fn();
  const times = [];
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return {
    median: Number(times[Math.floor(times.length / 2)].toFixed(2)),
    min: Number(times[0].toFixed(2)),
    max: Number(times[times.length - 1].toFixed(2)),
  };
}

const rawKb = JSON.parse(await readFile(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8'));
const baseVault = rawKb.vault;

console.log('| Active nodes | Serialized backup bytes | Validation median (range) | Evidence calculations median (range) | Two reader calculations median (range) | Duplicate candidates |');
console.log('|---:|---:|---|---|---|---:|');

for (const batches of [1, 4, 8]) {
  const sample = cloneCorpus(baseVault, batches);
  const serializedBytes = Buffer.byteLength(serializeBackup(sample), 'utf8');
  const firstNode = sample.nodes[0];

  const valStats = measure(() => validateVault(sample));
  let dupCount = 0;
  const evStats = measure(() => {
    getAuditSummary(sample);
    getPendingReviewItems(sample);
    dupCount = detectNearDuplicates(sample).length;
  });
  const readerStats = measure(() => {
    validateNode(firstNode, sample);
    getTier(firstNode, sample);
  });

  console.log(
    `| ${sample.nodes.length} | ${serializedBytes.toLocaleString()} | ${valStats.median} ms (${valStats.min}–${valStats.max}) | ${evStats.median} ms (${evStats.min}–${evStats.max}) | ${readerStats.median} ms (${readerStats.min}–${readerStats.max}) | ${dupCount} |`,
  );
}
