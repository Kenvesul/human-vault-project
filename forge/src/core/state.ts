import { sha256 } from './canonical.ts';
import type {
  Challenge, ChallengeKind, ClaimRec, Evidence, Fact, ForgeEvent, ForgeState, HazardLevel, HumanKey, NodeRec, Resource, RunInfo, SourceRec, TermRec,
} from './types.ts';
import { familyOf } from '../domain/identity.ts';
import { maxHazard, prohibitedMatch, textHazard } from '../domain/hazard.ts';
import type { CompiledHazardPolicy } from '../domain/hazard.ts';
import { normalizeFact } from '../domain/facts.ts';
import type { PropertyRegistry } from '../domain/facts.ts';

/**
 * The reducer: replays ledger events into state. It is the single source of truth for every
 * rule. Writers check rules too, but anyone can hand-edit a JSONL file, so an event that breaks
 * a rule is recorded as a rejection here and has no effect.
 */

export const MAJORS = ['P', 'A', 'F', 'M', 'C', 'E', 'S'] as const;
export const EPOCHS = ['Paleolithic', 'Neolithic', 'Bronze Age', 'Iron Age', 'Industrial', 'Information'] as const;
export const CHALLENGE_KINDS: ChallengeKind[] = ['factual', 'source-mismatch', 'unsupported', 'unsafe', 'ambiguous', 'license', 'originality', 'scope'];
export const SOURCE_VERDICTS = ['match', 'partial', 'mismatch', 'not-found', 'unreachable'] as const;
export const TERM_CATEGORIES = ['Material', 'Tool', 'Process', 'Concept'] as const;

export const NODE_ID = /^(?:[PAFMCES][A-Z](?:\d{6}|[A-Z]\d{5})|N-[PAFMCES][A-Z]-[0-9a-f]{6,12})$/;
export const TERM_ID = /^(?:G-\d{5,}|T-[0-9a-f]{6,12})$/;
export const SOURCE_ID = /^[a-z0-9][a-z0-9._:-]{2,100}$/;
export const CLAIM_ID = /^c[0-9a-f]{10}$/;
export const CHALLENGE_ID = /^x[0-9a-f]{10}$/;

export interface ReduceContext {
  humanKeys: Map<string, HumanKey>;
  hazard: CompiledHazardPolicy;
  properties: PropertyRegistry;
}

export function createState(): ForgeState {
  return {
    runs: new Map(), nodes: new Map(), terms: new Map(), sources: new Map(), claims: new Map(), bySubject: new Map(), byKey: new Map(),
    challenges: new Map(), leases: new Map(), completions: new Map(),
    audit: { commitments: new Set(), revealed: new Map() },
    notes: [], codeChanges: [], ratifications: [], rejections: [], eventCount: 0, lastTs: '', version: 0,
  };
}

const s = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const strs = (v: unknown): string[] => arr<unknown>(v).filter((x): x is string => typeof x === 'string');

export function cleanEvidence(v: unknown): Evidence[] {
  return arr<any>(v).filter((x) => x && typeof x.sourceId === 'string').map((x) => ({
    sourceId: x.sourceId, locator: typeof x.locator === 'string' ? x.locator.slice(0, 300) : undefined, quote: typeof x.quote === 'string' ? x.quote.slice(0, 300) : undefined,
  }));
}

function cleanResources(v: unknown): Resource[] {
  return arr<any>(v).map((r) => (typeof r === 'string' ? { glossaryId: r } : r)).filter((r) => r && typeof r.glossaryId === 'string')
    .map((r) => ({ glossaryId: r.glossaryId, quantity: typeof r.quantity === 'string' ? r.quantity : undefined, unit: typeof r.unit === 'string' ? r.unit : undefined }));
}

/** Every run that wrote any revision of the claim. None of them may verify it or resolve challenges on it. */
export function claimAuthors(c: ClaimRec): Set<string> {
  return new Set([c.proposedBy, ...c.history.map((h) => h.by)]);
}

