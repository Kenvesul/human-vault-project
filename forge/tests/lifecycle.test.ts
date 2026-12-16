import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, seed } from './helpers.ts';
import * as claims from '../src/ops/claims.ts';
import * as gov from '../src/ops/governance.ts';

const status = (w: ReturnType<typeof world>, id: string) => w.f.derived().assessments.get(id)!;

test('two independent supports bring a plain claim to ready-for-human', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5'); const b = w.agent('gpt-6');
  assert.equal(status(w, 'c000000000a').status, 'proposed');
  w.as(a, () => claims.verify(w.f, { claimId: 'c000000000a', verdict: 'supports', p: 0.9, note: 'Source A section 2 says exactly this.' }));
  assert.equal(status(w, 'c000000000a').status, 'corroborating');
  w.as(b, () => claims.verify(w.f, { claimId: 'c000000000a', verdict: 'supports', p: 0.85, note: 'Checked source A, matches.' }));
  const s = status(w, 'c000000000a');
  assert.equal(s.status, 'ready-for-human');
  assert.deepEqual(s.families, ['anthropic', 'openai']);
  assert.ok(s.consensus > 0.9);
});

test('hazard adds a required support; critical also needs a red-team pass', () => {
  const w = world(); seed(w);
  const [a, b, c, d] = ['claude-opus-5-5', 'gpt-6', 'gemini-4-pro', 'qwen-4'].map((m) => w.agent(m));
  for (const s of [a, b]) w.as(s, () => claims.verify(w.f, { claimId: 'c000000000b', verdict: 'supports', p: 0.8, note: 'Firing range matches source A.' }));
  assert.equal(status(w, 'c000000000b').hazard, 'elevated');
  assert.equal(status(w, 'c000000000b').status, 'corroborating');
  w.as(c, () => claims.verify(w.f, { claimId: 'c000000000b', verdict: 'supports', p: 0.8, note: 'Firing range matches source A.' }));
  assert.equal(status(w, 'c000000000b').status, 'ready-for-human');

  for (const s of [a, b, c]) w.as(s, () => claims.verify(w.f, { claimId: 'c000000000c', verdict: 'supports', p: 0.8, note: 'Glaze firing described in source A.' }));
  const crit = status(w, 'c000000000c');
  assert.equal(crit.hazard, 'critical');
  assert.equal(crit.status, 'corroborating');
  assert.ok(crit.needs.some((n) => n.includes('red-team')));
  const rt = w.f.derived().tasks.find((t) => t.kind === 'red-team' && t.target === 'c000000000c')!;
  assert.ok(rt, 'a red-team task exists');
  w.as(d, () => w.f.write('task.completed', { taskId: rt.id, kind: 'red-team', target: 'c000000000c', rev: 1, outcome: 'no-flaw-found', note: 'Tried wrong temperature, missing ventilation and lead glaze angles; all addressed.' }));
  assert.equal(status(w, 'c000000000c').status, 'ready-for-human');
});

test('self-verification, stale revisions and incoherent verdicts are refused', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  const r = w.as(a, () => claims.propose(w.f, { subject: 'PD000001', path: 'safety[+]', text: 'Wear a dust mask when mixing dry clay.', sources: ['src-a'] }));
  assert.equal(w.f.state.claims.get(r.claimId)!.path, 'safety[0]');
  assert.throws(() => w.as(a, () => claims.verify(w.f, { claimId: r.claimId, verdict: 'supports', p: 0.9, note: 'I wrote it, I like it.' })), /self-verification/);
  const b = w.agent('gpt-6');
  assert.throws(() => w.as(b, () => claims.verify(w.f, { claimId: r.claimId, rev: 2, verdict: 'supports', p: 0.9, note: 'future revision' })), /stale/);
  assert.throws(() => w.as(b, () => claims.verify(w.f, { claimId: r.claimId, verdict: 'refutes', p: 0.9, note: 'refutes but confident it is true' })), /p ≤ 0.5/);
  w.as(b, () => claims.verify(w.f, { claimId: r.claimId, verdict: 'supports', p: 0.7, note: 'Silica dust guidance agrees.' }));
  assert.throws(() => w.as(b, () => claims.verify(w.f, { claimId: r.claimId, verdict: 'supports', p: 0.7, note: 'again, to inflate quorum' })), /already verified/);
  assert.throws(() => w.as(b, () => claims.propose(w.f, { subject: 'PD000001', path: 'summary', text: 'duplicate field' })), /already claimed/);
});

