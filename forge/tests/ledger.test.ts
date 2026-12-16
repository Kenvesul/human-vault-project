import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonical, sha256 } from '../src/core/canonical.ts';
import { loadLedger, orderEvents } from '../src/core/ledger.ts';
import { world, seed } from './helpers.ts';

test('canonical JSON sorts keys, drops undefined and rejects non-finite numbers', () => {
  assert.equal(canonical({ b: 1, a: [3, { d: undefined, c: 'x' }] }), '{"a":[3,{"c":"x"}],"b":1}');
  assert.throws(() => canonical({ x: Infinity }));
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('ledger round-trips through disk and verifies every signature', () => {
  const w = world(); seed(w);
  const r = loadLedger(w.f.dataDir);
  assert.equal(r.problems.length, 0);
  assert.equal(r.events.length, w.f.events.length);
  assert.equal(r.heads.length, 1);
  const reopened = w.open();
  assert.equal(reopened.state.claims.size, 4);
  assert.equal(reopened.state.nodes.size, 3);
});

test('tampering with an event is detected as a hash error', () => {
  const w = world(); seed(w);
  const file = join(w.f.dataDir, readdirSync(w.f.dataDir)[0]);
  const text = readFileSync(file, 'utf8').replace('Knead clay', 'Knead sand');
  writeFileSync(file, text);
  const r = loadLedger(w.f.dataDir);
  assert.ok(r.problems.some((p) => p.code === 'ledger.hash'));
});

test('a re-hashed forgery fails the signature check', () => {
  const w = world(); seed(w);
  const file = join(w.f.dataDir, readdirSync(w.f.dataDir)[0]);
  const lines = readFileSync(file, 'utf8').trim().split('\n');
  const e = JSON.parse(lines[5]);
  e.payload.title = 'Forged';
  const { id, sig, ...body } = e;
  e.id = sha256(canonical({ v: body.v, run: body.run, seq: body.seq, ts: body.ts, type: body.type, parents: body.parents, payload: body.payload }));
  lines[5] = JSON.stringify(e);
  writeFileSync(file, lines.join('\n') + '\n');
  const r = loadLedger(w.f.dataDir);
  assert.ok(r.problems.some((p) => p.code === 'ledger.signature'));
});

test('topological order is deterministic and puts parents first', () => {
  const mk = (id: string, ts: string, parents: string[]) => ({ v: 1 as const, id, run: 'r', seq: 1, ts, type: 'x', parents, payload: {}, sig: '' });
  const a = mk('a', '2026-01-01T00:00:03Z', []);
  const b = mk('b', '2026-01-01T00:00:01Z', ['a']);
  const c = mk('c', '2026-01-01T00:00:02Z', []);
  const d = mk('d', '2026-01-01T00:00:00Z', ['zz']);
  const { ordered, orphans } = orderEvents([b, d, a, c]);
  assert.deepEqual(ordered.map((e) => e.id), ['c', 'a', 'b']);
  assert.deepEqual(orphans.map((e) => e.id), ['d']);
});

test('parallel runs write separate files and merge into one causal history', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  const b = w.agent('gpt-6');
  w.as(a, () => w.f.write('note.posted', { text: 'from a' }));
  w.as(b, () => w.f.write('note.posted', { text: 'from b' }));
  const files = readdirSync(w.f.dataDir).filter((x) => x.endsWith('.jsonl'));
  assert.equal(files.length, 3);
  const re = w.open();
  assert.equal(re.problems.length, 0);
  assert.deepEqual(re.state.notes.map((n) => n.text).sort(), ['from a', 'from b']);
});

test('a rejected write leaves no trace in memory or on disk', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  const before = { events: w.f.events.length, version: w.f.state.version, rejections: w.f.state.rejections.length };
  assert.throws(() => w.as(a, () => w.f.write('claim.verified', { claimId: 'c000000000a', rev: 1, verdict: 'supports', p: 0.2, note: 'contradictory verdict' })), /p ≥ 0.5/);
  assert.equal(w.f.events.length, before.events);
  assert.equal(w.f.state.version, before.version);
  assert.equal(w.f.state.rejections.length, before.rejections);
  assert.equal(w.open().events.length, before.events);
});
