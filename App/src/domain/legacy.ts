import type { Claim, GlossaryEntry, LegacyAlias, MediaRef, Vault, VaultNode } from '../model.ts';
import { EPOCHS, MAJORS, SCHEMA_VERSION, TAGS } from '../model.ts';
import { NODE_ID, GLOSSARY_ID, now, uniqueId, nodeSerial, nextNodeId, createNode } from './revisions.ts';
import { emptyClaim } from './claims.ts';
import type { RecordValue } from './validation/fields.ts';
import { safeUrl, isPlainRecord } from './validation/fields.ts';
import { validateVault } from './validation/validate.ts';

function legacyClaim(value: unknown): Claim {
  const text = typeof value === 'string' && value.trim() ? value : null;
  return { ...emptyClaim('Not present in the legacy record'), text, origin: 'legacy' };
}

function legacyMedia(url: unknown, timestamp: unknown = 0): MediaRef[] {
  if (typeof url !== 'string' || !url.trim()) return [];
  const ref = url.trim();
  if (!safeUrl(ref) && !/^[a-zA-Z0-9_-]{11}$/.test(ref))
    throw new Error('Legacy media contains an unsafe or unsupported URL.');
  const type =
    /^[a-zA-Z0-9_-]{11}$/.test(ref) || /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//.test(ref)
      ? 'youtube'
      : 'partner';
  return [
    {
      type,
      ref,
      timestampSeconds: typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : 0,
    },
  ];
}

