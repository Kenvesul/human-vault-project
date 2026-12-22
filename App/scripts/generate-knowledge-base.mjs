import { mkdir, writeFile } from 'node:fs/promises';
import { REFERENCE_WORKSPACE_ID, SCHEMA_VERSION } from '../src/model.ts';
import { validateVault } from '../src/domain.ts';
import { serializeBackup } from '../src/transfer.ts';
import { CONTRIBUTOR, detUuid, GENERATED_AT } from './kb/helpers.mjs';
import { SOURCES } from './kb/sources.mjs';
import { INTERNATIONAL_STANDARDS } from './kb/standards.mjs';
import { GLOSSARY } from './kb/glossary.mjs';
import { CORE_NODES } from './kb/nodes-core.mjs';
import { HEALTH_POWER_NODES } from './kb/nodes-health-power.mjs';
import { TRANSPORT_MATERIALS_NODES } from './kb/nodes-transport-materials.mjs';
import { AG_COMPUTING_NODES } from './kb/nodes-ag-computing.mjs';
import { HUMAN_NODES, HUMAN_SOURCES } from './kb/nodes-human.mjs';

const DRAFTED = [
  ...CORE_NODES,
  ...HEALTH_POWER_NODES,
  ...TRANSPORT_MATERIALS_NODES,
  ...AG_COMPUTING_NODES,
];

// A node's branch is part of its permanent ID (FOUNDATION §3.8), so refiling a node never renames it.
// The old ID gets an archived revision that points to the new one, the content is copied unchanged to
// the new ID (steps and failures keep their IDs), and a legacy alias lets old links find the new record.
const MOVED_AT = '2026-12-16T00:00:00.000Z';
const MOVES = [
  { from: 'EA000001', to: 'CB000003', why: 'Solar water disinfection is drinking-water treatment, so it belongs with the other water treatment nodes, not under Electronics.' },
  { from: 'EA000002', to: 'FD000003', why: 'A solar water heater is a heat appliance, so it belongs under Fire & thermal engineering, not Electronics.' },
];
const movedNodes = MOVES.flatMap(({ from, to, why }) => {
  const original = DRAFTED.find(node => node.id === from);
  if (!original) throw new Error(`Cannot move unknown node ${from}`);
  return [
    {
      ...structuredClone(original),
      version: 2,
      revisionId: detUuid(`node:${from}:v2`),
      archived: true,
      createdAt: MOVED_AT,
      changeNote: `Moved to ${to}. ${why} This ID stays, archived, so earlier links and citations still resolve.`,
    },
    {
      ...structuredClone(original),
      id: to,
      revisionId: detUuid(`node:${to}:v1`),
      createdAt: MOVED_AT,
      changeNote: `Moved from ${from} with its content unchanged. ${why} AI draft, awaiting human review and acceptance.`,
    },
  ];
});
const NODES = [...DRAFTED, ...movedNodes, ...HUMAN_NODES];
const ACTIVE_NODES = NODES.filter(node => !node.archived && !NODES.some(other => other.id === node.id && other.version > node.version));

function computePositions(nodes) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const referenced = new Set();
  for (const n of nodes) {
    for (const d of n.dependencies) referenced.add(d.nodeId);
  }
  const connected = nodes.filter(n => n.dependencies.length > 0 || referenced.has(n.id));
  const standalone = nodes.filter(n => n.dependencies.length === 0 && !referenced.has(n.id));

  const depths = new Map();
  function depthOf(id, seen = new Set()) {
    if (depths.has(id)) return depths.get(id);
    if (seen.has(id)) return 0;
    const chain = new Set(seen).add(id);
    const node = byId.get(id);
    const prereqs = (node?.dependencies ?? []).filter(d => d.type === 'prerequisite' && byId.has(d.nodeId));
    const value = prereqs.length ? Math.max(...prereqs.map(d => depthOf(d.nodeId, chain))) + 1 : 0;
    depths.set(id, value);
    return value;
  }

  const positions = {};
  const colRows = new Map();
  let maxConnectedY = 0;
  for (const n of connected) {
    const col = depthOf(n.id);
    const row = colRows.get(col) ?? 0;
    colRows.set(col, row + 1);
    const x = 28 + col * 272;
    const y = 32 + row * 132;
    positions[n.id] = { x, y };
    if (y > maxConnectedY) maxConnectedY = y;
  }

  const branchOrder = ['P', 'A', 'F', 'M', 'C', 'E', 'S'];
  standalone.sort((a, b) => branchOrder.indexOf(a.id[0]) - branchOrder.indexOf(b.id[0]) || a.id.localeCompare(b.id));
  const startY = maxConnectedY + 180;
  const cols = 6;
  standalone.forEach((n, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    positions[n.id] = { x: 28 + col * 272, y: startY + row * 132 };
  });

  return positions;
}

