import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { shortHash } from '../core/canonical.ts';
import type { ClaimRec } from '../core/types.ts';
import type { Forge, Session } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { sourceDiffers } from '../core/state.ts';
import { claimDossier } from '../ops/common.ts';
import { contentKey, isDetached, planSync } from './sync.ts';
import type { AppClaim, Conflict } from './sync.ts';

/**
 * Bridge to the Human Vault app (../App). Import reads a human-vault-backup v2 file; exports
 * produce (1) a review package for humans and (2) an experimental backup-v2 patch that the
 * app's previewed, atomic import can merge as new revisions. Forge never writes into ../App.
 */

interface HvClaim { text: string | null; unknownReason: string; sourceIds: string[]; origin: string; confidence: string; contributor: string; modelVersion: string; acceptedBy: string; confidenceRationale?: string }

export const hvClaimId = (subject: string, path: string) => 'c' + shortHash(`hv|${subject}|${path}`, 10);

function* nodeClaims(n: any, termName: (id: string) => string): Generator<[string, HvClaim, string, string]> {
  yield ['summary', n.summary, 'summary', `Summary of ${n.title}`];
  for (const [i, r] of (n.inputs ?? []).entries()) yield [`inputs[${i}].specification`, r.specification, 'specification', `Input: ${termName(r.glossaryId)} (${r.quantity} ${r.unit})`];
  for (const [i, r] of (n.outputs ?? []).entries()) yield [`outputs[${i}].specification`, r.specification, 'specification', `Output: ${termName(r.glossaryId)} (${r.quantity} ${r.unit})`];
  for (const [i, s] of (n.steps ?? []).entries()) {
    yield [`steps[${i}].instructions`, s.instructions, 'instruction', `Step ${i + 1}: ${s.title}`];
    for (const sense of Object.keys(s.cues ?? {}).sort()) yield [`steps[${i}].cues.${sense}`, s.cues[sense], 'cue', `Step ${i + 1} (${s.title}): ${sense} cue`];
    for (const [j, fm] of (s.failures ?? []).entries()) for (const part of ['description', 'cause', 'resolution']) {
      yield [`steps[${i}].failures[${j}].${part}`, fm[part], 'failure', `Step ${i + 1} (${s.title}): failure ${j + 1} [${fm.severity}] ${part}`];
    }
  }
  for (const [i, c] of (n.safety ?? []).entries()) yield [`safety[${i}]`, c, 'safety', `Safety warning ${i + 1}`];
  for (const [i, c] of (n.successCriteria ?? []).entries()) yield [`successCriteria[${i}]`, c, 'success', `Success criterion ${i + 1}`];
  yield ['outputSpecification', n.outputSpecification, 'specification', 'Output specification'];
}

function* termClaims(t: any): Generator<[string, HvClaim, string, string]> {
  yield ['definition', t.definition, 'definition', `Definition of ${t.name}`];
  for (const [i, c] of (t.substitutions ?? []).entries()) yield [`substitutions[${i}]`, c, 'substitution', `Substitute for ${t.name} (${i + 1})`];
}

function latest<T extends { id: string; version: number }>(list: T[]): T[] {
  const m = new Map<string, T>();
  for (const x of list) { const p = m.get(x.id); if (!p || p.version < x.version) m.set(x.id, x); }
  return [...m.values()].sort((a, b) => a.id.localeCompare(b.id));
}

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"<>,;]+[^\s"<>,;.)])/i;
const ISBN_RE = /ISBN(?:-1[03])?:?\s*([0-9Xx][0-9Xx\s-]{8,16}[0-9Xx])/;

export function loadKb(path: string): any {
  if (!existsSync(path)) throw new ForgeError(`Human Vault knowledge base not found at ${path}`, 'forge.not-found');
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const vault = raw.vault ?? raw;
  if (!Array.isArray(vault.nodes)) throw new ForgeError('not a Human Vault backup (no vault.nodes)', 'forge.bad-input');
  return vault;
}

function withSystemSession<T>(f: Forge, fn: () => T): T {
  const saved = f.session;
  const savedFile = f.sessionFile;
  f.sessionFile = null;
  try { return fn(); } finally { f.session = saved as Session | null; f.sessionFile = savedFile; }
}

/** Thrown inside a batch to roll it back after a dry run, or when there was nothing to write. */
class Rollback extends Error {}

/** A new claim's id: readable from its field for one-per-record fields, from its text otherwise. Never reused. */
function newImportId(f: Forge, subject: string, c: AppClaim): string {
  const list = c.path.includes('[');
  for (let n = 0; ; n++) {
    const id = !list && n === 0 ? hvClaimId(subject, c.path) : 'c' + shortHash(`hv2|${subject}|${c.path.replace(/\[\d+\]/g, '[]')}|${contentKey(c)}|${n}`, 10);
    if (!f.state.claims.has(id)) return id;
  }
}

