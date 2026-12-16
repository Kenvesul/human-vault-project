import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomHex } from './core/canonical.ts';
import { newKeyPair, publicKeyFromPrivate } from './core/keys.ts';
import { appendEvents, ledgerFingerprint, loadLedger, sealEvent } from './core/ledger.ts';
import { applyEvent, createState } from './core/state.ts';
import type { ReduceContext } from './core/state.ts';
import type { ForgeConfig, ForgeEvent, ForgeState, HumanKey, Problem, Role } from './core/types.ts';
import { assessAll } from './domain/assess.ts';
import type { Assessment } from './domain/assess.ts';
import { calibrate } from './domain/calibration.ts';
import type { CalibrationReport } from './domain/calibration.ts';
import { consistencyReport } from './domain/consistency.ts';
import type { Finding } from './domain/consistency.ts';
import type { PropertyRegistry } from './domain/facts.ts';
import { indexGraph, reach } from './domain/graph.ts';
import type { GraphIndex } from './domain/graph.ts';
import { compileHazardPolicy } from './domain/hazard.ts';
import type { CompiledHazardPolicy, HazardPolicy } from './domain/hazard.ts';
import { newRunId } from './domain/identity.ts';
import { generateTasks } from './domain/tasks.ts';
import type { FrontierItem, RoadmapItem, Task } from './domain/tasks.ts';

export const FORGE_VERSION = '0.1.0';
export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export class ForgeError extends Error {
  code: string;
  constructor(message: string, code = 'forge.error') { super(message); this.code = code; }
}

export interface Session {
  run: string;
  role: Role;
  model: string;
  name?: string;
  seq: number;
  lastTs?: string;
  /** Ephemeral run key (agents, system). Never committed: sessions live in .forge/ which git ignores. */
  privateKey?: string;
  /** Long-term key file for humans and auditors, kept outside the repository. */
  keyFile?: string;
}

export interface ForgeOptions {
  root?: string;
  dataDir?: string;
  /** Path of the session file; `null` keeps the session in memory only (MCP server, tests). */
  sessionFile?: string | null;
  keysDir?: string;
  now?: () => number;
}

export interface StartRunOptions { role?: Role; model?: string; harness?: string; name?: string; purpose?: string; keyId?: string }

