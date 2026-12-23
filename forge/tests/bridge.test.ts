import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, KB, EXCLUDED } from './helpers.ts';
import { importHv, exportReview, exportHvPatch, hvClaimId } from '../src/bridge/hv.ts';
import * as claims from '../src/ops/claims.ts';
import * as work from '../src/ops/work.ts';
import * as gov from '../src/ops/governance.ts';
import { renderReport } from '../src/interfaces/report.ts';

const haveKb = existsSync(KB);

test('imports the Human Vault knowledge base faithfully and idempotently', { skip: !haveKb && 'App knowledge base not present' }, () => {
  const w = world();
  const r = importHv(w.f, { kb: KB, excluded: EXCLUDED });
  const vault = JSON.parse(readFileSync(KB, 'utf8')).vault;
  const latest = new Map<string, any>();
  for (const n of vault.nodes) if (!latest.has(n.id) || latest.get(n.id).version < n.version) latest.set(n.id, n);
  const liveNodes = new Set([...latest.values()].filter((n: any) => !n.archived).map((n: any) => n.id));
  assert.equal(r.imported.nodes, liveNodes.size);
  assert.equal(r.imported.sources, vault.sources.length);
  assert.ok(r.imported.claims > 1000);
  assert.equal(w.f.problems.length, 0);
  assert.equal(w.f.state.rejections.length, 0, JSON.stringify(w.f.state.rejections.slice(0, 3)));
  const again = importHv(w.f, { kb: KB, excluded: EXCLUDED });
  assert.equal(again.imported.claims, 0);
  assert.equal(again.imported.nodes, 0);
  assert.equal(again.written, false);
  const pb = w.f.state.claims.get(hvClaimId('PB000002', 'summary'))!;
  assert.ok(pb.text);
  assert.equal(pb.text, latest.get('PB000002').summary.text);
  assert.equal(pb.origin, 'ai-inferred');
  assert.equal(pb.legacy!.confidence, 'low');
  const excluded = JSON.parse(readFileSync(EXCLUDED, 'utf8')).excluded.filter((x: any) => liveNodes.has(x.id));
  for (const x of excluded) assert.equal(w.f.state.nodes.get(x.id)!.hazard.level, 'critical', x.id);
  const d = gov.doctor(w.f);
  assert.equal(d.summary.errors, 0, JSON.stringify(d.checks.filter((c) => c.severity === 'error').slice(0, 3)));
  assert.match(renderReport(w.f), /Observatory/);
  const st = work.status(w.f);
  assert.ok(st.tasks.byKind.verify > 1000);
});

test('review export carries full dossiers and never includes audit claims', { skip: !haveKb && 'App knowledge base not present' }, () => {
  const w = world();
  importHv(w.f, { kb: KB, excluded: EXCLUDED });
  const id = hvClaimId('PB000002', 'summary');
  const runs = ['claude-opus-5-5', 'gpt-6', 'gemini-4-pro'].map((model) => { const s = w.f.startRun({ role: 'agent', model }); w.f.session = null; return s; });
  for (const s of runs) { w.f.session = s; claims.verify(w.f, { claimId: id, verdict: 'supports', p: 0.8, note: 'Bergfjord 2012 describes reverse-wrap two-ply cord.' }); }
  assert.equal(w.f.derived().assessments.get(id)!.status, 'ready-for-human', 'load-bearing is a hazard term: three supports needed');
  const pkg = exportReview(w.f, {}) as any;
  assert.equal(pkg.format, 'human-vault-forge-review-package');
  assert.ok(pkg.claims.some((c: any) => c.claimId === id));
  assert.match(pkg.notice, /not human confidence/);
});

test('experimental HV patch writes revised claims as new revisions capped at low confidence', { skip: !haveKb && 'App knowledge base not present' }, () => {
  const w = world();
  importHv(w.f, { kb: KB, excluded: EXCLUDED });
  const id = w.f.state.byKey.get('PB000002#outputs[0].specification')!;
  const author = w.f.startRun({ role: 'agent', model: 'claude-opus-5-5' });
  claims.revise(w.f, { claimId: id, text: 'Balanced 3–5 mm two-ply cordage for bow-drill strings and light lashings.', reason: 'Narrow the use to what the sources test.' });
  w.f.session = null;
  for (const m of ['gpt-6', 'gemini-4-pro']) { w.f.startRun({ role: 'agent', model: m }); claims.verify(w.f, { claimId: id, verdict: 'supports', p: 0.75, note: 'Diameter and use match Bodros tensile tests.' }); w.f.session = null; }
  assert.equal(w.f.derived().assessments.get(id)!.status, 'ready-for-human');
  const out = join(w.dir, 'patch.json');
  const r = exportHvPatch(w.f, { kb: KB, out }) as any;
  assert.equal(r.nodes, 1);
  const patch = JSON.parse(readFileSync(out, 'utf8'));
  const node = patch.vault.nodes[0];
  const base = JSON.parse(readFileSync(KB, 'utf8')).vault.nodes.filter((n: any) => n.id === 'PB000002').sort((x: any, y: any) => y.version - x.version)[0];
  assert.equal(node.id, 'PB000002');
  assert.equal(node.version, base.version + 1);
  assert.notEqual(node.revisionId, base.revisionId);
  const spec = node.outputs[0].specification;
  assert.match(spec.text, /light lashings/);
  assert.equal(spec.confidence, 'low');
  assert.equal(spec.acceptedBy, '');
  assert.equal(spec.origin, 'ai-inferred');
  assert.equal(spec.modelVersion, 'claude-opus-5-5');
  void author;
});