const vault = {
  schemaVersion: SCHEMA_VERSION,
  workspaceId: REFERENCE_WORKSPACE_ID,
  revision: 1,
  updatedAt: GENERATED_AT,
  nodes: NODES,
  glossary: GLOSSARY,
  sources: [...SOURCES, ...HUMAN_SOURCES, ...INTERNATIONAL_STANDARDS],
  reviews: [],
  positions: computePositions(ACTIVE_NODES),
  legacyAliases: MOVES.map(({ from, to }) => ({ legacyId: from, canonicalId: to, kind: 'node', migratedAt: MOVED_AT })),
  taxonomyProposals: [
    {
      id: 'tax-ceramics-tag',
      revisionId: detUuid('tax:ceramics:v1'),
      version: 1,
      kind: 'tag',
      value: 'Ceramics & Earthenware',
      rationale: 'Distinguishes pottery, refractory crucibles, and evaporative clay technologies from general Materials.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-wash-tag',
      revisionId: detUuid('tax:wash:v1'),
      version: 1,
      kind: 'tag',
      value: 'Water & Sanitation',
      rationale: 'Groups household water filtration (biosand) and solar disinfection (SODIS) for NGO and field-deployment discovery.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-first-aid-tag',
      revisionId: detUuid('tax:first-aid:v1'),
      version: 1,
      kind: 'tag',
      value: 'First Aid & Emergency Care',
      rationale: 'Separates WHO/ACS emergency hemorrhage, burn cooling, fracture immobilization, and oral rehydration protocols from general survival.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-transport-tag',
      revisionId: detUuid('tax:transport:v1'),
      version: 1,
      kind: 'tag',
      value: 'Transportation & Mobility',
      rationale: 'Categorizes wheel-axle carts, bicycle drivetrains, watercraft stability, and heat-engine propulsion systems.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-microgrid-tag',
      revisionId: detUuid('tax:microgrid:v1'),
      version: 1,
      kind: 'tag',
      value: 'Renewable Energy & Microgrids',
      rationale: 'Groups solar PV, battery storage, AC alternators, wind/micro-hydro integration, transformers, and earth-fault electrical safety.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-embedded-tag',
      revisionId: detUuid('tax:embedded:v1'),
      version: 1,
      kind: 'tag',
      value: 'Digital & Embedded Systems',
      rationale: 'Differentiates discrete Boolean logic, CPU architecture, serial buses, microcontroller calibration, and cryptographic integrity.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
  ],
};

// Release data is held to the strict provenance policy: AI claims labelled human,
// or unaccepted AI claims above low confidence, fail generation.
const diagnostics = validateVault(vault, { policy: 'reference' });
const errors = diagnostics.filter(d => d.severity === 'error');
const warnings = diagnostics.filter(d => d.severity === 'warning');

if (errors.length) {
  console.error('Knowledge base validation FAILED with errors:');
  for (const err of errors) console.error(`  - ${err.path}: ${err.message}`);
  process.exit(1);
}

const serialized = serializeBackup(vault, { exportedAt: process.env.HV_EXPORTED_AT || '2026-11-28T20:05:33.863Z' });
// The single committed copy. Vite serves it at data/knowledge-base.json (see scripts/served-files.ts).
const localDataDir = new URL('../data/', import.meta.url);
await mkdir(localDataDir, { recursive: true });
await writeFile(new URL('human-vault-knowledge-base.json', localDataDir), serialized, 'utf8');

console.log(`Generated validated Human Vault knowledge base:`);
console.log(`  Nodes: ${ACTIVE_NODES.length} active (${vault.nodes.length} revisions, ${MOVES.length} moved) across branches ${[...new Set(ACTIVE_NODES.map(n => n.id[0]))].join(', ')}`);
console.log(`  Glossary terms: ${vault.glossary.length}`);
console.log(`  Primary sources: ${vault.sources.length}`);
console.log(`  Taxonomy proposals: ${vault.taxonomyProposals.length}`);
console.log(`  Validation errors: ${errors.length} | Honest review/unknown warnings: ${warnings.length}`);
console.log(`  Output size: ${(Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1)} KiB`);
