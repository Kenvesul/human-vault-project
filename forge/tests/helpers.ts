import { cpSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Forge } from '../src/forge.ts';
import type { Session } from '../src/forge.ts';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const KB = resolve(ROOT, '..', 'App', 'data', 'human-vault-knowledge-base.json');
export const EXCLUDED = resolve(ROOT, '..', 'App', 'demo', 'excluded-nodes.json');

export interface World {
  dir: string;
  f: Forge;
  clock: { now: number; advance(ms: number): void };
  open(): Forge;
  as<T>(s: Session, fn: () => T): T;
  agent(model: string, harness?: string): Session;
}

/** A throwaway Forge root with the real config and registries, an empty ledger and a fake clock. */
export function world(): World {
  const dir = mkdtempSync(join(tmpdir(), 'forge-test-'));
  cpSync(join(ROOT, 'forge.config.json'), join(dir, 'forge.config.json'));
  cpSync(join(ROOT, 'registry'), join(dir, 'registry'), { recursive: true });
  for (const p of ['CHARTER.md', 'AGENTS.md', 'docs']) if (existsSync(join(ROOT, p))) cpSync(join(ROOT, p), join(dir, p), { recursive: true });
  mkdirSync(join(dir, 'tests'), { recursive: true });
  if (existsSync(join(ROOT, 'tests', 'invariants.test.ts'))) cpSync(join(ROOT, 'tests', 'invariants.test.ts'), join(dir, 'tests', 'invariants.test.ts'));
  mkdirSync(join(dir, 'keys', 'humans'), { recursive: true });
  const clock = { now: Date.parse('2026-12-16T12:00:00.000Z'), advance(ms: number) { this.now += ms; } };
  const open = () => new Forge({ root: dir, sessionFile: null, keysDir: join(dir, '.private-keys'), now: () => clock.now });
  const f = open();
  const w: World = {
    dir, f, clock, open,
    as<T>(s: Session, fn: () => T): T { const saved = f.session; f.session = s; try { return fn(); } finally { f.session = saved; } },
    agent(model: string, harness = 'test') { const saved = f.session; const s = f.startRun({ role: 'agent', model, harness }); f.session = saved; return s; },
  };
  return w;
}

/** A small hand-built graph: clay → pottery → kiln-fired pottery, with sources and one claim per field. */
export function seed(w: World) {
  const { f } = w;
  const sys = f.startRun({ role: 'system', harness: 'seed' });
  f.write('source.registered', { id: 'src-a', title: 'Source A', url: 'https://example.org/a', kind: 'paper', doi: '10.1000/a1' });
  f.write('source.registered', { id: 'src-b', title: 'Source B', url: 'https://example.org/b', kind: 'book' });
  f.write('term.registered', { id: 'G-00001', name: 'Raw clay', category: 'Material' });
  f.write('term.registered', { id: 'G-00002', name: 'Pot', category: 'Material' });
  f.write('term.registered', { id: 'G-00003', name: 'Kiln', category: 'Tool' });
  f.write('term.registered', { id: 'G-00004', name: 'Fired pot', category: 'Material' });
  f.write('node.registered', { id: 'PD000001', title: 'Clay preparation', epoch: 'Neolithic', deps: [], inputs: [{ glossaryId: 'G-00001' }], outputs: [{ glossaryId: 'G-00002' }], tools: [] });
  f.write('node.registered', { id: 'FB000001', title: 'Pit firing of pots', epoch: 'Neolithic', deps: [{ nodeId: 'PD000001', type: 'prerequisite' }], inputs: [{ glossaryId: 'G-00002' }], outputs: [{ glossaryId: 'G-00004' }], tools: ['G-00003'] });
  f.write('node.registered', { id: 'CA000009', title: 'Glazed ware', epoch: 'Bronze Age', deps: [{ nodeId: 'FB000001', type: 'prerequisite' }], inputs: [{ glossaryId: 'G-00004' }], outputs: [], tools: [], hazard: { level: 'critical', reason: 'test' } });
  const claim = (claimId: string, subject: string, path: string, text: string | null, extra: Record<string, unknown> = {}) =>
    f.write('claim.proposed', { claimId, subject, path, kind: path.split(/[.[]/)[0], text, sourceIds: ['src-a'], attributedModel: 'gemini-test', origin: 'ai-inferred', ...extra });
  claim('c000000000a', 'PD000001', 'summary', 'Knead clay until it is plastic and free of air pockets.');
  claim('c000000000b', 'FB000001', 'summary', 'Fire dried pots in a pit to 600–800 °C for several hours.');
  claim('c000000000c', 'CA000009', 'summary', 'Apply a glaze and fire again.');
  claim('c000000000d', 'PD000001', 'steps[0].instructions', null, { unknownReason: 'No source gives a kneading time for this clay.' });
  f.session = null;
  return { sys };
}