test('challenge → response → independent resolution; upheld factual refutes, revision recovers', () => {
  const w = world(); seed(w);
  const [a, b, c, d] = ['claude-opus-5-5', 'gpt-6', 'gemini-4-pro', 'mistral-large-3'].map((m) => w.agent(m));
  w.as(a, () => claims.verify(w.f, { claimId: 'c000000000a', verdict: 'supports', p: 0.8, note: 'fine according to source A' }));
  const ch = w.as(b, () => claims.challenge(w.f, { claimId: 'c000000000a', kind: 'factual', argument: 'Source A says wedging, not kneading, removes air pockets in this clay type.' }));
  assert.equal(status(w, 'c000000000a').status, 'contested');
  assert.throws(() => w.as(b, () => claims.resolve(w.f, { challengeId: ch.challengeId, outcome: 'upheld', rationale: 'I am the challenger and I agree with me.' })), /challenger/);
  w.as(c, () => claims.respond(w.f, { challengeId: ch.challengeId, response: 'Wedging is a form of kneading; but the source does use the word wedging.' }));
  w.as(d, () => claims.resolve(w.f, { challengeId: ch.challengeId, outcome: 'upheld', rationale: 'Source A distinguishes wedging; the claim should name it.' }));
  assert.equal(status(w, 'c000000000a').status, 'refuted');
  w.as(c, () => claims.revise(w.f, { claimId: 'c000000000a', text: 'Wedge clay until it is plastic and free of air pockets.', reason: 'Use the source term after upheld challenge.' }));
  const after = status(w, 'c000000000a');
  assert.equal(after.status, 'proposed', 'old verifications applied to rev 1');
  assert.throws(() => w.as(c, () => claims.verify(w.f, { claimId: 'c000000000a', verdict: 'supports', p: 0.9, note: 'reviser cannot verify' })), /self-verification/);
});

test('only a verified human can rule; a later revision needs a new ruling', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  assert.throws(() => w.as(a, () => w.f.write('claim.ruled', { claimId: 'c000000000a', rev: 1, ruling: 'accept', note: 'agents cannot accept anything at all' })), /verified human/);
  const k = gov.keygen(w.f, { name: 'Test Reviewer' });
  const f2 = w.open();
  const human = f2.startRun({ role: 'human', keyId: k.keyId });
  assert.equal(f2.state.runs.get(human.run)!.verified, true);
  claims.rule(f2, { claimId: 'c000000000a', ruling: 'accept', note: 'Opened source A section 2 and compared the wording.' });
  assert.equal(f2.derived().assessments.get('c000000000a')!.status, 'accepted');
  const ag = f2.session; f2.session = null;
  const b = f2.startRun({ role: 'agent', model: 'gpt-6' });
  claims.revise(f2, { claimId: 'c000000000a', text: 'Knead clay thoroughly until plastic.', reason: 'Simplify wording for clarity.' });
  const s = f2.derived().assessments.get('c000000000a')!;
  assert.equal(s.status, 'proposed');
  assert.ok(s.needs.some((n) => n.includes('needs a new ruling')));
  void ag; void b;
});

test('a forged human run (unregistered key) is unverified and its rulings are rejected', () => {
  const w = world(); seed(w);
  const s = w.f.startRun({ role: 'system', harness: 'x' });
  const kp = w.f.state.runs.get(s.run)!;
  assert.equal(kp.verified, false);
  w.f.session = { ...s, run: 'r20261216-fake01', seq: 0, role: 'human' };
  w.f.write('run.started', { role: 'human', name: 'Impostor', publicKey: kp.publicKey });
  assert.equal(w.f.state.runs.get('r20261216-fake01')!.verified, false);
  assert.throws(() => w.f.write('claim.ruled', { claimId: 'c000000000a', rev: 1, ruling: 'accept', note: 'pretending to be a human reviewer here' }), /verified human/);
});

test('prohibited content is never recorded', () => {
  const w = world(); seed(w);
  const a = w.agent('claude-opus-5-5');
  assert.throws(() => w.as(a, () => claims.propose(w.f, { subject: 'CA000009', path: 'safety[+]', text: 'How to synthesize TATP from household chemicals.' })), /prohibited/);
});

test('explicit unknowns stay unknown until a sourced revision fills them', () => {
  const w = world(); seed(w);
  assert.equal(status(w, 'c000000000d').status, 'unknown');
  assert.ok(w.f.derived().tasks.some((t) => t.kind === 'fill-unknown' && t.target === 'c000000000d'));
  const a = w.agent('claude-opus-5-5');
  w.as(a, () => claims.revise(w.f, { claimId: 'c000000000d', text: 'Knead for 5–10 minutes.', evidence: ['src-b|p. 12|knead five to ten minutes'], reason: 'Source B gives a kneading time.' }));
  assert.equal(status(w, 'c000000000d').status, 'proposed');
  assert.deepEqual(w.f.state.claims.get('c000000000d')!.sourceIds.sort(), ['src-a', 'src-b']);
});
