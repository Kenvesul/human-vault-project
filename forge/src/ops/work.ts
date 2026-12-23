import type { Forge } from '../forge.ts';
import { ForgeError, FORGE_VERSION } from '../forge.ts';
import { availability, pickFor, TASK_KINDS } from '../domain/tasks.ts';
import type { Task, TaskKind } from '../domain/tasks.ts';
import { claimBrief, claimDossier, sourceBrief, subjectBrief } from './common.ts';
import { COMMON, PLAYBOOKS } from './playbooks.ts';
import { search } from './query.ts';

export function status(f: Forge) {
  const d = f.derived();
  const st = f.state;
  const byStatus: Record<string, number> = {};
  const byHazard: Record<string, number> = {};
  for (const a of d.assessments.values()) { byStatus[a.status] = (byStatus[a.status] ?? 0) + 1; byHazard[a.hazard] = (byHazard[a.hazard] ?? 0) + 1; }
  const run = f.session?.run ?? null;
  const now = f.now();
  const available = d.tasks.filter((t) => availability(t, run, st, now).available);
  const open = available.filter((t) => t.audience === 'agent');
  const byKind: Record<string, number> = {};
  for (const t of open) byKind[t.kind] = (byKind[t.kind] ?? 0) + 1;
  const roles: Record<string, number> = {};
  const families = new Set<string>();
  for (const r of st.runs.values()) { roles[r.role] = (roles[r.role] ?? 0) + 1; if (r.role === 'agent') families.add(r.family); }
  return {
    forge: FORGE_VERSION,
    ledger: { events: st.eventCount, runs: st.runs.size, heads: f.heads.size, integrityProblems: f.problems.length, rejectedEvents: st.rejections.length, lastEvent: st.lastTs || null },
    session: f.session ? { run: f.session.run, role: f.session.role, model: f.session.model } : null,
    knowledge: { nodes: st.nodes.size, terms: st.terms.size, sources: st.sources.size, claims: st.claims.size, challenges: st.challenges.size, byStatus, byHazard },
    agents: { roles, families: [...families].sort() },
    groundTruth: { humanRulings: [...st.claims.values()].filter((c) => c.ruling).length, auditRevealed: st.audit.revealed.size, auditCommitted: st.audit.commitments.size },
    findings: summarize(d.findings.map((x) => x.kind)),
    tasks: { open: open.length, forHumans: available.filter((t) => t.audience === 'human').length, forCoders: available.filter((t) => t.audience === 'coder').length, byKind, top: open.slice(0, 5).map((t) => ({ id: t.id, kind: t.kind, priority: t.priority, title: t.title })) },
  };
}

function summarize(list: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of list) out[k] = (out[k] ?? 0) + 1;
  return out;
}

function kindsFrom(kind: unknown): TaskKind[] | null {
  if (!kind) return null;
  const list = (Array.isArray(kind) ? kind : String(kind).split(',')).map((k) => String(k).trim()).filter(Boolean);
  for (const k of list) if (!TASK_KINDS.includes(k as TaskKind)) throw new ForgeError(`unknown task kind ${k}; kinds: ${TASK_KINDS.join(', ')}`, 'forge.bad-input');
  return list as TaskKind[];
}

export function tasks(f: Forge, a: { kind?: string | string[]; limit?: number; audience?: string; all?: boolean }) {
  const kinds = kindsFrom(a.kind);
  const run = f.session?.run ?? null;
  const now = f.now();
  const audience = a.audience ?? (kinds?.includes('build') ? 'coder' : kinds?.includes('human-review') ? 'human' : 'agent');
  const list = f.derived().tasks.filter((t) => (a.all || t.audience === audience) && (!kinds || kinds.includes(t.kind)));
  const rows = list.map((t) => ({ t, av: availability(t, run, f.state, now) })).filter((x) => a.all || x.av.available);
  return {
    total: rows.length,
    tasks: rows.slice(0, a.limit ?? 25).map(({ t, av }) => ({ id: t.id, kind: t.kind, target: t.target, priority: t.priority, hazard: t.hazard, title: t.title, why: t.why, available: av.available, reason: av.reason })),
  };
}

