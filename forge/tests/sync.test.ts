import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, KB, EXCLUDED, ROOT } from './helpers.ts';
import type { World } from './helpers.ts';
import { importHv, exportHvPatch } from '../src/bridge/hv.ts';
import * as claims from '../src/ops/claims.ts';
import * as gov from '../src/ops/governance.ts';

/** A tiny Human Vault backup whose steps can be moved, split and reworded. */
const claim = (text: string | null, extra: Record<string, unknown> = {}) => ({ text, unknownReason: text === null ? 'No source gives this value.' : '', sourceIds: ['src-a'], origin: 'ai-inferred', confidence: 'low', contributor: 'test', modelVersion: 'gemini-test', acceptedBy: '', ...extra });
const step = (title: string, text: string, extra: Record<string, unknown> = {}) => ({ id: 'positional', title, instructions: claim(text), cues: {}, failures: [], ...extra });
const node = (extra: Record<string, unknown> = {}) => ({
  id: 'PD000001', revisionId: 'r1', version: 1, title: 'Clay preparation', epoch: 'Neolithic', tags: [], summary: claim('Knead clay until plastic.'), inputs: [], outputs: [], tools: [],
  steps: [step('Dig', 'Dig clay from a bank.'), step('Knead', 'Knead the clay on a board.', { cues: { tactile: claim('It stops sticking to the hand.') } })],
  safety: [claim('Wet the clay to keep dust down.')], successCriteria: [], outputSpecification: claim('An even clay body.'), dependencies: [], archived: false, ...extra,
});
const source = (id: string) => ({ id, title: id, url: `https://example.org/${id}`, kind: 'book', authors: '', locator: '', license: '', rights: 'unknown', notes: '' });

function sync(w: World, nodes: any[], { sources = [source('src-a'), source('src-b')], glossary = [], ...opts }: Record<string, any> = {}) {
  const kb = join(w.dir, 'kb.json');
  writeFileSync(kb, JSON.stringify({ vault: { workspaceId: 'test', revision: 1, nodes, glossary, sources } }));
  return importHv(w.f, { kb, excluded: join(w.dir, 'none.json'), ...opts }) as any;
}
const at = (w: World, path: string) => { const id = w.f.state.byKey.get(`PD000001#${path}`); const c = id ? w.f.state.claims.get(id) : undefined; return c && !c.withdrawn ? c : undefined; };
const support = (w: World, claimId: string, model = 'gpt-6') => w.as(w.agent(model), () => claims.verify(w.f, { claimId, verdict: 'supports', p: 0.8, note: 'Checked against the cited source.' }));
const healthy = (w: World) => {
  const f = w.open();
  assert.equal(f.state.rejections.length, 0, JSON.stringify(f.state.rejections.slice(0, 2)));
  assert.equal(gov.doctor(f).summary.errors, 0);
  const show = (x: typeof f) => [...x.state.claims.values()].map((c) => [c.id, c.path, c.rev, c.text, !!c.withdrawn]);
  assert.deepEqual(show(f), show(w.f), 'replay gives the same claims');
};

test('a review follows its claim when steps are inserted or reordered', () => {
  const w = world(); sync(w, [node()]);
  const knead = at(w, 'steps[1].instructions')!; const cue = at(w, 'steps[1].cues.tactile')!; const dig = at(w, 'steps[0].instructions')!;
  support(w, knead.id); support(w, cue.id);
  const [a, b] = node().steps;
  const r = sync(w, [node({ version: 2, steps: [b, step('Dry', 'Dry the clay in the shade.'), a] })]);
  assert.equal(at(w, 'steps[0].instructions')!.id, knead.id);
  assert.equal(at(w, 'steps[2].instructions')!.id, dig.id);
  assert.equal(at(w, 'steps[0].cues.tactile')!.id, cue.id);
  assert.match(at(w, 'steps[0].instructions')!.context, /^Step 1:/);
  assert.equal(w.f.derived().assessments.get(knead.id)!.supports, 1);
  assert.equal(w.f.derived().assessments.get(cue.id)!.supports, 1);
  assert.equal(r.imported.claims, 1);
  assert.equal(r.imported.withdrawn, 0);
  healthy(w);
});

test('a review never carries over to different text at the same position', () => {
  const w = world(); sync(w, [node()]);
  const old = at(w, 'steps[1].instructions')!; support(w, old.id);
  sync(w, [node({ steps: [node().steps[0], step('Knead', 'Knead for ten minutes, then rest.')] })], { allowRemovals: true });
  const now = at(w, 'steps[1].instructions')!;
  assert.notEqual(now.id, old.id);
  assert.equal(w.f.derived().assessments.get(now.id)!.supports, 0);
  assert.equal(w.f.derived().assessments.get(old.id)!.status, 'withdrawn');
  assert.equal(w.f.state.claims.get(old.id)!.verifications.length, 1, 'the old review stays in the record');
  healthy(w);
});