export interface Derived {
  version: number;
  calibration: CalibrationReport;
  assessments: Map<string, Assessment>;
  graph: GraphIndex;
  reach: Map<string, number>;
  findings: Finding[];
  tasks: Task[];
}

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export class Forge {
  root: string;
  dataDir: string;
  keysDir: string;
  config: ForgeConfig;
  properties: PropertyRegistry;
  hazardPolicy: CompiledHazardPolicy;
  humanKeys: Map<string, HumanKey>;
  frontierItems: FrontierItem[];
  roadmapItems: RoadmapItem[];
  events: ForgeEvent[] = [];
  heads = new Set<string>();
  problems: Problem[] = [];
  state: ForgeState = createState();
  fingerprint = '';
  session: Session | null = null;
  sessionFile: string | null;
  now: () => number;
  buffer: ForgeEvent[] | null = null;
  cache: Derived | null = null;

  constructor(opts: ForgeOptions = {}) {
    this.root = resolve(opts.root ?? process.env.FORGE_ROOT ?? DEFAULT_ROOT);
    this.dataDir = resolve(opts.dataDir ?? process.env.FORGE_DATA ?? join(this.root, 'data', 'ledger'));
    this.keysDir = resolve(opts.keysDir ?? process.env.FORGE_KEYS ?? join(homedir(), '.forge', 'keys'));
    this.sessionFile = opts.sessionFile === null ? null : resolve(opts.sessionFile ?? process.env.FORGE_SESSION ?? join(this.root, '.forge', 'session.json'));
    this.now = opts.now ?? (() => Date.now());
    this.config = readJson<ForgeConfig>(join(this.root, 'forge.config.json'), null as unknown as ForgeConfig);
    if (!this.config) throw new ForgeError(`no forge.config.json in ${this.root}`, 'forge.no-config');
    this.properties = readJson<{ properties: PropertyRegistry }>(join(this.root, 'registry', 'properties.json'), { properties: {} }).properties;
    this.hazardPolicy = compileHazardPolicy(readJson<HazardPolicy>(join(this.root, 'registry', 'hazard-policy.json'), { prohibited: { patterns: [] }, elevated: { terms: [] } }));
    this.frontierItems = readJson<{ items: FrontierItem[] }>(join(this.root, 'registry', 'frontier.json'), { items: [] }).items;
    this.roadmapItems = readJson<{ items: RoadmapItem[] }>(join(this.root, 'registry', 'code-roadmap.json'), { items: [] }).items;
    this.humanKeys = new Map();
    const hk = join(this.root, 'keys', 'humans');
    if (existsSync(hk)) for (const f of readdirSync(hk).filter((x) => x.endsWith('.json'))) {
      const k = readJson<HumanKey>(join(hk, f), null as unknown as HumanKey);
      if (k?.publicKey) this.humanKeys.set(k.publicKey, k);
    }
    this.reload();
    this.session = this.loadSession();
  }

  static open(opts: ForgeOptions = {}): Forge { return new Forge(opts); }

  ctx(): ReduceContext { return { humanKeys: this.humanKeys, hazard: this.hazardPolicy, properties: this.properties }; }

  reload(): void {
    const r = loadLedger(this.dataDir);
    this.events = r.events;
    this.problems = r.problems;
    this.heads = new Set(r.heads);
    this.fingerprint = r.fingerprint;
    const st = createState();
    const ctx = this.ctx();
    for (const e of r.events) applyEvent(st, e, ctx);
    this.state = st;
    this.cache = null;
  }

  /** Reload if another process appended to the ledger. Returns true when it did. */
  refreshIfChanged(): boolean {
    const fp = ledgerFingerprint(this.dataDir);
    if (fp === this.fingerprint) return false;
    const seq = this.session?.seq;
    this.reload();
    if (this.session && seq !== undefined) this.session.seq = Math.max(seq, this.maxSeq(this.session.run));
    return true;
  }

  derived(): Derived {
    if (this.cache && this.cache.version === this.state.version) return this.cache;
    const calibration = calibrate(this.state, this.config);
    const assessments = assessAll(this.state, this.config, this.hazardPolicy, calibration.weights);
    const graph = indexGraph(this.state);
    const r = reach(graph);
    const findings = consistencyReport(this.state, this.config);
    const tasks = generateTasks({ st: this.state, assessments, findings, graph, reach: r, frontier: this.frontierItems, roadmap: this.roadmapItems });
    this.cache = { version: this.state.version, calibration, assessments, graph, reach: r, findings, tasks };
    return this.cache;
  }

  maxSeq(run: string): number {
    let m = 0;
    for (const e of this.events) if (e.run === run && e.seq > m) m = e.seq;
    return m;
  }

  // ── sessions ──────────────────────────────────────────────────────────────

  loadSession(): Session | null {
    if (!this.sessionFile || !existsSync(this.sessionFile)) return null;
    try {
      const s = JSON.parse(readFileSync(this.sessionFile, 'utf8')) as Session;
      if (!this.state.runs.has(s.run)) return null;
      s.seq = Math.max(s.seq ?? 0, this.maxSeq(s.run));
      return s;
    } catch { return null; }
  }

  saveSession(): void {
    if (!this.sessionFile || !this.session) return;
    mkdirSync(dirname(this.sessionFile), { recursive: true });
    writeFileSync(this.sessionFile, JSON.stringify(this.session, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  startRun(opts: StartRunOptions): Session {
    const role: Role = opts.role ?? 'agent';
    let privateKey: string | undefined; let keyFile: string | undefined; let publicKey: string;
    if (role === 'human' || role === 'auditor') {
      if (!opts.keyId) throw new ForgeError('human and auditor runs need --key <keyId> (create one with `forge keygen`)');
      keyFile = join(this.keysDir, `${opts.keyId}.pem`);
      if (!existsSync(keyFile)) throw new ForgeError(`private key ${keyFile} not found`);
      publicKey = publicKeyFromPrivate(readFileSync(keyFile, 'utf8'));
      const reg = this.humanKeys.get(publicKey);
      if (!reg) throw new ForgeError(`key ${opts.keyId} is not registered in keys/humans/; commit its public record first`);
      opts = { ...opts, name: opts.name || reg.name };
    } else {
      if (role === 'agent' && !opts.model) throw new ForgeError('agents must give their exact model id (--model), e.g. claude-opus-5-5');
      const kp = newKeyPair(); privateKey = kp.privateKey; publicKey = kp.publicKey;
    }
    const run = newRunId(new Date(this.now()), randomHex(3));
    this.session = { run, role, model: opts.model ?? '', name: opts.name, seq: 0, privateKey, keyFile };
    this.write('run.started', { role, model: opts.model ?? '', harness: opts.harness ?? '', name: opts.name ?? '', purpose: opts.purpose ?? '', publicKey, keyId: opts.keyId });
    return this.session;
  }

  requireSession(): Session {
    if (!this.session) throw new ForgeError('no active run: register first (`forge register --model <exact-model-id>` or the forge_register tool)', 'forge.no-session');
    return this.session;
  }

  privateKeyFor(s: Session): string {
    if (s.privateKey) return s.privateKey;
    if (s.keyFile) return readFileSync(s.keyFile, 'utf8');
    throw new ForgeError('session has no signing key');
  }

  nextTs(s: Session): string {
    let t = this.now();
    if (s.lastTs) t = Math.max(t, Date.parse(s.lastTs) + 1);
    return new Date(t).toISOString();
  }

  /** Validate, seal, apply and persist one event. Throws ForgeError and writes nothing if a rule rejects it. */
  write(type: string, payload: unknown): ForgeEvent {
    const s = this.requireSession();
    const body = { v: 1 as const, run: s.run, seq: s.seq + 1, ts: this.nextTs(s), type, parents: [...this.heads].sort(), payload: JSON.parse(JSON.stringify(payload ?? {})) };
    const e = sealEvent(body, this.privateKeyFor(s));
    const st = this.state;
    const snap = { count: st.eventCount, version: st.version, lastTs: st.lastTs, rejections: st.rejections.length, runEvents: st.runs.get(s.run)?.events };
    const reason = applyEvent(st, e, this.ctx());
    if (reason) {
      st.eventCount = snap.count; st.version = snap.version; st.lastTs = snap.lastTs; st.rejections.length = snap.rejections;
      const r = st.runs.get(s.run); if (r && snap.runEvents !== undefined) r.events = snap.runEvents;
      if (type === 'run.started') this.session = null;
      throw new ForgeError(reason, 'forge.rejected');
    }
    s.seq += 1; s.lastTs = e.ts;
    this.events.push(e);
    for (const p of e.parents) this.heads.delete(p);
    this.heads.add(e.id);
    if (this.buffer) this.buffer.push(e);
    else { appendEvents(this.dataDir, [e]); this.fingerprint = ledgerFingerprint(this.dataDir); this.saveSession(); }
    return e;
  }

  /** Write many events with one file append (imports). */
  batch<T>(fn: () => T): T {
    if (this.buffer) return fn();
    this.buffer = [];
    try {
      const out = fn();
      appendEvents(this.dataDir, this.buffer);
      this.fingerprint = ledgerFingerprint(this.dataDir);
      this.saveSession();
      return out;
    } catch (err) {
      // Nothing was persisted: rebuild state from disk so memory matches the ledger again.
      this.buffer = null;
      this.reload();
      if (this.session) {
        if (!this.state.runs.has(this.session.run)) this.session = null;
        else { this.session.seq = this.maxSeq(this.session.run); this.session.lastTs = undefined; }
      }
      throw err;
    } finally { this.buffer = null; }
  }

  resolvePath(p: string): string { return resolve(this.root, p); }
}