export function taskPayload(f: Forge, t: Task) {
  const st = f.state;
  const playbook = PLAYBOOKS[t.kind];
  const base = { rules: COMMON, playbook };
  switch (t.kind) {
    case 'verify':
    case 'red-team':
    case 'structure-facts':
    case 'fill-unknown': {
      const c = st.claims.get(t.target)!;
      return { ...base, blind: t.kind !== 'fill-unknown', claim: claimBrief(f, c) };
    }
    case 'adjudicate':
    case 'revise':
    case 'human-review':
      return { ...base, claim: claimDossier(f, st.claims.get(t.target)!) };
    case 'respond-challenge':
    case 'resolve-challenge': {
      const ch = st.challenges.get(t.target)!;
      return { ...base, challenge: ch, claim: claimDossier(f, st.claims.get(ch.claimId)!) };
    }
    case 'check-source': {
      const s = st.sources.get(t.target)!;
      return {
        ...base, source: { ...s, checks: s.checks }, lookups: {
          crossref: s.doi ? `https://api.crossref.org/works/${encodeURIComponent(s.doi)}` : undefined,
          openLibrary: s.isbn ? `https://openlibrary.org/isbn/${s.isbn.replace(/[^0-9Xx]/g, '')}.json` : undefined,
          url: s.url || undefined,
        },
        citedBy: [...st.claims.values()].filter((c) => !c.withdrawn && c.sourceIds.includes(s.id)).slice(0, 20).map((c) => ({ claimId: c.id, text: c.text })),
      };
    }
    case 'resolve-conflict':
    case 'fix-integrity': {
      const finding = f.derived().findings.find((x) => x.id === t.target);
      const claims = (finding?.refs ?? []).filter((r) => st.claims.has(r)).map((r) => claimDossier(f, st.claims.get(r)!));
      const nodes = (finding?.refs ?? []).filter((r) => st.nodes.has(r)).map((r) => st.nodes.get(r));
      return { ...base, finding, claims, nodes };
    }
    case 'supply-gap': {
      const term = st.terms.get(t.target);
      const consumers = (f.derived().graph.consumers.get(t.target) ?? []).map((id) => subjectBrief(f, id));
      return { ...base, term, consumers, similarNodes: term ? search(f, { query: term.name, limit: 8, types: ['node'] }).results : [] };
    }
    case 'expand-frontier': {
      const item = f.frontierItems.find((x) => x.key === t.target);
      return { ...base, item, similar: item ? search(f, { query: item.title, limit: 8, types: ['node'] }).results : [], idFormat: 'Provisional node ids are N-<branch><sub-block>-<hex>; forge node-propose assigns one.' };
    }
    case 'build':
      return { ...base, item: f.roadmapItems.find((x) => x.key === t.target), protocol: 'docs/CHANGE_PROTOCOL.md' };
  }
  return base;
}

export function next(f: Forge, a: { kind?: string | string[]; lease?: boolean; audience?: string; minutes?: number }) {
  const kinds = kindsFrom(a.kind);
  const run = f.session?.run ?? null;
  const now = f.now();
  const audience = a.audience ?? (kinds?.includes('build') ? 'coder' : 'agent');
  const open = f.derived().tasks.filter((t) => t.audience === audience && (!kinds || kinds.includes(t.kind)) && availability(t, run, f.state, now).available);
  if (!open.length) return { task: null, message: kinds ? `no open ${kinds.join('/')} tasks for this run` : 'no open tasks for this run' };
  const t = run ? pickFor(open, run)[0] : open[0];
  let lease: unknown = null;
  if (a.lease !== false && run) {
    const minutes = a.minutes ?? f.config.leases.minutes;
    f.write('task.leased', { taskId: t.id, minutes, kind: t.kind, target: t.target });
    lease = { taskId: t.id, until: new Date(f.state.leases.get(t.id)!.until).toISOString() };
  }
  const { excludeRuns, ...task } = t;
  return { task, lease, payload: taskPayload(f, t) };
}