/** The descriptive fields of a source, cleaned the same way on registration and revision. */
function sourceFields(p: any) {
  return {
    title: s(p.title, 500), url: s(p.url, 1000), kind: s(p.kind, 40) || 'other', authors: s(p.authors, 500), locator: s(p.locator, 500),
    license: s(p.license, 300), rights: s(p.rights, 40) || 'unknown', doi: s(p.doi, 200) || undefined, isbn: s(p.isbn, 40) || undefined,
    counterpartOf: strs(p.counterpartOf).length ? strs(p.counterpartOf) : undefined, notes: s(p.notes, 2000),
  };
}

/** True if a registration or revision payload would change a stored source. */
export function sourceDiffers(src: SourceRec, p: any): boolean {
  return Object.entries(sourceFields(p)).some(([k, v]) => JSON.stringify(v) !== JSON.stringify((src as any)[k]));
}

type Handler = (st: ForgeState, e: ForgeEvent, run: RunInfo, ctx: ReduceContext) => string | void;

const isAgentOrHuman = (r: RunInfo) => r.role === 'agent' || (r.role === 'human' && r.verified);
const isVerifiedHuman = (r: RunInfo) => r.role === 'human' && r.verified;
const isAuditor = (r: RunInfo) => (r.role === 'auditor' || r.role === 'human') && r.verified;

function liveClaim(st: ForgeState, id: unknown): ClaimRec | string {
  const c = typeof id === 'string' ? st.claims.get(id) : undefined;
  if (!c) return `unknown claim ${String(id)}`;
  if (c.withdrawn) return `claim ${c.id} was withdrawn`;
  return c;
}

