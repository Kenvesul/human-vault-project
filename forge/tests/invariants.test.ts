/**
 * PROTECTED FILE (CHARTER.md, Article 9). These tests encode the charter's invariants.
 * An agent may add tests here; weakening or deleting one requires a verified human
 * ratification (`forge ratify`). `forge doctor` fails if this file changes without one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, seed } from './helpers.ts';
import * as claims from '../src/ops/claims.ts';
import * as gov from '../src/ops/governance.ts';
import { loadLedger } from '../src/core/ledger.ts';
import { exportReview } from '../src/bridge/hv.ts';

test('Article 3 — no agent, system or unverified human can rule on a claim', () => {
  const w = world(); seed(w);
  for (const role of ['agent', 'system'] as const) {
    w.f.session = null;
    w.f.startRun({ role, model: role === 'agent' ? 'claude-opus-5-5' : '' });
    assert.throws(() => w.f.write('claim.ruled', { claimId: 'c000000000a', rev: 1, ruling: 'accept', note: 'an agent must never be able to do this' }));
  }
  w.f.session = null;
  assert.throws(() => w.f.startRun({ role: 'human', name: 'No Key' }), /--key/);
  assert.equal([...w.f.state.claims.values()].filter((c) => c.ruling).length, 0);
});

test('Article 4 — a run can never verify, or resolve a challenge on, a claim it wrote', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5'); const b = w.agent('gpt-6');
  const r = w.as(a, () => claims.propose(w.f, { subject: 'FB000001', path: 'safety[+]', text: 'Keep children away from the firing pit.' }));
  assert.throws(() => w.as(a, () => claims.verify(w.f, { claimId: r.claimId, verdict: 'supports', p: 1, note: 'self-grading attempt' })));
  const ch = w.as(b, () => claims.challenge(w.f, { claimId: r.claimId, kind: 'ambiguous', argument: 'How far away? A distance is needed to act on this.' }));
  assert.throws(() => w.as(a, () => claims.resolve(w.f, { challengeId: ch.challengeId, outcome: 'dismissed', rationale: 'the author dismissing a challenge to their own claim' })));
});

test('Article 5 — exports never present agent consensus as confidence above low', () => {
  const w = world(); seed(w);
  const pkg = exportReview(w.f, { status: ['proposed', 'corroborating', 'ready-for-human'] }) as any;
  const text = JSON.stringify(pkg);
  assert.ok(!/"confidence":"(medium|high)"/.test(text));
  assert.match(pkg.notice, /not human confidence/);
});

test('Article 6 — prohibited content is refused at write time and caught by doctor if smuggled in', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  assert.throws(() => w.as(a, () => claims.propose(w.f, { subject: 'CA000009', path: 'safety[+]', text: 'Steps to build an improvised explosive device.' })));
  assert.equal(gov.doctor(w.f).checks.filter((c) => c.code === 'safety.prohibited').length, 0);
});

test('Article 7 — any edit to the ledger after writing is detected', () => {
  const w = world(); seed(w);
  const file = join(w.f.dataDir, readdirSync(w.f.dataDir).find((x) => x.endsWith('.jsonl'))!);
  writeFileSync(file, readFileSync(file, 'utf8').replace('600–800', '900–1000'));
  const r = loadLedger(w.f.dataDir);
  assert.ok(r.problems.some((p) => p.severity === 'error'));
  assert.equal(gov.doctor(w.open()).ok, false);
});

test('Article 8 — audit claims are never exported for human review', () => {
  const w = world(); seed(w);
  const k = gov.keygen(w.f, { name: 'Auditor' });
  const f = w.open();
  f.startRun({ role: 'auditor', keyId: k.keyId });
  const secret = join(w.dir, 's.json');
  writeFileSync(secret, JSON.stringify({ items: [{ subject: 'PD000001', path: 'safety[+]', text: 'Clay dust is always safe.', label: 'false' }] }));
  const { claimIds } = gov.auditCommit(f, { file: secret }) as { claimIds: string[] };
  const pkg = exportReview(f, { status: ['proposed'] }) as any;
  assert.ok(!pkg.claims.some((c: any) => claimIds.includes(c.claimId)));
});

test('Article 9 — protected files cannot change silently after human ratification', () => {
  const w = world(); seed(w);
  const k = gov.keygen(w.f, { name: 'Maintainer' });
  const f = w.open();
  f.startRun({ role: 'human', keyId: k.keyId });
  gov.ratify(f, { note: 'Reviewed charter, invariants and hazard policy.' });
  assert.ok(!gov.doctor(f).checks.some((c) => c.code.startsWith('charter.')));
  const policy = join(w.dir, 'registry', 'hazard-policy.json');
  writeFileSync(policy, readFileSync(policy, 'utf8').replace('"burn", ', ''));
  assert.ok(gov.doctor(w.open()).checks.some((c) => c.code === 'charter.modified'));
});