/** App claims in the exact form the ledger stores them, so unchanged ones compare equal. */
function appClaims(gen: Generator<[string, HvClaim, string, string]>, hvRev: { revisionId: string; version: number }): AppClaim[] {
  const out: AppClaim[] = [];
  for (const [path, c, kind, context] of gen) {
    if (!c || (c.text === null || c.text === '') && !c.unknownReason) continue;
    out.push({
      path, kind, context: context.slice(0, 500), text: c.text ? c.text.slice(0, 4000) : null,
      unknownReason: c.text ? '' : (c.unknownReason.length >= 10 ? c.unknownReason : `Unknown in Human Vault: ${c.unknownReason}`).slice(0, 1000),
      sourceIds: [...new Set(c.sourceIds ?? [])], origin: c.origin === 'human' ? 'human' : c.origin === 'legacy' ? 'legacy' : 'ai-inferred',
      attributedModel: (c.modelVersion || c.contributor || 'unknown').slice(0, 120),
      legacy: { confidence: c.confidence, contributor: c.contributor, modelVersion: c.modelVersion, acceptedBy: c.acceptedBy, hvRevisionId: hvRev.revisionId, hvVersion: String(hvRev.version) },
    });
  }
  return out;
}

export function importHv(f: Forge, a: { kb?: string; excluded?: string; dryRun?: boolean; allowRemovals?: boolean }) {
  const kbPath = f.resolvePath(a.kb ?? f.config.hv.knowledgeBase);
  const vault = loadKb(kbPath);
  const exclPath = f.resolvePath(a.excluded ?? f.config.hv.excludedNodes);
  const excluded = new Map<string, string>();
  if (existsSync(exclPath)) for (const x of JSON.parse(readFileSync(exclPath, 'utf8')).excluded ?? []) excluded.set(x.id, x.reason);

  const terms = latest<any>(vault.glossary ?? []).filter((t: any) => !t.archived);
  const nodes = latest<any>(vault.nodes ?? []).filter((n: any) => !n.archived);
  const termName = (id: string) => terms.find((t: any) => t.id === id)?.name ?? id;
  const counts = { sources: 0, sourcesRevised: 0, terms: 0, termsRevised: 0, nodes: 0, nodesRevised: 0, claims: 0, moved: 0, revised: 0, withdrawn: 0, unchanged: 0 };
  const conflicts: Conflict[] = [];
  const importedBefore = [...f.state.claims.values()].filter((c) => !c.withdrawn && f.state.runs.get(c.proposedBy)?.role === 'system').length;
  let run: string | undefined;

  const work = () => {
    const st = f.state;
    run = f.startRun({ role: 'system', harness: 'forge-import-hv', purpose: `import ${kbPath.split(/[\\/]/).slice(-2).join('/')} (workspace ${vault.workspaceId}, revision ${vault.revision})` }).run;
    const before = f.events.length;
    const reason = `Human Vault data changed (revision ${vault.revision})`;
    for (const s of vault.sources ?? []) {
      const have = st.sources.get(s.id);
      const hay = `${s.url} ${s.locator} ${s.notes}`;
      const fields = {
        id: s.id, title: s.title, url: s.url, kind: s.kind, authors: s.authors, locator: s.locator, license: s.license, rights: s.rights,
        doi: hay.match(DOI_RE)?.[1], isbn: hay.match(ISBN_RE)?.[1]?.replace(/\s/g, ''), counterpartOf: s.counterpartOf, notes: s.notes,
      };
      if (!have) { f.write('source.registered', fields); counts.sources++; }
      else if (sourceDiffers(have, fields)) { f.write('source.revised', { ...fields, reason }); counts.sourcesRevised++; }
    }
    for (const t of terms) {
      const have = st.terms.get(t.id);
      const fields = { id: t.id, name: t.name, category: t.category, aliases: t.aliases ?? [] };
      if (!have) { f.write('term.registered', fields); counts.terms++; }
      else if (have.name !== t.name || have.category !== t.category || JSON.stringify(have.aliases) !== JSON.stringify(fields.aliases)) { f.write('term.revised', { ...fields, reason }); counts.termsRevised++; }
    }
    for (const n of nodes) {
      const resources = (l: any[]) => (l ?? []).map((r: any) => ({ glossaryId: r.glossaryId, quantity: r.quantity, unit: r.unit }));
      const fields = { title: n.title, epoch: n.epoch, tags: n.tags ?? [], deps: (n.dependencies ?? []).map((d: any) => ({ nodeId: d.nodeId, type: d.type })), inputs: resources(n.inputs), outputs: resources(n.outputs), tools: n.tools ?? [] };
      const hazard = excluded.has(n.id) ? { level: 'critical', reason: `Human Vault demo exclusion: ${excluded.get(n.id)}` } : undefined;
      const have = st.nodes.get(n.id);
      if (!have) {
        f.write('node.registered', { id: n.id, version: n.version, ...fields, origin: 'human-vault', hazard });
        counts.nodes++;
        continue;
      }
      const changes: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) if (JSON.stringify(v) !== JSON.stringify((have as any)[k])) changes[k] = v;
      if (hazard && have.hazard.level !== 'critical') changes.hazard = hazard;
      if (!Object.keys(changes).length) continue;
      if (have.revisions.some((r) => st.runs.get(r.run)?.role !== 'system')) { conflicts.push({ claimId: '', subject: n.id, path: Object.keys(changes).join(', '), reason: 'the app and an agent or person both changed this node' }); continue; }
      f.write('node.revised', { id: n.id, changes, reason });
      counts.nodesRevised++;
    }

    const wanted = new Map<string, AppClaim[]>();
    for (const n of nodes) wanted.set(n.id, appClaims(nodeClaims(n, termName), n));
    for (const t of terms) wanted.set(t.id, appClaims(termClaims(t), t));
    // Imported records that the app archived or dropped lose their imported claims too.
    for (const c of st.claims.values()) if (!wanted.has(c.subject) && c.history.some((h) => st.runs.get(h.by)?.role === 'system')) wanted.set(c.subject, []);
    for (const [subject, claims] of wanted) {
      const plan = planSync(st, subject, claims);
      if (plan.claims.length || plan.removed.length) f.write('import.synced', { subject, reason, claims: plan.claims, removed: plan.removed });
      for (const c of plan.add) f.write('claim.proposed', { claimId: newImportId(f, subject, c), subject, ...c, evidence: [], facts: [] });
      counts.claims += plan.add.length; counts.moved += plan.moved; counts.revised += plan.revised; counts.withdrawn += plan.removed.length;
      counts.unchanged += claims.length - plan.add.length - plan.revised;
      conflicts.push(...plan.conflicts);
    }
    if (!a.dryRun && !a.allowRemovals && counts.withdrawn > importedBefore * 0.1) {
      throw new ForgeError(`this import would withdraw ${counts.withdrawn} of ${importedBefore} imported claims. Look at it with --dry-run, then add --allow-removals if that is right`, 'forge.bad-input');
    }
    if (a.dryRun || f.events.length === before) throw new Rollback();
  };

  let written = true;
  withSystemSession(f, () => { try { f.batch(work); } catch (err) { if (!(err instanceof Rollback)) throw err; written = false; } });
  return { imported: counts, conflicts, written, run: written ? run : undefined, from: kbPath };
}

