import { randomHex, shortHash } from '../core/canonical.ts';
import { MAJORS, EPOCHS, SOURCE_ID, TERM_CATEGORIES } from '../core/state.ts';
import type { Forge } from '../forge.ts';
import { ForgeError } from '../forge.ts';
import { autoComplete, requireText } from './common.ts';

export function addSource(f: Forge, a: { id: string; title: string; url?: string; kind?: string; authors?: string; locator?: string; license?: string; rights?: string; doi?: string; isbn?: string; notes?: string; counterpartOf?: string[] }) {
  const id = requireText(a.id, 'id').toLowerCase();
  if (!SOURCE_ID.test(id)) throw new ForgeError('source id: lowercase letters, digits and . _ : - (e.g. src-usda-wood-handbook)', 'forge.bad-input');
  const e = f.write('source.registered', { ...a, id, title: requireText(a.title, 'title') });
  return { sourceId: id, event: e.id };
}

export function checkSource(f: Forge, a: { sourceId: string; verdict: string; method?: string; note: string; observed?: unknown }) {
  const observed = typeof a.observed === 'string' ? JSON.parse(a.observed) : a.observed;
  const e = f.write('source.checked', { sourceId: a.sourceId, verdict: a.verdict, method: a.method ?? 'manual', note: requireText(a.note, 'note', 10), observed });
  autoComplete(f, ['check-source'], a.sourceId);
  return { sourceId: a.sourceId, event: e.id };
}

export function proposeTerm(f: Forge, a: { name: string; category: string; aliases?: string[] }) {
  if (!(TERM_CATEGORIES as readonly string[]).includes(a.category)) throw new ForgeError(`category must be one of ${TERM_CATEGORIES.join(', ')}`, 'forge.bad-input');
  const name = requireText(a.name, 'name');
  const dup = [...f.state.terms.values()].find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (dup) throw new ForgeError(`term "${name}" already exists as ${dup.id}`, 'forge.duplicate');
  let id = '';
  do { id = 'T-' + shortHash(`${name}|${randomHex(3)}`, 6); } while (f.state.terms.has(id));
  const e = f.write('term.registered', { id, name, category: a.category, aliases: a.aliases ?? [] });
  return { termId: id, event: e.id, next: `forge propose --subject ${id} --path definition --text "..." --evidence "<sourceId>|<locator>|<quote>"` };
}

export function proposeNode(f: Forge, a: { title: string; branch: string; sub?: string; epoch: string; tags?: string[]; deps?: string[]; improves?: string[]; inputs?: string[]; outputs?: string[]; tools?: string[]; frontierKey?: string; hazard?: string; hazardReason?: string }) {
  const branch = requireText(a.branch, 'branch').toUpperCase();
  if (!(MAJORS as readonly string[]).includes(branch)) throw new ForgeError(`branch must be one of ${MAJORS.join(', ')} (P primitive, A agriculture, F fire/thermal, M mechanics/metallurgy, C chemistry, E electronics, S computing)`, 'forge.bad-input');
  const sub = (a.sub ?? 'Z').toUpperCase();
  if (!/^[A-Z]$/.test(sub)) throw new ForgeError('sub must be one letter A–Z', 'forge.bad-input');
  if (!(EPOCHS as readonly string[]).includes(a.epoch)) throw new ForgeError(`epoch must be one of ${EPOCHS.join(', ')}`, 'forge.bad-input');
  const title = requireText(a.title, 'title');
  const dup = [...f.state.nodes.values()].find((n) => n.title.toLowerCase() === title.toLowerCase());
  if (dup) throw new ForgeError(`a node titled "${title}" already exists: ${dup.id}`, 'forge.duplicate');
  let id = '';
  do { id = `N-${branch}${sub}-` + shortHash(`${title}|${randomHex(3)}`, 6); } while (f.state.nodes.has(id));
  const res = (l?: string[]) => (l ?? []).map((g) => ({ glossaryId: g }));
  const deps = [...(a.deps ?? []).map((nodeId) => ({ nodeId, type: 'prerequisite' })), ...(a.improves ?? []).map((nodeId) => ({ nodeId, type: 'improves' }))];
  const e = f.write('node.registered', {
    id, title, epoch: a.epoch, tags: a.tags ?? [], deps, inputs: res(a.inputs), outputs: res(a.outputs), tools: a.tools ?? [],
    frontierKey: a.frontierKey, hazard: a.hazard ? { level: a.hazard, reason: a.hazardReason ?? '' } : undefined,
  });
  return { nodeId: id, event: e.id, hazard: f.state.nodes.get(id)!.hazard, next: [`forge propose --subject ${id} --path summary --text "..." --evidence "..."`, `forge propose --subject ${id} --path "steps[+].instructions" --context "Step 1: ..." --text "..."`, `forge propose --subject ${id} --path "safety[+]" --text "..."`] };
}

export function reviseNode(f: Forge, a: { nodeId: string; changes: unknown; reason: string }) {
  const changes = typeof a.changes === 'string' ? JSON.parse(a.changes) : a.changes;
  const e = f.write('node.revised', { id: a.nodeId, changes, reason: requireText(a.reason, 'reason', 10) });
  for (const fd of f.derived().findings) if (fd.refs.includes(a.nodeId)) autoComplete(f, ['fix-integrity'], fd.id);
  return { nodeId: a.nodeId, event: e.id, node: f.state.nodes.get(a.nodeId) };
}

export function note(f: Forge, a: { text: string; about?: string; tags?: string[] }) {
  const e = f.write('note.posted', { text: requireText(a.text, 'text', 3), about: a.about, tags: a.tags ?? [] });
  return { event: e.id };
}

export function notes(f: Forge, a: { about?: string; tag?: string; limit?: number }) {
  const list = f.state.notes.filter((n) => (!a.about || n.about === a.about) && (!a.tag || n.tags.includes(a.tag)));
  return { total: list.length, notes: list.slice(-(a.limit ?? 20)).reverse().map((n) => ({ ...n, model: f.state.runs.get(n.run)?.model })) };
}

export function codeChanged(f: Forge, a: { summary: string; commit?: string; files?: string[]; tests?: string }) {
  const e = f.write('code.changed', { summary: requireText(a.summary, 'summary', 10), commit: a.commit, files: a.files ?? [], tests: a.tests });
  return { event: e.id };
}
