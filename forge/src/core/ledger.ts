import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { canonical, sha256 } from './canonical.ts';
import { signText, verifyText } from './keys.ts';
import type { ForgeEvent, Problem } from './types.ts';

/**
 * The ledger is a causal DAG of signed events, stored as one JSONL file per run.
 *
 * - Each run appends only to its own file, so parallel agents never contend for a lock
 *   and git merges of different branches never conflict.
 * - Each event names its causal parents (the heads the writer had seen). Replay uses a
 *   deterministic topological order: parents first, ties broken by timestamp then id.
 * - `id` = SHA-256 of the canonical event without `id`/`sig`; `sig` = Ed25519 signature of `id`
 *   by the key declared in the run's first event (`run.started`).
 */

export function eventBody(e: Omit<ForgeEvent, 'id' | 'sig'>): string {
  return canonical({ v: e.v, run: e.run, seq: e.seq, ts: e.ts, type: e.type, parents: e.parents, payload: e.payload });
}

export function sealEvent(body: Omit<ForgeEvent, 'id' | 'sig'>, privatePem: string): ForgeEvent {
  const id = sha256(eventBody(body));
  return { ...body, id, sig: signText(privatePem, id) };
}

export interface LoadResult {
  events: ForgeEvent[];
  problems: Problem[];
  heads: string[];
  fingerprint: string;
}

/** Cheap signature of the ledger directory: file names and sizes. */
export function ledgerFingerprint(dir: string): string {
  if (!existsSync(dir)) return '';
  return readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort()
    .map((f) => `${f}:${statSync(join(dir, f)).size}`).join('|');
}

export function runFile(dir: string, run: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(run)) throw new Error(`Unsafe run id: ${run}`);
  return join(dir, `${run}.jsonl`);
}

export function appendEvents(dir: string, events: ForgeEvent[]): void {
  if (!events.length) return;
  mkdirSync(dir, { recursive: true });
  const byRun = new Map<string, string[]>();
  for (const e of events) {
    const lines = byRun.get(e.run) ?? [];
    lines.push(JSON.stringify(e));
    byRun.set(e.run, lines);
  }
  for (const [run, lines] of byRun) appendFileSync(runFile(dir, run), lines.join('\n') + '\n', 'utf8');
}

class MinHeap<T> {
  items: T[] = [];
  less: (a: T, b: T) => boolean;
  constructor(less: (a: T, b: T) => boolean) { this.less = less; }
  get size(): number { return this.items.length; }
  push(item: T): void {
    const a = this.items; a.push(item);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p; }
  }
  pop(): T | undefined {
    const a = this.items; if (!a.length) return undefined;
    const top = a[0]; const last = a.pop()!;
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

const eventLess = (a: ForgeEvent, b: ForgeEvent) => (a.ts === b.ts ? a.id < b.id : a.ts < b.ts);

/** Deterministic topological order. Events whose parents are missing are returned in `orphans`. */
export function orderEvents(events: ForgeEvent[]): { ordered: ForgeEvent[]; orphans: ForgeEvent[] } {
  const byId = new Map(events.map((e) => [e.id, e]));
  const pending = new Map<string, number>();
  const children = new Map<string, ForgeEvent[]>();
  const heap = new MinHeap<ForgeEvent>(eventLess);
  for (const e of events) {
    let missing = 0;
    for (const p of new Set(e.parents)) {
      if (!byId.has(p)) { missing = -1; break; }
      missing++;
      const list = children.get(p) ?? []; list.push(e); children.set(p, list);
    }
    if (missing === 0) heap.push(e);
    else pending.set(e.id, missing);
  }
  const ordered: ForgeEvent[] = [];
  while (heap.size) {
    const e = heap.pop()!;
    ordered.push(e);
    for (const c of children.get(e.id) ?? []) {
      const left = (pending.get(c.id) ?? 0) - 1;
      if (left === 0) { pending.delete(c.id); heap.push(c); } else pending.set(c.id, left);
    }
  }
  const placed = new Set(ordered.map((e) => e.id));
  return { ordered, orphans: events.filter((e) => !placed.has(e.id)) };
}

export function loadLedger(dir: string): LoadResult {
  const problems: Problem[] = [];
  const all: ForgeEvent[] = [];
  const seen = new Set<string>();
  if (existsSync(dir)) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort()) {
      const run = file.slice(0, -'.jsonl'.length);
      const lines = readFileSync(join(dir, file), 'utf8').split('\n');
      let key = '';
      let expectSeq = 1;
      lines.forEach((line, index) => {
        if (!line.trim()) return;
        const where = `${file}:${index + 1}`;
        let e: ForgeEvent;
        try { e = JSON.parse(line); } catch { problems.push({ severity: 'error', code: 'ledger.parse', message: `Unparseable line at ${where}`, ref: where }); return; }
        if (e.run !== run) { problems.push({ severity: 'error', code: 'ledger.run-mismatch', message: `Event in ${file} claims run ${e.run}`, ref: where }); return; }
        if (sha256(eventBody(e)) !== e.id) { problems.push({ severity: 'error', code: 'ledger.hash', message: `Hash mismatch at ${where}: the event was altered after it was written`, ref: where }); return; }
        if (e.seq === 1) {
          if (e.type !== 'run.started' || typeof e.payload?.publicKey !== 'string') { problems.push({ severity: 'error', code: 'ledger.first-event', message: `${file} does not start with run.started`, ref: where }); return; }
          key = e.payload.publicKey;
        }
        if (!key) { problems.push({ severity: 'error', code: 'ledger.no-key', message: `No run key before ${where}`, ref: where }); return; }
        if (!verifyText(key, e.id, e.sig)) { problems.push({ severity: 'error', code: 'ledger.signature', message: `Bad signature at ${where}`, ref: where }); return; }
        if (e.seq !== expectSeq) problems.push({ severity: 'error', code: 'ledger.seq', message: `Sequence gap in ${file}: expected ${expectSeq}, found ${e.seq}`, ref: where });
        expectSeq = e.seq + 1;
        if (seen.has(e.id)) return;
        seen.add(e.id);
        all.push(e);
      });
    }
  }
  const { ordered, orphans } = orderEvents(all);
  for (const o of orphans) problems.push({ severity: 'error', code: 'ledger.orphan', message: `Event ${o.id.slice(0, 12)} (${o.type}) references a parent that is not in the ledger`, ref: o.id });
  return { events: ordered, problems, heads: computeHeads(ordered), fingerprint: ledgerFingerprint(dir) };
}

export function computeHeads(events: ForgeEvent[]): string[] {
  const referenced = new Set<string>();
  for (const e of events) for (const p of e.parents) referenced.add(p);
  return events.filter((e) => !referenced.has(e.id)).map((e) => e.id).sort();
}