export function exportReview(f: Forge, a: { status?: string[]; out?: string; limit?: number }) {
  const want = new Set(a.status ?? ['ready-for-human']);
  const d = f.derived();
  const claims = [...f.state.claims.values()].filter((c) => want.has(d.assessments.get(c.id)!.status) && f.state.runs.get(c.proposedBy)?.role !== 'auditor')
    .sort((x, y) => x.subject.localeCompare(y.subject) || x.path.localeCompare(y.path)).slice(0, a.limit ?? 10000);
  const pkg = {
    format: 'human-vault-forge-review-package', version: 1, generatedAt: new Date(f.now()).toISOString(), ledgerHeads: [...f.heads].sort(),
    notice: 'Agent consensus is not human confidence. Every claim here is an AI draft until a named human accepts it in Human Vault. Open the sources yourself.',
    statuses: [...want], count: claims.length,
    claims: claims.map((c) => claimDossier(f, c)),
  };
  if (a.out) writeFileSync(a.out, JSON.stringify(pkg, null, 2), 'utf8');
  return a.out ? { written: a.out, count: claims.length } : pkg;
}

const pathParts = (path: string) => [...path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map((m) => (m[2] !== undefined ? Number(m[2]) : m[1]));

/** True if the app still holds a text this claim once had (or nothing) at its path, so a patch cannot hit another claim. */
function patchable(base: any, c: ClaimRec): boolean {
  if (isDetached(c.path)) return false;
  const there = pathParts(c.path).reduce((o: any, k) => o?.[k], base) as HvClaim | undefined;
  if (!there || (!there.text && !there.unknownReason)) return true;
  return c.history.some((h) => (there.text ? h.text === there.text.slice(0, 4000) : h.text === null));
}

function setAtPath(obj: any, path: string, value: unknown): boolean {
  const parts = pathParts(path);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (cur[k] === undefined || cur[k] === null) {
      if (typeof parts[i + 1] === 'number') cur[k] = [];
      else return false;
    }
    cur = cur[k];
  }
  const last = parts[parts.length - 1];
  if (Array.isArray(cur) && typeof last === 'number' && last > cur.length) return false;
  cur[last] = value;
  return true;
}

