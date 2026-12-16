import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { shortHash } from '../core/canonical.ts';
import type { ClaimRec } from '../core/types.ts';
import type { Forge, Session } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { claimDossier } from '../ops/common.ts';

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

export function importHv(f: Forge, a: { kb?: string; excluded?: string }) {
  const kbPath = f.resolvePath(a.kb ?? f.config.hv.knowledgeBase);
  const vault = loadKb(kbPath);
  const exclPath = f.resolvePath(a.excluded ?? f.config.hv.excludedNodes);
  const excluded = new Map<string, string>();
  if (existsSync(exclPath)) for (const x of JSON.parse(readFileSync(exclPath, 'utf8')).excluded ?? []) excluded.set(x.id, x.reason);

  const terms = latest<any>(vault.glossary ?? []).filter((t: any) => !t.archived);
  const nodes = latest<any>(vault.nodes ?? []).filter((n: any) => !n.archived);
  const termName = (id: string) => terms.find((t: any) => t.id === id)?.name ?? id;
  const st = f.state;
  const counts = { sources: 0, terms: 0, nodes: 0, claims: 0, skipped: 0, diverged: 0 };

  return withSystemSession(f, () => f.batch(() => {
    f.startRun({ role: 'system', harness: 'forge-import-hv', purpose: `import ${kbPath.split(/[\\/]/).slice(-2).join('/')} (workspace ${vault.workspaceId}, revision ${vault.revision})` });
    for (const s of vault.sources ?? []) {
      if (st.sources.has(s.id)) { counts.skipped++; continue; }
      const hay = `${s.url} ${s.locator} ${s.notes}`;
      f.write('source.registered', {
        id: s.id, title: s.title, url: s.url, kind: s.kind, authors: s.authors, locator: s.locator, license: s.license, rights: s.rights,
        doi: hay.match(DOI_RE)?.[1], isbn: hay.match(ISBN_RE)?.[1]?.replace(/\s/g, ''), counterpartOf: s.counterpartOf, notes: s.notes,
      });
      counts.sources++;
    }
    for (const t of terms) {
      if (st.terms.has(t.id)) { counts.skipped++; continue; }
      f.write('term.registered', { id: t.id, name: t.name, category: t.category, aliases: t.aliases ?? [] });
      counts.terms++;
    }
    for (const n of nodes) {
      if (st.nodes.has(n.id)) { counts.skipped++; continue; }
      f.write('node.registered', {
        id: n.id, version: n.version, title: n.title, epoch: n.epoch, tags: n.tags, origin: 'human-vault',
        deps: (n.dependencies ?? []).map((d: any) => ({ nodeId: d.nodeId, type: d.type })),
        inputs: (n.inputs ?? []).map((r: any) => ({ glossaryId: r.glossaryId, quantity: r.quantity, unit: r.unit })),
        outputs: (n.outputs ?? []).map((r: any) => ({ glossaryId: r.glossaryId, quantity: r.quantity, unit: r.unit })),
        tools: n.tools ?? [], hazard: excluded.has(n.id) ? { level: 'critical', reason: `Human Vault demo exclusion: ${excluded.get(n.id)}` } : undefined,
      });
      counts.nodes++;
    }
    const emit = (subject: string, gen: Generator<[string, HvClaim, string, string]>, hvRev: { revisionId: string; version: number }) => {
      for (const [path, c, kind, context] of gen) {
        if (!c || (c.text === null || c.text === '') && !c.unknownReason) continue;
        const claimId = hvClaimId(subject, path);
        const existing = st.claims.get(claimId);
        if (existing) { counts.skipped++; if (existing.history[0].text !== (c.text || null)) counts.diverged++; continue; }
        f.write('claim.proposed', {
          claimId, subject, path, kind, context, text: c.text || null, unknownReason: c.text ? '' : (c.unknownReason.length >= 10 ? c.unknownReason : `Unknown in Human Vault: ${c.unknownReason}`),
          sourceIds: c.sourceIds ?? [], evidence: [], facts: [], origin: c.origin === 'human' ? 'human' : c.origin === 'legacy' ? 'legacy' : 'ai-inferred',
          attributedModel: c.modelVersion || c.contributor || 'unknown',
          legacy: { confidence: c.confidence, contributor: c.contributor, modelVersion: c.modelVersion, acceptedBy: c.acceptedBy, hvRevisionId: hvRev.revisionId, hvVersion: String(hvRev.version) },
        });
        counts.claims++;
      }
    };
    for (const n of nodes) emit(n.id, nodeClaims(n, termName), n);
    for (const t of terms) emit(t.id, termClaims(t), t);
    return { imported: counts, run: f.session?.run, from: kbPath };
  }));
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

function setAtPath(obj: any, path: string, value: unknown): boolean {
  const parts = [...path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map((m) => (m[2] !== undefined ? Number(m[2]) : m[1]));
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
      if (setAtPath(rev, c.path, hv)) applied++; else skipped.push(`${c.id}@${c.path}`);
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
