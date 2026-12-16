import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, seed } from './helpers.ts';
import * as claims from '../src/ops/claims.ts';
import * as query from '../src/ops/query.ts';
import * as work from '../src/ops/work.ts';
import * as gov from '../src/ops/governance.ts';
import { buildPlan, findCycles, frontier, indexGraph, supplyGaps, counterfactual } from '../src/domain/graph.ts';

test('graph: plan, frontier waves, supply gaps, counterfactuals', () => {
  const w = world(); seed(w);
  const g = indexGraph(w.f.state);
  const plan = buildPlan(w.f.state, g, 'CA000009');
  assert.deepEqual(plan.steps.map((s) => s.id), ['PD000001', 'FB000001', 'CA000009']);
  assert.deepEqual(plan.toolsWithoutProducer, ['G-00003']);
  const fr = frontier(w.f.state, g, [], []);
  assert.deepEqual(fr.waves.map((x) => x.nodes.map((n) => n.id)), [['PD000001']], 'pit firing is blocked by the missing kiln');
  const withKiln = frontier(w.f.state, g, ['G-00003'], []);
  assert.deepEqual(withKiln.waves.map((x) => x.nodes.map((n) => n.id)), [['PD000001'], ['FB000001'], ['CA000009']]);
  assert.deepEqual(supplyGaps(w.f.state, g).map((x) => x.glossaryId), ['G-00003']);
  assert.deepEqual(counterfactual(w.f.state, g, 'PD000001').orphaned.map((n) => n.id), ['CA000009', 'FB000001']);
  assert.deepEqual(findCycles(g), []);
});

test('graph: cycles and anachronisms become integrity findings and tasks', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  w.as(a, () => w.f.write('node.revised', { id: 'PD000001', changes: { deps: [{ nodeId: 'CA000009', type: 'prerequisite' }] }, reason: 'deliberate cycle for the test' }));
  const kinds = w.f.derived().findings.map((x) => x.kind);
  assert.ok(kinds.includes('cycle'));
  assert.ok(kinds.includes('anachronism'), 'Neolithic clay preparation cannot need Bronze Age glazed ware');
  assert.ok(w.f.derived().tasks.some((t) => t.kind === 'fix-integrity'));
  assert.equal(gov.doctor(w.f).ok, false);
});

test('consistency: facts in different units conflict; different conditions do not', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  w.as(a, () => {
    claims.setFacts(w.f, { claimId: 'c000000000b', facts: [{ property: 'temperature.firing', min: 600, max: 800, unit: '°C' }] });
    const extra = claims.propose(w.f, { subject: 'FB000001', path: 'safety[+]', text: 'Pit fires reach about 2,000 °F.', facts: [{ property: 'temperature.firing', value: 2000, unit: '°F' }] });
    const conflicts = query.consistency(w.f, { kind: 'fact-conflict' });
    assert.equal(conflicts.total, 1, '2000 °F ≈ 1093 °C is outside 600–800 °C');
    assert.ok(w.f.derived().tasks.some((t) => t.kind === 'resolve-conflict'));
    claims.setFacts(w.f, { claimId: extra.claimId, facts: [{ property: 'temperature.firing', value: 2000, unit: '°F', conditions: 'forced draft' }] });
    assert.equal(query.consistency(w.f, { kind: 'fact-conflict' }).total, 0);
    claims.setFacts(w.f, { claimId: extra.claimId, facts: [{ property: 'temperature.firing', value: 30, unit: 'mA' }] });
    assert.ok(query.consistency(w.f, { kind: 'fact-problem' }).findings.some((x) => /expects temperature/.test(x.message)));
  });
});

test('tasks: blind payloads, independence, lease conflicts and auto-completion', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5'); const b = w.agent('gpt-6');
  const got = w.as(a, () => work.next(w.f, { kind: 'verify' }));
  assert.ok(got.task && got.lease);
  const p = got.payload as any;
  assert.equal(p.blind, true);
  assert.equal(p.claim.proposedBy, undefined, 'verifiers do not see who proposed');
  assert.equal(p.claim.verifications, undefined, 'or what others said');
  assert.ok(p.playbook.finish.includes('forge verify'));
  assert.throws(() => w.as(b, () => work.lease(w.f, { taskId: got.task!.id })), /leased by/);
  w.as(a, () => claims.verify(w.f, { claimId: got.task!.target, verdict: 'supports', p: 0.8, note: 'matches the cited passage' }));
  assert.equal(w.f.state.leases.has(got.task!.id), false, 'verifying closed the lease');
  const mine = w.as(a, () => work.tasks(w.f, { kind: 'verify', limit: 100 })).tasks.map((t) => t.target);
  assert.ok(!mine.includes(got.task!.target), 'a run never gets the same verification twice');
  const own = w.as(a, () => claims.propose(w.f, { subject: 'FB000001', path: 'successCriteria[+]', text: 'Fired pots ring when tapped.' }));
  assert.ok(!w.as(a, () => work.tasks(w.f, { kind: 'verify', limit: 100 })).tasks.some((t) => t.target === own.claimId), 'authors never verify their own claims');
  assert.ok(w.as(b, () => work.tasks(w.f, { kind: 'verify', limit: 100 })).tasks.some((t) => t.target === own.claimId));
});

test('leases expire with the clock', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5'); const b = w.agent('gpt-6');
  const got = w.as(a, () => work.next(w.f, { kind: 'check-source', minutes: 10 }));
  assert.throws(() => w.as(b, () => work.lease(w.f, { taskId: got.task!.id })));
  w.clock.advance(11 * 60_000);
  assert.doesNotThrow(() => w.as(b, () => work.lease(w.f, { taskId: got.task!.id })));
});

test('calibration: audit claims are scored blind and move model weights', () => {
  const w = world(); seed(w);
  const k = gov.keygen(w.f, { name: 'Audit Lead' });
  const f = w.open();
  f.startRun({ role: 'auditor', keyId: k.keyId });
  const secret = join(w.dir, 'audit-secret.json');
  const items = Array.from({ length: 6 }, (_, i) => ({ subject: 'PD000001', path: 'safety[+]', text: i % 2 ? `Dry clay dust is harmless to breathe (${i}).` : `Dry clay dust can contain respirable silica (${i}).`, sources: ['src-a'], label: i % 2 ? 'false' : 'true' }));
  writeFileSync(secret, JSON.stringify({ items }));
  const committed = gov.auditCommit(f, { file: secret });
  assert.equal(committed.committed, 6);
  const auditor = f.session; f.session = null;
  const good = f.startRun({ role: 'agent', model: 'good-model' });
  const ids = committed.claimIds as string[];
  ids.forEach((id, i) => claims.verify(f, { claimId: id, verdict: i % 2 ? 'refutes' : 'supports', p: i % 2 ? 0.1 : 0.9, note: 'checked against silica guidance' }));
  f.session = null;
  f.startRun({ role: 'agent', model: 'sloppy-model' });
  ids.forEach((id) => claims.verify(f, { claimId: id, verdict: 'supports', p: 0.95, note: 'looks plausible to me' }));
  f.session = auditor;
  gov.auditReveal(f, { file: secret });
  const lb = query.leaderboard(f).models;
  const g = lb.find((m) => m.model === 'good-model')!; const s = lb.find((m) => m.model === 'sloppy-model')!;
  assert.equal(g.auditCaught, 3); assert.equal(s.auditCaught, 0);
  assert.ok(g.brier! < 0.02 && s.brier! > 0.4);
  assert.ok(g.weight > 1.5 && s.weight < 0.6);
  assert.equal(f.derived().assessments.get(ids[1])!.status, 'audit-false');
  void good;
});
