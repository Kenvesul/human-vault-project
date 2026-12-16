import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomHex, sha256, shortHash, textFingerprint } from '../core/canonical.ts';
import { newKeyPair } from '../core/keys.ts';
import type { Problem } from '../core/types.ts';
import type { Forge } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { prohibitedMatch } from '../domain/hazard.ts';
import { findCycles } from '../domain/graph.ts';
import { newClaimId, requireText, resolvePath } from './common.ts';

/** Every invariant Forge promises, checked against the live ledger. Exit code 1 if any error. */
export function doctor(f: Forge) {
  const checks: Problem[] = [...f.problems];
  const st = f.state;
  const d = f.derived();

  for (const r of st.rejections) checks.push({ severity: 'warning', code: 'ledger.rejected', message: `event ${r.eventId.slice(0, 12)} (${r.type}) by ${r.run} had no effect: ${r.reason}`, ref: r.eventId });

  for (const r of st.runs.values()) {
    if ((r.role === 'human' || r.role === 'auditor') && !r.verified) checks.push({ severity: 'error', code: 'identity.unverified-human', message: `run ${r.id} claims role ${r.role} (${r.name}) but its key is not registered in keys/humans/`, ref: r.id });
  }

  for (const c of st.claims.values()) {
    for (const h of c.history) {
      const hit = prohibitedMatch(f.hazardPolicy, h.text);
      if (hit) checks.push({ severity: 'error', code: 'safety.prohibited', message: `claim ${c.id} rev ${h.rev} matches prohibited pattern ${hit}`, ref: c.id });
    }
    if (c.ruling) {
      const run = st.runs.get(c.ruling.run);
      if (!run || run.role !== 'human' || !run.verified) checks.push({ severity: 'error', code: 'gate.ruling', message: `claim ${c.id} has a ruling from a run that is not a verified human`, ref: c.id });
    }
    for (const v of c.verifications) {
      if (c.history.some((h) => h.by === v.run && h.rev <= v.rev) || c.proposedBy === v.run) checks.push({ severity: 'error', code: 'gate.self-verification', message: `claim ${c.id} has a verification by one of its authors`, ref: c.id });
    }
    const conf = c.legacy?.confidence;
    if (c.origin === 'ai-inferred' && (conf === 'medium' || conf === 'high') && !c.legacy?.acceptedBy) {
      checks.push({ severity: 'warning', code: 'hv.ai-confidence', message: `claim ${c.id} was imported with AI-set confidence "${conf}"; Human Vault caps unaccepted AI claims at low and Forge exports them as low`, ref: c.id });
    }
  }

  for (const cyc of findCycles(d.graph)) checks.push({ severity: 'error', code: 'graph.cycle', message: `prerequisite cycle ${cyc.join(' → ')}` });
  const conflicts = d.findings.filter((x) => x.kind === 'fact-conflict').length;
  if (conflicts) checks.push({ severity: 'warning', code: 'consistency.conflicts', message: `${conflicts} fact conflict(s): run \`forge consistency --kind fact-conflict\`` });
  const dangling = d.findings.filter((x) => x.kind === 'dangling').length;
  if (dangling) checks.push({ severity: 'warning', code: 'graph.dangling', message: `${dangling} dangling reference(s)` });

  const ratified = protectedStatus(f);
  if (!ratified.ratification) checks.push({ severity: 'warning', code: 'charter.unratified', message: 'protected files have never been ratified by a verified human (forge keygen, then forge register --role human, then forge ratify)' });
  for (const p of ratified.files) {
    if (!p.exists) checks.push({ severity: 'error', code: 'charter.missing', message: `protected file ${p.path} is missing` });
    else if (ratified.ratification && p.ratified !== p.current) checks.push({ severity: 'error', code: 'charter.modified', message: `protected file ${p.path} changed since the last human ratification (${ratified.ratification.reviewer}, ${ratified.ratification.ts})` });
  }

  const open = [...st.audit.commitments].length - st.audit.revealed.size;
  if (open > 0) checks.push({ severity: 'info', code: 'audit.pending', message: `${open} audit commitment(s) not yet revealed` });

  const errors = checks.filter((c) => c.severity === 'error');
  const warnings = checks.filter((c) => c.severity === 'warning');
  return {
    ok: errors.length === 0,
    summary: { errors: errors.length, warnings: warnings.length, info: checks.length - errors.length - warnings.length, events: st.eventCount, claims: st.claims.size },
    checks: checks.slice(0, 500),
  };
}

export function protectedStatus(f: Forge) {
  const last = [...f.state.ratifications].reverse().find((r) => { const run = f.state.runs.get(r.run); return run?.role === 'human' && run.verified; });
  const files = f.config.protectedFiles.map((p) => {
    const abs = join(f.root, p);
    const exists = existsSync(abs);
    return { path: p, exists, current: exists ? textFingerprint(readFileSync(abs, 'utf8')) : '', ratified: last?.files[p] };
  });
  return { ratification: last ?? null, files };
}