/** Preserves legacy claims as unverified legacy content; no old status is evidence. */
export function migrateLegacy(value: unknown): Vault {
  if (!isPlainRecord(value)) throw new Error('Legacy backup must be an object.');
  const raw = isPlainRecord(value.data) ? value.data : value;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.glossary))
    throw new Error('Legacy backup must contain nodes and glossary arrays.');
  const timestamp = now();
  const vault: Vault = {
    schemaVersion: SCHEMA_VERSION,
    workspaceId: uniqueId(),
    revision: 0,
    updatedAt: timestamp,
    nodes: [],
    glossary: [],
    sources: [],
    reviews: [],
    positions: {},
  };
  const nodeIds = new Map<string, string>();
  const termIds = new Map<string, string>();
  for (const entry of raw.glossary) {
    if (
      !isPlainRecord(entry) ||
      typeof entry.id !== 'string' ||
      termIds.has(entry.id) ||
      typeof entry.name !== 'string' ||
      typeof entry.definition !== 'string' ||
      !['Material', 'Tool', 'Process', 'Concept'].includes(String(entry.category))
    )
      throw new Error('Legacy glossary contains a malformed or duplicate entry.');
    let id =
      GLOSSARY_ID.test(entry.id) && Number(entry.id.slice(2)) > 0
        ? entry.id
        : `G-${String(vault.glossary.length + 1).padStart(5, '0')}`;
    while (vault.glossary.some((item) => item.id === id))
      id = `G-${String(Number(id.slice(2)) + 1).padStart(5, '0')}`;
    termIds.set(entry.id, id);
    vault.glossary.push({
      id,
      revisionId: uniqueId(),
      version: 1,
      name: entry.name,
      category: entry.category as GlossaryEntry['category'],
      definition: legacyClaim(entry.definition),
      aliases: [],
      regionalVariants: [],
      substitutions: [],
      state: 'proposed',
      reviewedBy: '',
      archived: false,
      createdAt: timestamp,
      changeNote: 'Migrated legacy glossary; review required',
    });
  }
  const occupied: VaultNode[] = [];
  for (const entry of raw.nodes) {
    if (!isPlainRecord(entry) || typeof entry.id !== 'string' || nodeIds.has(entry.id))
      throw new Error('Legacy nodes contain a malformed or duplicate identifier.');
    const match = /^([PAFMCES])-([A-Z])(\d{5,6})$/.exec(entry.id);
    let id = match ? match[1] + match[2] + match[3].padStart(6, '0') : entry.id;
    const prefix = id.length >= 2 && Object.hasOwn(MAJORS, id[0]) && /^[A-Z]$/.test(id[1]) ? id.slice(0, 2) : 'PA';
    if (!NODE_ID.test(id) || nodeSerial(id) < 1 || occupied.some((node) => node.id === id))
      id = nextNodeId(occupied, prefix);
    nodeIds.set(entry.id, id);
    occupied.push({ id } as VaultNode);
  }
  const mapTerms = (value: unknown): string[] => {
    if (!Array.isArray(value) || value.some((id) => typeof id !== 'string'))
      throw new Error('Legacy material references must be arrays of identifiers.');
    return value.map((id) => {
      const mapped = termIds.get(id);
      if (!mapped) throw new Error(`Legacy glossary reference ${String(id)} does not exist.`);
      return mapped;
    });
  };
  for (const rawNode of raw.nodes) {
    const entry = rawNode as RecordValue;
    if (
      typeof entry.title !== 'string' ||
      !(EPOCHS as readonly unknown[]).includes(entry.epoch) ||
      !Array.isArray(entry.tags) ||
      entry.tags.some((tag) => !(TAGS as readonly unknown[]).includes(tag)) ||
      !Array.isArray(entry.steps) ||
      !Array.isArray(entry.prerequisites) ||
      entry.prerequisites.some((id) => typeof id !== 'string')
    )
      throw new Error(`Legacy node ${String(entry.id)} is malformed.`);
    const node = createNode(vault);
    node.id = nodeIds.get(entry.id as string)!;
    node.title = entry.title;
    node.epoch = entry.epoch as VaultNode['epoch'];
    node.tags = [...new Set(entry.tags)] as string[];
    node.summary = legacyClaim(null);
    node.outputSpecification = legacyClaim(null);
    node.createdAt = timestamp;
    node.changeNote = 'Migrated legacy draft; former status is not review evidence';
    const inputs = mapTerms(entry.inputMaterials);
    node.tools = inputs.filter((id) => vault.glossary.find((term) => term.id === id)?.category === 'Tool');
    node.inputs = inputs
      .filter((id) => !node.tools.includes(id))
      .map((glossaryId) => ({ glossaryId, quantity: '', unit: '', specification: legacyClaim(null) }));
    node.outputs = mapTerms(entry.outputMaterials).map((glossaryId) => ({
      glossaryId,
      quantity: '',
      unit: '',
      specification: legacyClaim(null),
    }));
    node.media = legacyMedia(entry.primaryYoutubeUrl);
    node.dependencies = entry.prerequisites.map((id) => {
      const mapped = nodeIds.get(id as string);
      if (!mapped) throw new Error(`Legacy prerequisite ${String(id)} does not exist.`);
      return { nodeId: mapped, type: 'prerequisite', version: null };
    });
    node.steps = entry.steps.map((step, index) => {
      if (
        !isPlainRecord(step) ||
        typeof step.title !== 'string' ||
        typeof step.description !== 'string' ||
        !Array.isArray(step.failureModes)
      )
        throw new Error(`Legacy step ${index + 1} is malformed.`);
      return {
        id: uniqueId(),
        title: step.title,
        instructions: legacyClaim(step.description),
        cues: {},
        media: legacyMedia(step.youtubeUrl, step.timestampSeconds),
        failures: step.failureModes.map((failure) => {
          if (
            !isPlainRecord(failure) ||
            typeof failure.description !== 'string' ||
            !['Low', 'Medium', 'High'].includes(String(failure.criticality))
          )
            throw new Error('Legacy failure mode is malformed.');
          return {
            id: uniqueId(),
            description: legacyClaim(failure.description),
            cause: legacyClaim(null),
            resolution: legacyClaim(null),
            severity: failure.criticality as 'Low' | 'Medium' | 'High',
          };
        }),
      };
    });
    if (
      typeof entry.x === 'number' &&
      Number.isFinite(entry.x) &&
      typeof entry.y === 'number' &&
      Number.isFinite(entry.y)
    )
      vault.positions[node.id] = { x: entry.x, y: entry.y };
    vault.nodes.push(node);
  }
  const legacyAliases: LegacyAlias[] = [];
  for (const [legacyId, canonicalId] of nodeIds)
    legacyAliases.push({ legacyId, canonicalId, kind: 'node', migratedAt: timestamp });
  for (const [legacyId, canonicalId] of termIds)
    legacyAliases.push({ legacyId, canonicalId, kind: 'glossary', migratedAt: timestamp });
  if (legacyAliases.length) vault.legacyAliases = legacyAliases;
  const errors = validateVault(vault).filter((diagnostic) => diagnostic.severity === 'error');
  if (errors.length) throw new Error(`Legacy migration failed validation: ${errors[0].message}`);
  return vault;
}