function findTask(f: Forge, taskId: string): Task | undefined {
  return f.derived().tasks.find((t) => t.id === taskId);
}

export function lease(f: Forge, a: { taskId: string; minutes?: number }) {
  const t = findTask(f, a.taskId);
  if (!t) throw new ForgeError(`no open task ${a.taskId}`, 'forge.not-found');
  const run = f.requireSession().run;
  const av = availability(t, run, f.state, f.now());
  if (!av.available) throw new ForgeError(`task not available: ${av.reason}`, 'forge.unavailable');
  f.write('task.leased', { taskId: t.id, minutes: a.minutes ?? f.config.leases.minutes, kind: t.kind, target: t.target });
  return { taskId: t.id, until: new Date(f.state.leases.get(t.id)!.until).toISOString(), payload: taskPayload(f, t) };
}

export function release(f: Forge, a: { taskId: string }) {
  f.write('task.released', { taskId: a.taskId });
  return { released: a.taskId };
}

export function complete(f: Forge, a: { taskId: string; outcome: string; note?: string; kind?: string; target?: string }) {
  const t = findTask(f, a.taskId);
  const kind = t?.kind ?? a.kind;
  const target = t?.target ?? a.target;
  if (!kind || !target) throw new ForgeError(`task ${a.taskId} is no longer open; pass --kind and --target to record it anyway`, 'forge.not-found');
  const allowed = ['done', 'skipped', 'blocked', 'no-flaw-found', 'flaw-found'];
  if (!allowed.includes(a.outcome)) throw new ForgeError(`outcome must be one of ${allowed.join(', ')}`, 'forge.bad-input');
  const e = f.write('task.completed', { taskId: a.taskId, kind, target, rev: t?.rev, outcome: a.outcome, note: a.note ?? '' });
  return { taskId: a.taskId, kind, outcome: a.outcome, event: e.id };
}

export function log(f: Forge, a: { limit?: number; type?: string; run?: string }) {
  const evs = f.events.filter((e) => (!a.type || e.type.startsWith(a.type)) && (!a.run || e.run === a.run));
  return {
    total: evs.length,
    events: evs.slice(-(a.limit ?? 20)).reverse().map((e) => {
      const r = f.state.runs.get(e.run);
      const rej = f.state.rejections.find((x) => x.eventId === e.id);
      return { id: e.id.slice(0, 12), ts: e.ts, type: e.type, run: e.run, model: r?.model || r?.role, summary: summarizePayload(e.type, e.payload), rejected: rej?.reason };
    }),
  };
}

function summarizePayload(type: string, p: any): string {
  switch (type) {
    case 'run.started': return `${p.role} ${p.model || p.name || ''} ${p.purpose ? '— ' + p.purpose : ''}`.trim();
    case 'claim.proposed': return `${p.claimId} on ${p.subject}#${p.path}: ${String(p.text ?? '(unknown) ' + p.unknownReason).slice(0, 90)}`;
    case 'claim.revised': return `${p.claimId}: ${p.reason}`;
    case 'import.synced': return `${p.subject}: ${p.claims?.length ?? 0} moved or updated, ${p.removed?.length ?? 0} withdrawn`;
    case 'claim.verified': return `${p.claimId} ${p.verdict} p=${p.p}`;
    case 'claim.challenged': return `${p.challengeId} ${p.kind} on ${p.claimId}`;
    case 'challenge.resolved': return `${p.challengeId} ${p.outcome}`;
    case 'claim.ruled': return `${p.claimId} ${p.ruling}`;
    case 'task.leased': case 'task.completed': case 'task.released': return `${p.kind ?? ''} ${p.target ?? p.taskId} ${p.outcome ?? ''}`.trim();
    case 'source.checked': return `${p.sourceId} ${p.verdict} via ${p.method}`;
    case 'note.posted': return String(p.text).slice(0, 100);
    default: return Object.keys(p ?? {}).slice(0, 4).join(', ');
  }
}

export { sourceBrief };