const handlers: Record<string, Handler> = {
  'source.registered'(st, e, run) {
    const p = e.payload;
    if (!SOURCE_ID.test(p.id ?? '')) return 'source id must be lowercase letters, digits, . _ : - (3–100 chars)';
    if (st.sources.has(p.id)) return `source ${p.id} already registered`;
    if (!s(p.title)) return 'source title is required';
    const rec: SourceRec = { id: p.id, ...sourceFields(p), registeredBy: run.id, ts: e.ts, checks: [] };
    st.sources.set(rec.id, rec);
  },

  /** Import runs only. Earlier checks lapse when the record a checker compared has changed. */
  'source.revised'(st, e, run) {
    const p = e.payload;
    const src = st.sources.get(p.id);
    if (!src) return `unknown source ${p.id}`;
    if (run.role !== 'system') return 'only a system import run can revise sources';
    if (!s(p.title)) return 'source title is required';
    if (s(p.reason).length < 10) return 'a source revision needs a reason (≥ 10 characters)';
    if (!sourceDiffers(src, p)) return 'revision changes nothing';
    const next = sourceFields(p);
    if ((['title', 'url', 'authors', 'locator', 'doi', 'isbn'] as const).some((k) => next[k] !== src[k])) src.checks = [];
    Object.assign(src, next);
  },

  'source.checked'(st, e, run) {
    const p = e.payload;
    const src = st.sources.get(p.sourceId);
    if (!src) return `unknown source ${p.sourceId}`;
    if (!isAgentOrHuman(run)) return 'only agents and verified humans check sources';
    if (!(SOURCE_VERDICTS as readonly string[]).includes(p.verdict)) return `verdict must be one of ${SOURCE_VERDICTS.join(', ')}`;
    if (s(p.note).length < 10) return 'a source check needs a note (≥ 10 characters) saying what was compared';
    src.checks.push({ run: run.id, verdict: p.verdict, method: s(p.method, 60) || 'manual', note: s(p.note, 2000), observed: p.observed && typeof p.observed === 'object' ? p.observed : undefined, ts: e.ts });
  },

  'term.registered'(st, e, run) {
    const p = e.payload;
    if (!TERM_ID.test(p.id ?? '')) return 'term id must be G-00000 (imported) or T-<hex> (proposed)';
    if (st.terms.has(p.id)) return `term ${p.id} already registered`;
    if (!(TERM_CATEGORIES as readonly string[]).includes(p.category)) return `category must be one of ${TERM_CATEGORIES.join(', ')}`;
    if (!s(p.name)) return 'term name is required';
    const rec: TermRec = { id: p.id, name: s(p.name, 300), category: p.category, aliases: strs(p.aliases), registeredBy: run.id, ts: e.ts };
    st.terms.set(rec.id, rec);
  },

  'term.revised'(st, e, run) {
    const p = e.payload;
    const t = st.terms.get(p.id);
    if (!t) return `unknown term ${p.id}`;
    if (run.role !== 'system') return 'only a system import run can revise terms';
    if (!(TERM_CATEGORIES as readonly string[]).includes(p.category)) return `category must be one of ${TERM_CATEGORIES.join(', ')}`;
    if (!s(p.name)) return 'term name is required';
    if (s(p.reason).length < 10) return 'a term revision needs a reason (≥ 10 characters)';
    t.name = s(p.name, 300); t.category = p.category; t.aliases = strs(p.aliases);
  },

  'node.registered'(st, e, run, ctx) {
    const p = e.payload;
    if (!NODE_ID.test(p.id ?? '')) return 'node id must be a Human Vault id (PA000001) or provisional N-<branch><sub>-<hex>';
    if (st.nodes.has(p.id)) return `node ${p.id} already registered`;
    if (!s(p.title)) return 'node title is required';
    if (!(EPOCHS as readonly string[]).includes(p.epoch)) return `epoch must be one of ${EPOCHS.join(', ')}`;
    const branch = p.id.startsWith('N-') ? p.id[2] : p.id[0];
    const declared: HazardLevel = ['none', 'elevated', 'critical'].includes(p.hazard?.level) ? p.hazard.level : 'none';
    if (run.role === 'agent' && declared === 'none' && p.hazard?.level && p.hazard.level !== 'none') return 'invalid hazard level';
    const level = maxHazard(declared, textHazard(ctx.hazard, p.title));
    const rec: NodeRec = {
      id: p.id, version: typeof p.version === 'number' ? p.version : 1, title: s(p.title, 300), branch, epoch: p.epoch, tags: strs(p.tags),
      deps: arr<any>(p.deps).filter((d) => d && typeof d.nodeId === 'string').map((d) => ({ nodeId: d.nodeId, type: d.type === 'improves' ? 'improves' : 'prerequisite' })),
      inputs: cleanResources(p.inputs), outputs: cleanResources(p.outputs), tools: strs(p.tools),
      hazard: { level, reason: s(p.hazard?.reason, 300) || (level !== 'none' ? 'title matches hazard terms' : '') },
      origin: run.role === 'system' ? s(p.origin, 40) || 'import' : run.role, frontierKey: s(p.frontierKey, 80) || undefined,
      registeredBy: run.id, ts: e.ts, revisions: [],
    };
    st.nodes.set(rec.id, rec);
  },

  'node.revised'(st, e, run) {
    const p = e.payload;
    const n = st.nodes.get(p.id);
    if (!n) return `unknown node ${p.id}`;
    if (s(p.reason).length < 10) return 'a node revision needs a reason (≥ 10 characters)';
    const c = p.changes ?? {};
    if (c.epoch !== undefined && !(EPOCHS as readonly string[]).includes(c.epoch)) return 'invalid epoch';
    if (c.hazard !== undefined) {
      const order = ['none', 'elevated', 'critical'];
      if (!order.includes(c.hazard.level)) return 'invalid hazard level';
      if (order.indexOf(c.hazard.level) < order.indexOf(n.hazard.level) && !isVerifiedHuman(run)) return 'only a verified human may lower a hazard level';
    }
    if (c.title !== undefined) n.title = s(c.title, 300);
    if (c.epoch !== undefined) n.epoch = c.epoch;
    if (c.tags !== undefined) n.tags = strs(c.tags);
    if (c.deps !== undefined) n.deps = arr<any>(c.deps).filter((d) => d && typeof d.nodeId === 'string').map((d) => ({ nodeId: d.nodeId, type: d.type === 'improves' ? 'improves' : 'prerequisite' }));
    if (c.inputs !== undefined) n.inputs = cleanResources(c.inputs);
    if (c.outputs !== undefined) n.outputs = cleanResources(c.outputs);
    if (c.tools !== undefined) n.tools = strs(c.tools);
    if (c.hazard !== undefined) n.hazard = { level: c.hazard.level, reason: s(c.hazard.reason, 300) };
    n.revisions.push({ run: run.id, reason: s(p.reason, 1000), ts: e.ts });
  },

  'claim.proposed'(st, e, run, ctx) {
    const p = e.payload;
    if (!CLAIM_ID.test(p.claimId ?? '')) return 'claimId must be c + 10 hex characters';
    if (st.claims.has(p.claimId)) return `claim ${p.claimId} already exists`;
    if (!st.nodes.has(p.subject) && !st.terms.has(p.subject)) return `subject ${p.subject} is not a registered node or term`;
    if (!s(p.path)) return 'path is required';
    const key = `${p.subject}#${p.path}`;
    const existing = st.byKey.get(key);
    if (existing && !st.claims.get(existing)?.withdrawn) return `field ${key} is already claimed by ${existing}: revise or challenge it instead`;
    const text = p.text === null ? null : s(p.text, 4000);
    if (text === '' ) return 'text is empty: use null with unknownReason for an explicit unknown';
    if (text === null && s(p.unknownReason).length < 10) return 'an explicit unknown needs unknownReason (≥ 10 characters)';
    const banned = prohibitedMatch(ctx.hazard, text);
    if (banned) return `prohibited content (${banned}): Forge does not record this`;
    if (run.role === 'auditor' || run.role === 'human') { if (!run.verified) return 'unverified human or auditor run'; }
    const origin = run.role === 'agent' || run.role === 'auditor' ? 'ai-inferred' : run.role === 'human' ? 'human' : (['ai-inferred', 'human', 'legacy'].includes(p.origin) ? p.origin : 'legacy');
    const evidence = cleanEvidence(p.evidence);
    const sourceIds = [...new Set([...strs(p.sourceIds), ...evidence.map((x) => x.sourceId)])];
    const c: ClaimRec = {
      id: p.claimId, subject: p.subject, path: s(p.path, 200), kind: s(p.kind, 40) || 'claim', context: s(p.context, 500), text,
      unknownReason: s(p.unknownReason, 1000), sourceIds, evidence, facts: arr<Fact>(p.facts).map((f) => normalizeFact(f, ctx.properties)),
      origin, proposedBy: run.id, attributedModel: run.role === 'system' ? s(p.attributedModel, 120) || 'unknown' : run.model || run.role,
      legacy: p.legacy && typeof p.legacy === 'object' ? p.legacy : undefined, createdAt: e.ts, rev: 1,
      history: [{ rev: 1, text, unknownReason: s(p.unknownReason, 1000), sourceIds, evidence, by: run.id, ts: e.ts, reason: 'proposed' }],
      verifications: [], challengeIds: [], redTeam: [],
    };
    st.claims.set(c.id, c);
    st.byKey.set(key, c.id);
    const list = st.bySubject.get(c.subject) ?? []; list.push(c.id); st.bySubject.set(c.subject, list);
  },

  'claim.revised'(st, e, run, ctx) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (s(p.reason).length < 10) return 'a revision needs a reason (≥ 10 characters)';
    if (run.role === 'system') return 'system runs do not revise claims';
    if ((run.role === 'human' || run.role === 'auditor') && !run.verified) return 'unverified human or auditor run';
    const text = p.text === undefined ? c.text : p.text === null ? null : s(p.text, 4000);
    if (text === '') return 'text is empty: use null with unknownReason';
    const unknownReason = p.unknownReason !== undefined ? s(p.unknownReason, 1000) : c.unknownReason;
    if (text === null && unknownReason.length < 10) return 'an explicit unknown needs unknownReason';
    const banned = prohibitedMatch(ctx.hazard, text);
    if (banned) return `prohibited content (${banned}): Forge does not record this`;
    const evidence = p.evidence !== undefined ? cleanEvidence(p.evidence) : c.evidence;
    const sourceIds = p.sourceIds !== undefined || p.evidence !== undefined ? [...new Set([...strs(p.sourceIds ?? c.sourceIds), ...evidence.map((x) => x.sourceId)])] : c.sourceIds;
    if (text === c.text && unknownReason === c.unknownReason && JSON.stringify(sourceIds) === JSON.stringify(c.sourceIds) && JSON.stringify(evidence) === JSON.stringify(c.evidence)) return 'revision changes nothing';
    c.rev += 1;
    c.text = text; c.unknownReason = unknownReason; c.sourceIds = sourceIds; c.evidence = evidence;
    c.origin = run.role === 'human' ? 'human' : 'ai-inferred';
    c.attributedModel = run.model || run.role;
    c.history.push({ rev: c.rev, text, unknownReason, sourceIds, evidence, by: run.id, ts: e.ts, reason: s(p.reason, 1000) });
  },

  /**
   * One node or term follows new app data, as a single step so that claims can swap places.
   * Verdicts stay valid only where text, sources and setting are unchanged: `set` opens a new revision.
   */
  'import.synced'(st, e, run, ctx) {
    const p = e.payload;
    if (run.role !== 'system') return 'only a system import run can sync claims';
    if (s(p.reason).length < 10) return 'a sync needs a reason (≥ 10 characters)';
    const ids = new Set<string>();
    const importLed = (c: ClaimRec) => st.runs.get(c.history[c.history.length - 1].by)?.role === 'system';
    const find = (id: unknown): ClaimRec | string => {
      const c = liveClaim(st, id); if (typeof c === 'string') return c;
      if (c.subject !== p.subject) return `claim ${c.id} does not belong to ${String(p.subject)}`;
      if (ids.has(c.id)) return `claim ${c.id} is listed twice`;
      ids.add(c.id);
      return c;
    };
    const removed: ClaimRec[] = [];
    for (const id of arr<unknown>(p.removed)) {
      const c = find(id); if (typeof c === 'string') return c;
      if (!importLed(c)) return `a sync may only withdraw imported text: ${c.id} was written by an agent or a person`;
      removed.push(c);
    }
    const changes: { c: ClaimRec; path: string; context: string; set?: { text: string | null; unknownReason: string; sourceIds: string[]; origin: ClaimRec['origin']; attributedModel: string; legacy?: Record<string, string> } }[] = [];
    for (const x of arr<any>(p.claims)) {
      const c = find(x?.claimId); if (typeof c === 'string') return c;
      if (!s(x.path)) return 'path is required';
      const change: (typeof changes)[number] = { c, path: s(x.path, 200), context: s(x.context, 500) };
      if (x.set !== undefined) {
        if (!importLed(c)) return `a sync may only change imported text: ${c.id} was written by an agent or a person`;
        const text = x.set?.text === null ? null : s(x.set?.text, 4000);
        if (text === '') return 'text is empty: use null with unknownReason';
        const unknownReason = s(x.set.unknownReason, 1000);
        if (text === null && unknownReason.length < 10) return 'an explicit unknown needs unknownReason';
        const banned = prohibitedMatch(ctx.hazard, text);
        if (banned) return `prohibited content (${banned}): Forge does not record this`;
        change.set = {
          text, unknownReason, sourceIds: [...new Set(strs(x.set.sourceIds))], origin: ['ai-inferred', 'human', 'legacy'].includes(x.set.origin) ? x.set.origin : 'legacy',
          attributedModel: s(x.set.attributedModel, 120) || 'unknown', legacy: x.set.legacy && typeof x.set.legacy === 'object' ? x.set.legacy : undefined,
        };
      }
      changes.push(change);
    }
    const gone = new Set(removed);
    const target = new Map(changes.map((x) => [x.c.id, x.path]));
    const live = (st.bySubject.get(p.subject) ?? []).map((id) => st.claims.get(id)!).filter((c) => !c.withdrawn && !gone.has(c));
    const paths = live.map((c) => target.get(c.id) ?? c.path);
    if (new Set(paths).size !== paths.length) return 'a sync cannot leave two claims on one field';

    const reason = s(p.reason, 1000);
    for (const c of removed) { c.withdrawn = { run: run.id, reason, ts: e.ts }; st.byKey.delete(`${c.subject}#${c.path}`); }
    for (const { c } of changes) st.byKey.delete(`${c.subject}#${c.path}`);
    for (const { c, path, context, set } of changes) {
      c.path = path; c.context = context;
      st.byKey.set(`${c.subject}#${path}`, c.id);
      if (!set) continue;
      c.rev += 1;
      c.text = set.text; c.unknownReason = set.unknownReason; c.sourceIds = set.sourceIds; c.evidence = [];
      c.origin = set.origin; c.attributedModel = set.attributedModel; c.legacy = set.legacy;
      c.history.push({ rev: c.rev, text: set.text, unknownReason: set.unknownReason, sourceIds: set.sourceIds, evidence: [], by: run.id, ts: e.ts, reason });
    }
  },

  'claim.facts'(st, e, run, ctx) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (!Array.isArray(p.facts)) return 'facts must be an array';
    c.facts = p.facts.map((f: Fact) => normalizeFact(f, ctx.properties));
    c.factsBy = run.id;
  },

  'claim.verified'(st, e, run) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (!isAgentOrHuman(run)) return 'only agents and verified humans verify claims';
    if (p.rev !== c.rev) return `stale revision: claim is at rev ${c.rev}, verification names rev ${p.rev}`;
    if (!['supports', 'refutes', 'insufficient'].includes(p.verdict)) return 'verdict must be supports, refutes or insufficient';
    if (typeof p.p !== 'number' || p.p < 0 || p.p > 1) return 'p must be a probability between 0 and 1';
    if (p.verdict === 'supports' && p.p < 0.5) return 'a supporting verdict needs p ≥ 0.5';
    if (p.verdict === 'refutes' && p.p > 0.5) return 'a refuting verdict needs p ≤ 0.5';
    if (s(p.note).length < 10) return 'a verification needs a note (≥ 10 characters) saying what was checked';
    if (claimAuthors(c).has(run.id)) return 'self-verification: a run cannot verify a claim it wrote';
    if (c.verifications.some((v) => v.run === run.id && v.rev === c.rev)) return 'this run already verified this revision';
    c.verifications.push({ run: run.id, rev: c.rev, verdict: p.verdict, p: p.p, note: s(p.note, 2000), evidence: cleanEvidence(p.evidence), ts: e.ts, eventId: e.id });
  },

  'claim.challenged'(st, e, run) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (!CHALLENGE_ID.test(p.challengeId ?? '')) return 'challengeId must be x + 10 hex characters';
    if (st.challenges.has(p.challengeId)) return 'duplicate challenge id';
    if (p.rev !== c.rev) return `stale revision: claim is at rev ${c.rev}`;
    if (!CHALLENGE_KINDS.includes(p.kind)) return `kind must be one of ${CHALLENGE_KINDS.join(', ')}`;
    if (s(p.argument).length < 20) return 'a challenge needs an argument (≥ 20 characters)';
    if (run.role === 'system') return 'system runs do not challenge';
    const ch: Challenge = { id: p.challengeId, claimId: c.id, rev: c.rev, run: run.id, kind: p.kind, argument: s(p.argument, 4000), evidence: cleanEvidence(p.evidence), ts: e.ts, responses: [] };
    st.challenges.set(ch.id, ch);
    c.challengeIds.push(ch.id);
  },

  'challenge.responded'(st, e, run) {
    const p = e.payload;
    const ch = st.challenges.get(p.challengeId);
    if (!ch) return `unknown challenge ${p.challengeId}`;
    if (ch.resolution) return 'challenge already resolved';
    if (s(p.response).length < 10) return 'a response needs text (≥ 10 characters)';
    ch.responses.push({ run: run.id, text: s(p.response, 4000), ts: e.ts });
  },

  'challenge.resolved'(st, e, run) {
    const p = e.payload;
    const ch = st.challenges.get(p.challengeId);
    if (!ch) return `unknown challenge ${p.challengeId}`;
    if (ch.resolution) return 'challenge already resolved';
    if (!['upheld', 'dismissed'].includes(p.outcome)) return 'outcome must be upheld or dismissed';
    if (s(p.rationale).length < 20) return 'a resolution needs a rationale (≥ 20 characters)';
    if (!isAgentOrHuman(run)) return 'only agents and verified humans resolve challenges';
    if (run.id === ch.run) return 'the challenger cannot resolve their own challenge';
    const c = st.claims.get(ch.claimId);
    if (c && claimAuthors(c).has(run.id)) return 'an author of the claim cannot resolve a challenge against it';
    ch.resolution = { run: run.id, outcome: p.outcome, rationale: s(p.rationale, 4000), ts: e.ts };
  },

  'claim.withdrawn'(st, e, run) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (!claimAuthors(c).has(run.id) && !isVerifiedHuman(run)) return 'only an author or a verified human can withdraw a claim';
    if (s(p.reason).length < 10) return 'withdrawal needs a reason';
    c.withdrawn = { run: run.id, reason: s(p.reason, 1000), ts: e.ts };
  },

  'claim.ruled'(st, e, run) {
    const p = e.payload;
    const c = liveClaim(st, p.claimId); if (typeof c === 'string') return c;
    if (!isVerifiedHuman(run)) return 'only a verified human (registered key in keys/humans) can rule on a claim';
    if (p.rev !== c.rev) return `stale revision: claim is at rev ${c.rev}`;
    if (!['accept', 'reject'].includes(p.ruling)) return 'ruling must be accept or reject';
    if (s(p.note).length < 20) return 'a ruling needs a note (≥ 20 characters) on what the reviewer checked';
    c.ruling = { run: run.id, reviewer: run.name, ruling: p.ruling, note: s(p.note, 4000), rev: c.rev, ts: e.ts };
  },

  'task.leased'(st, e, run) {
    const p = e.payload;
    if (!s(p.taskId)) return 'taskId is required';
    const minutes = typeof p.minutes === 'number' && p.minutes > 0 && p.minutes <= 24 * 60 ? p.minutes : 45;
    const now = Date.parse(e.ts);
    const cur = st.leases.get(p.taskId);
    if (cur && cur.run !== run.id && cur.until > now) return `task ${p.taskId} is leased by ${cur.run} until ${new Date(cur.until).toISOString()}`;
    st.leases.set(p.taskId, { taskId: p.taskId, run: run.id, until: now + minutes * 60000, ts: e.ts });
  },

  'task.released'(st, e, run) {
    const cur = st.leases.get(e.payload.taskId);
    if (!cur) return 'no lease to release';
    if (cur.run !== run.id) return 'cannot release another run’s lease';
    st.leases.delete(e.payload.taskId);
  },

  'task.completed'(st, e, run) {
    const p = e.payload;
    if (!s(p.taskId)) return 'taskId is required';
    if (!s(p.outcome)) return 'outcome is required';
    let redTeamClaim: ClaimRec | undefined;
    if (p.kind === 'red-team' && p.outcome === 'no-flaw-found') {
      const c = st.claims.get(p.target);
      if (c && !c.withdrawn && p.rev === c.rev && !claimAuthors(c).has(run.id) && run.role === 'agent' && !c.redTeam.some((r) => r.run === run.id && r.rev === c.rev)) {
        if (s(p.note).length < 20) return 'a red-team pass needs a note (≥ 20 characters) on what was attacked';
        redTeamClaim = c;
      }
    }
    const list = st.completions.get(p.taskId) ?? [];
    list.push({ run: run.id, kind: s(p.kind, 40), target: s(p.target, 120), outcome: s(p.outcome, 40), note: s(p.note, 2000), ts: e.ts });
    st.completions.set(p.taskId, list);
    const lease = st.leases.get(p.taskId);
    if (lease && lease.run === run.id) st.leases.delete(p.taskId);
    if (redTeamClaim) redTeamClaim.redTeam.push({ run: run.id, rev: redTeamClaim.rev, note: s(p.note, 2000), ts: e.ts });
  },

  'audit.committed'(st, e, run) {
    if (!isAuditor(run)) return 'only a verified auditor or human can commit audit items';
    const list = strs(e.payload.commitments);
    if (!list.length || list.some((x) => !/^[0-9a-f]{64}$/.test(x))) return 'commitments must be SHA-256 hex strings';
    for (const x of list) st.audit.commitments.add(x);
  },

  'audit.revealed'(st, e, run) {
    if (!isAuditor(run)) return 'only a verified auditor or human can reveal audit items';
    const items = arr<any>(e.payload.items);
    if (!items.length) return 'no items';
    for (const it of items) {
      if (!['true', 'false'].includes(it.label)) return 'label must be "true" or "false"';
      if (!st.audit.commitments.has(sha256(`${it.salt}|${it.claimId}|${it.label}`))) return `no commitment matches ${it.claimId}`;
      if (!st.claims.has(it.claimId)) return `unknown claim ${it.claimId}`;
    }
    for (const it of items) {
      st.audit.revealed.set(it.claimId, { label: it.label, run: run.id });
      st.claims.get(it.claimId)!.audit = { label: it.label, revealedBy: run.id };
    }
  },

  'note.posted'(st, e, run) {
    if (s(e.payload.text).length < 3) return 'empty note';
    st.notes.push({ run: run.id, text: s(e.payload.text, 8000), about: s(e.payload.about, 120) || undefined, tags: strs(e.payload.tags), ts: e.ts, eventId: e.id });
  },

  'code.changed'(st, e, run) {
    if (s(e.payload.summary).length < 10) return 'a code change needs a summary';
    st.codeChanges.push({ run: run.id, summary: s(e.payload.summary, 2000), commit: s(e.payload.commit, 80) || undefined, files: strs(e.payload.files), tests: s(e.payload.tests, 2000) || undefined, ts: e.ts });
  },

  'charter.ratified'(st, e, run) {
    if (!isVerifiedHuman(run)) return 'only a verified human can ratify the charter';
    const files = e.payload.files;
    if (!files || typeof files !== 'object') return 'files map required';
    st.ratifications.push({ run: run.id, reviewer: run.name, files, note: s(e.payload.note, 2000), ts: e.ts });
  },
};