export function keygen(f: Forge, a: { name: string; orcid?: string }) {
  const name = requireText(a.name, 'name', 2);
  const kp = newKeyPair();
  const keyId = 'k' + shortHash(kp.publicKey, 10);
  mkdirSync(f.keysDir, { recursive: true });
  const privatePath = join(f.keysDir, `${keyId}.pem`);
  writeFileSync(privatePath, kp.privateKey, { encoding: 'utf8', mode: 0o600 });
  const pubDir = join(f.root, 'keys', 'humans');
  mkdirSync(pubDir, { recursive: true });
  const record = { keyId, name, orcid: a.orcid || undefined, publicKey: kp.publicKey, createdAt: new Date(f.now()).toISOString() };
  writeFileSync(join(pubDir, `${keyId}.json`), JSON.stringify(record, null, 2) + '\n', 'utf8');
  return {
    keyId, privateKey: privatePath, publicRecord: `keys/humans/${keyId}.json`,
    next: ['Commit the public record (keys/humans/…json). Never commit or share the .pem file.', `forge register --role human --key ${keyId}`, 'forge ratify --note "..."  |  forge rule <claimId> accept --note "..."'],
    warning: 'AI agents must never run keygen or read ~/.forge/keys: the human gate depends on it (CHARTER Article 3).',
  };
}

export function ratify(f: Forge, a: { note: string }) {
  const s = f.requireSession();
  if (s.role !== 'human') throw new ForgeError('only a verified human can ratify protected files', 'forge.forbidden');
  const files: Record<string, string> = {};
  for (const p of protectedStatus(f).files) { if (!p.exists) throw new ForgeError(`protected file ${p.path} is missing`); files[p.path] = p.current; }
  const e = f.write('charter.ratified', { files, note: requireText(a.note, 'note', 10) });
  return { event: e.id, files };
}

interface AuditItem { subject: string; path: string; text: string; sources?: string[]; context?: string; label: 'true' | 'false'; claimId?: string; salt?: string; committed?: boolean; revealed?: boolean }

/**
 * Plant audit claims (true controls and false traps) whose labels stay secret until reveal.
 * The secret file lives outside the repository; the ledger only holds salted commitments.
 */
export function auditCommit(f: Forge, a: { file: string }) {
  const s = f.requireSession();
  if (s.role !== 'auditor' && s.role !== 'human') throw new ForgeError('audit claims are planted by a verified auditor or human run', 'forge.forbidden');
  const secret = JSON.parse(readFileSync(a.file, 'utf8')) as { items: AuditItem[] };
  const fresh = secret.items.filter((it) => !it.committed);
  if (!fresh.length) return { committed: 0 };
  const commitments: string[] = [];
  f.batch(() => {
    for (const it of fresh) {
      if (it.label !== 'true' && it.label !== 'false') throw new ForgeError('each audit item needs label "true" or "false"');
      it.path = resolvePath(f, it.subject, it.path);
      it.claimId = newClaimId(f, `audit|${it.subject}|${it.path}`);
      it.salt = randomHex(16);
      f.write('claim.proposed', { claimId: it.claimId, subject: it.subject, path: it.path, kind: 'claim', context: it.context ?? '', text: it.text, sourceIds: it.sources ?? [], evidence: [], facts: [] });
      commitments.push(sha256(`${it.salt}|${it.claimId}|${it.label}`));
      it.committed = true;
    }
    f.write('audit.committed', { commitments: commitments.sort() });
  });
  writeFileSync(a.file, JSON.stringify(secret, null, 2), 'utf8');
  return { committed: fresh.length, claimIds: fresh.map((x) => x.claimId) };
}

export function auditReveal(f: Forge, a: { file: string }) {
  const s = f.requireSession();
  if (s.role !== 'auditor' && s.role !== 'human') throw new ForgeError('only a verified auditor or human can reveal audit items', 'forge.forbidden');
  const secret = JSON.parse(readFileSync(a.file, 'utf8')) as { items: AuditItem[] };
  const items = secret.items.filter((it) => it.committed && !it.revealed && it.claimId && it.salt).map((it) => ({ claimId: it.claimId!, label: it.label, salt: it.salt! }));
  if (!items.length) return { revealed: 0 };
  const e = f.write('audit.revealed', { items });
  for (const it of secret.items) if (items.some((x) => x.claimId === it.claimId)) it.revealed = true;
  writeFileSync(a.file, JSON.stringify(secret, null, 2), 'utf8');
  return { revealed: items.length, event: e.id };
}