/**
 * EXPERIMENTAL. Builds a human-vault-backup v2 file holding one new revision for every Human
 * Vault node or glossary entry with agent-revised claims at the chosen statuses. Claims keep
 * origin ai-inferred, confidence low and an empty acceptedBy: acceptance happens in the app.
 */
export function exportHvPatch(f: Forge, a: { kb?: string; out?: string; status?: string[] }) {
  const want = new Set(a.status ?? ['ready-for-human', 'accepted']);
  const vault = loadKb(f.resolvePath(a.kb ?? f.config.hv.knowledgeBase));
  const d = f.derived();
  const changed = new Map<string, ClaimRec[]>();
  for (const c of f.state.claims.values()) {
    if (c.withdrawn || c.rev < 2 || !want.has(d.assessments.get(c.id)!.status)) continue;
    if (!/^([PAFMCES][A-Z]\d{6}|G-\d{5,})$/.test(c.subject)) continue;
    const l = changed.get(c.subject) ?? []; l.push(c); changed.set(c.subject, l);
  }
  const nowIso = new Date(f.now()).toISOString();
  const nodes: any[] = []; const glossary: any[] = []; const skipped: string[] = [];
  const nodeLatest = new Map(latest<any>(vault.nodes).map((n: any) => [n.id, n]));
  const termLatest = new Map(latest<any>(vault.glossary).map((t: any) => [t.id, t]));
  for (const [subject, claims] of changed) {
    const base = nodeLatest.get(subject) ?? termLatest.get(subject);
    if (!base) { skipped.push(subject); continue; }
    const rev = JSON.parse(JSON.stringify(base));
    let applied = 0;
    for (const c of claims) {
      const author = f.state.runs.get(c.history[c.history.length - 1].by);
      const hv: HvClaim = {
        text: c.text, unknownReason: c.text ? '' : c.unknownReason, sourceIds: c.sourceIds, origin: c.origin === 'human' ? 'human' : 'ai-inferred',
        confidence: c.text === null ? 'unknown' : 'low', contributor: `Human Vault Forge (${author?.harness || 'agent'})`, modelVersion: author?.model || c.attributedModel, acceptedBy: '',
      };
      if (patchable(base, c) && setAtPath(rev, c.path, hv)) applied++; else skipped.push(`${c.id}@${c.path}`);
    }
    if (!applied) continue;
    rev.revisionId = randomUUID(); rev.version = base.version + 1; rev.createdAt = nowIso;
    rev.changeNote = `Human Vault Forge: ${applied} claim(s) revised after adversarial agent review (ledger heads ${[...f.heads].map((h) => h.slice(0, 10)).join(', ')}). AI drafts awaiting human acceptance.`;
    if ('author' in rev) rev.author = 'Human Vault Forge';
    (nodeLatest.has(subject) ? nodes : glossary).push(rev);
  }
  const hvSources = new Set((vault.sources ?? []).map((s: any) => s.id));
  const sources = [...f.state.sources.values()].filter((s) => !hvSources.has(s.id)).map((s) => ({
    id: s.id, title: s.title, url: s.url, kind: s.kind, authors: s.authors, locator: s.locator, license: s.license, rights: s.rights, accessedAt: s.ts.slice(0, 10), notes: s.notes,
  }));
  const backup = {
    format: 'human-vault-backup', backupVersion: 2, exportedAt: nowIso,
    validation: { scope: 'workspace', errorCount: 0, warningCount: 0, diagnostics: [] },
    vault: { schemaVersion: 2, workspaceId: vault.workspaceId, revision: (vault.revision ?? 0) + 1, updatedAt: nowIso, nodes, glossary, sources, reviews: [], positions: {}, taxonomyProposals: [], legacyAliases: [] },
  };
  if (a.out) writeFileSync(a.out, JSON.stringify(backup, null, 2), 'utf8');
  const summary = { experimental: true, nodes: nodes.length, glossary: glossary.length, sources: sources.length, skipped, note: 'Import with the Human Vault app’s Back up / import screen; it previews every change before committing.' };
  return a.out ? { written: a.out, ...summary } : { ...summary, backup };
}