test('new wording, sources or step title open a fresh revision that needs a new review', () => {
  const w = world(); sync(w, [node()]);
  const summary = at(w, 'summary')!; const safety = at(w, 'safety[0]')!; const dig = at(w, 'steps[0].instructions')!;
  for (const c of [summary, safety, dig]) support(w, c.id);
  const r = sync(w, [node({ summary: claim('Knead and wedge clay.'), safety: [claim('Wet the clay to keep dust down.', { sourceIds: ['src-b'] })], steps: [step('Dig by hand', 'Dig clay from a bank.'), node().steps[1]] })]);
  assert.equal(r.imported.revised, 3);
  for (const c of [summary, safety, dig]) {
    const live = w.f.state.claims.get(c.id)!;
    assert.equal(live.rev, 2);
    assert.equal(w.f.derived().assessments.get(c.id)!.supports, 0);
  }
  assert.deepEqual(at(w, 'safety[0]')!.sourceIds, ['src-b']);
  healthy(w);
});

test('an agent revision is never overwritten or withdrawn by an import', () => {
  const w = world(); sync(w, [node()]);
  const summary = at(w, 'summary')!; const dig = at(w, 'steps[0].instructions')!;
  const a = w.agent('claude-opus-5-5');
  w.as(a, () => { for (const c of [summary, dig]) claims.revise(w.f, { claimId: c.id, text: `${c.text} Checked.`, reason: 'Match the wording of the source.' }); });
  assert.equal(sync(w, [node()]).written, false, 'the app still has its old text: nothing to do');
  const r = sync(w, [node({ summary: claim('Something else.'), steps: [node().steps[1]] })]);
  assert.deepEqual(r.conflicts.map((c: any) => c.claimId).sort(), [summary.id, dig.id].sort());
  assert.match(w.f.state.claims.get(summary.id)!.text!, /Checked\.$/);
  assert.equal(w.f.state.claims.get(dig.id)!.withdrawn, undefined);
  assert.match(w.f.state.claims.get(dig.id)!.path, /^detached\[0\]/);
  const patch = exportHvPatch(w.f, { kb: join(w.dir, 'kb.json'), status: ['proposed'] }) as any;
  assert.ok(patch.skipped.some((s: string) => s.startsWith(dig.id)));
  assert.ok(patch.skipped.some((s: string) => s.startsWith(summary.id)), 'the app text changed since the agent read it');
  const back = sync(w, [node({ summary: claim(`${summary.history[0].text} Checked.`), steps: [step('Dig', 'Dig clay from a bank. Checked.'), node().steps[1]] })]);
  assert.deepEqual(back.conflicts, []);
  assert.equal(at(w, 'steps[0].instructions')!.id, dig.id, 'the app adopted the agent text');
  healthy(w);
});

test('claims that agents added keep their step and make room for app claims', () => {
  const w = world(); sync(w, [node()]);
  const a = w.agent('claude-opus-5-5');
  const [warn, cue] = w.as(a, () => [
    claims.propose(w.f, { subject: 'PD000001', path: 'safety[+]', text: 'Dig only where the bank cannot fall.', sources: ['src-a'] } as any),
    claims.propose(w.f, { subject: 'PD000001', path: 'steps[1].cues.visual', text: 'The surface turns smooth.', sources: ['src-a'] } as any)]);
  const [s0, s1] = node().steps;
  sync(w, [node({ safety: [...node().safety, claim('Lift with a straight back.')], steps: [s0, step('Dry', 'Dry the clay in the shade.'), s1] })]);
  assert.equal(at(w, 'safety[1]')!.text, 'Lift with a straight back.');
  assert.equal(at(w, 'safety[2]')!.id, (warn as any).claimId);
  assert.equal(at(w, 'steps[2].cues.visual')!.id, (cue as any).claimId);
  healthy(w);
});

test('importing unchanged data writes nothing, and a dry run only reports', () => {
  const w = world(); sync(w, [node()]);
  const files = () => readdirSync(w.f.dataDir).length; const n = files();
  assert.equal(sync(w, [node()]).written, false);
  const dry = sync(w, [node({ summary: claim('Changed.') })], { dryRun: true });
  assert.equal(dry.imported.revised, 1);
  assert.equal(dry.written, false);
  assert.equal(at(w, 'summary')!.rev, 1);
  assert.equal(files(), n);
});

test('claims with identical text do not swap places when nothing changed', () => {
  const w = world(); const twice = [claim('Wear gloves.'), claim('Wear a mask.'), claim('Wear gloves.')];
  sync(w, [node({ safety: twice })]);
  sync(w, [node({ safety: [twice[1], twice[0], twice[2]] })]);
  assert.equal(sync(w, [node({ safety: [twice[1], twice[0], twice[2]] })]).written, false);
  healthy(w);
});