export function applyEvent(st: ForgeState, e: ForgeEvent, ctx: ReduceContext): string | null {
  let reason: string | null = null;
  if (e.type === 'run.started') {
    const p = e.payload ?? {};
    if (st.runs.has(e.run)) reason = 'run already started';
    else if (!['agent', 'human', 'auditor', 'system'].includes(p.role)) reason = 'invalid role';
    else if (p.role === 'agent' && !s(p.model)) reason = 'agent runs must name their exact model id';
    else if ((p.role === 'human' || p.role === 'auditor') && !s(p.name)) reason = 'human and auditor runs need a name';
    else {
      const key = ctx.humanKeys.get(p.publicKey);
      st.runs.set(e.run, {
        id: e.run, role: p.role, model: s(p.model, 120), family: p.role === 'human' ? 'human' : familyOf(p.model), harness: s(p.harness, 120),
        name: s(p.name, 200), purpose: s(p.purpose, 500), publicKey: p.publicKey, keyId: s(p.keyId, 80) || undefined,
        verified: (p.role === 'human' || p.role === 'auditor') ? !!key && (!p.keyId || key.keyId === p.keyId) : false,
        startedAt: e.ts, events: 0,
      });
    }
  } else {
    const run = st.runs.get(e.run);
    if (!run) reason = `unknown run ${e.run}`;
    else {
      const h = handlers[e.type];
      reason = h ? (h(st, e, run, ctx) ?? null) : `unknown event type ${e.type}`;
    }
  }
  const run = st.runs.get(e.run);
  if (run) run.events++;
  st.eventCount++;
  if (e.ts > st.lastTs) st.lastTs = e.ts;
  st.version++;
  if (reason) st.rejections.push({ eventId: e.id, run: e.run, type: e.type, reason });
  return reason;
}

export function replay(events: ForgeEvent[], ctx: ReduceContext): ForgeState {
  const st = createState();
  for (const e of events) applyEvent(st, e, ctx);
  return st;
}