test('a corrected source link reaches verifiers and needs a new source check', () => {
  const w = world(); const term = { id: 'G-00001', name: 'Clay', category: 'Material', aliases: [], definition: claim('Fine-grained earth.'), substitutions: [], version: 1, revisionId: 'g1' };
  sync(w, [node()], { glossary: [term] });
  const check = (id: string) => w.as(w.agent('gpt-6'), () => w.f.write('source.checked', { sourceId: id, verdict: 'not-found', note: 'The link returns an error page.' }));
  check('src-a'); check('src-b');
  const next = { sources: [{ ...source('src-a'), url: 'https://example.org/new', notes: 'ISBN 978-0-306-40615-7' }, { ...source('src-b'), notes: 'Read in full.' }], glossary: [{ ...term, name: 'Potter’s clay' }] };
  const r = sync(w, [node()], next);
  assert.equal(r.imported.sourcesRevised, 2);
  assert.equal(r.imported.termsRevised, 1);
  assert.equal(w.f.state.sources.get('src-a')!.url, 'https://example.org/new');
  assert.equal(w.f.state.sources.get('src-a')!.isbn, '978-0-306-40615-7');
  assert.equal(w.f.state.sources.get('src-a')!.checks.length, 0, 'the old check was about the old link');
  assert.equal(w.f.state.sources.get('src-b')!.checks.length, 1, 'a new note does not undo a check');
  assert.equal(w.f.state.terms.get('G-00001')!.name, 'Potter’s clay');
  assert.equal(sync(w, [node()], next).written, false);
  assert.throws(() => w.as(w.agent('gpt-6'), () => w.f.write('source.revised', { id: 'src-a', title: 'Mine', reason: 'not an import run at all' })), /system/);
  healthy(w);
});

test('a large removal needs an explicit flag, and text that returns starts afresh', () => {
  const w = world(); sync(w, [node()]);
  const old = at(w, 'steps[0].instructions')!.id;
  assert.throws(() => sync(w, []), /allow-removals/);
  assert.ok(at(w, 'summary'));
  assert.equal(sync(w, [], { allowRemovals: true }).imported.withdrawn, 6);
  sync(w, [node()]);
  assert.notEqual(at(w, 'steps[0].instructions')!.id, old);
  healthy(w);
});

test('only an import run may sync, and only imported text', () => {
  const w = world(); sync(w, [node()]);
  const c = at(w, 'summary')!; const a = w.agent('gpt-6');
  const ev = (over: Record<string, unknown>) => ({ subject: 'PD000001', reason: 'a sync written by hand', claims: [], removed: [], ...over });
  assert.throws(() => w.as(a, () => w.f.write('import.synced', ev({ removed: [c.id] }))), /system/);
  w.as(a, () => claims.revise(w.f, { claimId: c.id, text: 'Agent text for the summary.', reason: 'Match the wording of the source.' }));
  w.f.startRun({ role: 'system', harness: 'test' });
  assert.throws(() => w.f.write('import.synced', ev({ removed: [c.id] })), /imported/);
  assert.throws(() => w.f.write('import.synced', ev({ claims: [{ claimId: c.id, path: 'summary', context: '', set: { text: 'x', unknownReason: '', sourceIds: [] } }] })), /imported/);
  assert.throws(() => w.f.write('import.synced', ev({ claims: [{ claimId: c.id, path: 'safety[0]', context: '' }] })), /two claims/);
  w.f.session = null;
});

const archive = join(ROOT, 'data', 'ledger-archive', '0.2.0');
test('the real 0.2.0 ledger can follow the app data to its current release', { skip: !(existsSync(archive) && existsSync(KB)) && 'archive or app data not present' }, () => {
  const w = world(); mkdirSync(w.f.dataDir, { recursive: true });
  cpSync(archive, w.f.dataDir, { recursive: true }); w.f.reload();
  importHv(w.f, { kb: KB, excluded: EXCLUDED, allowRemovals: true });
  const fresh = world(); importHv(fresh.f, { kb: KB, excluded: EXCLUDED });
  const view = (x: World) => [...x.f.state.claims.values()].filter((c) => !c.withdrawn).map((c) => JSON.stringify([c.subject, c.path, c.context, c.text, c.unknownReason, c.sourceIds])).sort();
  assert.deepEqual(view(w), view(fresh));
  const pick = (o: any) => { const { id, title, url, locator, doi, isbn, notes, name, category, aliases, epoch, tags, deps, inputs, outputs, tools } = o; return JSON.stringify({ id, title, url, locator, doi, isbn, notes, name, category, aliases, epoch, tags, deps, inputs, outputs, tools }); };
  for (const key of ['sources', 'terms', 'nodes'] as const) for (const [id, rec] of fresh.f.state[key]) assert.equal(pick(w.f.state[key].get(id)), pick(rec), id);
  assert.equal((importHv(w.f, { kb: KB, excluded: EXCLUDED }) as any).written, false);
});
