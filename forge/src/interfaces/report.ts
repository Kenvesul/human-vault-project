import { writeFileSync } from 'node:fs';
import type { Forge } from '../forge.ts';
import { FORGE_VERSION } from '../forge.ts';
import { depths } from '../domain/graph.ts';
import { availability } from '../domain/tasks.ts';
import { status } from '../ops/work.ts';

/** The Observatory: one self-contained HTML page (no scripts from elsewhere, no fonts, no network). */

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const STATUS_ORDER = ['accepted', 'ready-for-human', 'corroborating', 'proposed', 'contested', 'needs-revision', 'refuted', 'unknown', 'rejected', 'withdrawn', 'audit-false'];
const STATUS_COLOR: Record<string, string> = {
  accepted: '#1f8a4c', 'ready-for-human': '#2f6fd6', corroborating: '#5aa0e6', proposed: '#9aa4b2', contested: '#d98a1c', 'needs-revision': '#e0b040',
  refuted: '#c8423b', unknown: '#7d68c4', rejected: '#7a2b27', withdrawn: '#5d6470', 'audit-false': '#3d3d3d',
};

export function renderReport(f: Forge): string {
  const s = status(f);
  const d = f.derived();
  const st = f.state;
  const total = Math.max(1, st.claims.size);
  const bar = STATUS_ORDER.filter((k) => s.knowledge.byStatus[k]).map((k) => `<span class="seg" style="width:${(100 * s.knowledge.byStatus[k]) / total}%;background:${STATUS_COLOR[k]}" title="${k}: ${s.knowledge.byStatus[k]}"></span>`).join('');
  const legend = STATUS_ORDER.filter((k) => s.knowledge.byStatus[k]).map((k) => `<span class="lg"><i style="background:${STATUS_COLOR[k]}"></i>${k} <b>${s.knowledge.byStatus[k]}</b></span>`).join('');

  const branchNames: Record<string, string> = { P: 'Primitive', A: 'Agriculture', F: 'Fire & thermal', M: 'Mechanics & metallurgy', C: 'Chemistry', E: 'Electronics', S: 'Computing' };
  const perBranch = new Map<string, Record<string, number>>();
  for (const c of st.claims.values()) {
    const n = st.nodes.get(c.subject); const b = n ? n.branch : 'G';
    const row = perBranch.get(b) ?? {}; const a = d.assessments.get(c.id)!; row[a.status] = (row[a.status] ?? 0) + 1; row.total = (row.total ?? 0) + 1; perBranch.set(b, row);
  }
  const branchRows = [...perBranch.entries()].sort().map(([b, row]) => `<tr><td>${esc(branchNames[b] ?? 'Glossary')}</td><td class="n">${row.total}</td>${['ready-for-human', 'corroborating', 'proposed', 'contested', 'refuted', 'unknown'].map((k) => `<td class="n">${row[k] ?? 0}</td>`).join('')}</tr>`).join('');

  // Layered technology graph: x = prerequisite depth, colour = share of claims at or past corroboration.
  const dep = depths(d.graph);
  const layers = new Map<number, string[]>();
  for (const n of d.graph.nodes) { const k = Math.max(0, dep.get(n.id) ?? 0); const l = layers.get(k) ?? []; l.push(n.id); layers.set(k, l); }
  const maxLayer = Math.max(0, ...layers.keys()); const maxRows = Math.max(1, ...[...layers.values()].map((l) => l.length));
  const W = 150 * (maxLayer + 1) + 40, H = 26 * maxRows + 40;
  const pos = new Map<string, [number, number]>();
  for (const [k, ids] of layers) ids.sort().forEach((id, i) => pos.set(id, [30 + k * 150, 25 + i * 26]));
  const health = (id: string) => {
    const ids = st.bySubject.get(id) ?? []; if (!ids.length) return 0;
    return ids.filter((c) => ['accepted', 'ready-for-human', 'corroborating'].includes(d.assessments.get(c)!.status)).length / ids.length;
  };
  const edges = d.graph.nodes.flatMap((n) => (d.graph.prereqs.get(n.id) ?? []).map((p) => { const [x1, y1] = pos.get(p)!; const [x2, y2] = pos.get(n.id)!; return `<path d="M${x1 + 110},${y1} C${x1 + 135},${y1} ${x2 - 25},${y2} ${x2},${y2}" class="edge"/>`; })).join('');
  const dots = d.graph.nodes.map((n) => {
    const [x, y] = pos.get(n.id)!; const h = health(n.id); const hz = n.hazard.level;
    return `<g><title>${esc(n.id)} · ${esc(n.title)} · ${Math.round(h * 100)}% corroborated · hazard ${hz}</title><rect x="${x}" y="${y - 9}" width="110" height="18" rx="4" style="fill:hsl(${Math.round(h * 120)},55%,42%)" class="${hz !== 'none' ? 'hz-' + hz : ''}"/><text x="${x + 5}" y="${y + 4}">${esc(n.id)} ${esc(n.title.slice(0, 10))}</text></g>`;
  }).join('');

  const now = f.now();
  const topTasks = d.tasks.filter((t) => t.audience === 'agent' && availability(t, null, st, now).available).slice(0, 20)
    .map((t) => `<tr><td><code>${esc(t.id)}</code></td><td>${esc(t.kind)}</td><td class="n">${t.priority}</td><td>${esc(t.hazard)}</td><td>${esc(t.title)}</td></tr>`).join('');
  const leaders = d.calibration.models.map((m) => `<tr><td>${esc(m.model)}</td><td>${esc(m.family)}</td><td class="n">${m.runs}</td><td class="n">${m.verifications}</td><td class="n">${m.graded}</td><td class="n">${m.brier ?? '—'}</td><td class="n">${m.accuracy ?? '—'}</td><td class="n">${m.auditCaught}/${m.auditSeen}</td><td class="n">${m.challengesUpheld}/${m.challenges}</td><td class="n">${m.weight}</td></tr>`).join('');
  const findings = d.findings.filter((x) => x.severity !== 'info').slice(0, 25).map((x) => `<li><b class="sev-${x.severity}">${esc(x.kind)}</b> ${esc(x.message)}</li>`).join('');
  const recent = f.events.slice(-25).reverse().map((e) => { const r = st.runs.get(e.run); return `<tr><td>${esc(e.ts.slice(0, 19).replace('T', ' '))}</td><td>${esc(r?.model || r?.role)}</td><td>${esc(e.type)}</td><td>${esc(JSON.stringify(e.payload).slice(0, 110))}</td></tr>`; }).join('');
  const ready = [...st.claims.values()].filter((c) => d.assessments.get(c.id)!.status === 'ready-for-human').slice(0, 15)
    .map((c) => `<li><code>${esc(c.id)}</code> ${esc(c.subject)} — ${esc(String(c.text).slice(0, 160))}</li>`).join('') || '<li class="muted">None yet. Independent agents have not brought any claim to quorum.</li>';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Human Vault Forge · Observatory</title><style>
:root{--bg:#0f1216;--panel:#171b21;--ink:#e6e9ee;--muted:#8b95a3;--line:#2a313b;--accent:#5aa0e6}
@media (prefers-color-scheme:light){:root{--bg:#f6f7f9;--panel:#fff;--ink:#1b2027;--muted:#5d6672;--line:#dde1e6;--accent:#2f6fd6}}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink)}
header{padding:28px 32px 8px}h1{margin:0;font-size:22px}h2{font-size:15px;margin:0 0 12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.muted{color:var(--muted)}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px;padding:16px 32px 40px}
section{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px;overflow:auto}section.wide{grid-column:1/-1}
.kpis{display:flex;flex-wrap:wrap;gap:10px}.kpi{flex:1 1 120px;border:1px solid var(--line);border-radius:8px;padding:10px 12px}.kpi b{display:block;font-size:22px}
.bar{display:flex;height:18px;border-radius:5px;overflow:hidden;margin:6px 0 10px;border:1px solid var(--line)}.seg{display:block;height:100%}
.lg{display:inline-flex;align-items:center;gap:5px;margin:0 12px 6px 0;font-size:12px}.lg i{width:10px;height:10px;border-radius:2px;display:inline-block}
table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{padding:5px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums}
code{font:12px ui-monospace,SFMono-Regular,Consolas,monospace}svg text{font:10px ui-monospace,Consolas,monospace;fill:#fff}.edge{fill:none;stroke:var(--line);stroke-width:1.2}
.hz-critical{stroke:#ff6b5e;stroke-width:2}.hz-elevated{stroke:#f2b84b;stroke-width:1.2}.sev-error{color:#e5534b}.sev-warning{color:#d29922}ul{margin:0;padding-left:18px}li{margin:3px 0}
</style></head><body>
<header><h1>Human Vault Forge · Observatory</h1><p class="muted">Forge ${esc(FORGE_VERSION)} · generated ${esc(new Date(f.now()).toISOString())} · ${s.ledger.events} signed events from ${s.ledger.runs} runs · ${s.ledger.integrityProblems} integrity problems · agent consensus is not human confidence</p></header>
<main>
<section class="wide"><h2>Knowledge</h2><div class="kpis">
<div class="kpi"><b>${s.knowledge.nodes}</b>nodes</div><div class="kpi"><b>${s.knowledge.terms}</b>glossary terms</div><div class="kpi"><b>${s.knowledge.sources}</b>sources</div>
<div class="kpi"><b>${s.knowledge.claims}</b>claims</div><div class="kpi"><b>${s.knowledge.byStatus['ready-for-human'] ?? 0}</b>ready for a human</div><div class="kpi"><b>${s.knowledge.byStatus.accepted ?? 0}</b>human-accepted</div>
<div class="kpi"><b>${s.tasks.open}</b>open agent tasks</div><div class="kpi"><b>${s.agents.families.length}</b>model families</div></div>
<div class="bar">${bar}</div><div>${legend}</div></section>
<section class="wide"><h2>Technology graph</h2><p class="muted">Columns are prerequisite depth. Colour runs from red (no claim corroborated) to green (all corroborated or better). Outlines mark elevated and critical hazard.</p><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${edges}${dots}</svg></section>
<section><h2>Claims by branch</h2><table><tr><th>Branch</th><th>Total</th><th>Ready</th><th>Corrob.</th><th>Proposed</th><th>Contested</th><th>Refuted</th><th>Unknown</th></tr>${branchRows}</table></section>
<section><h2>Ready for human review</h2><ul>${ready}</ul></section>
<section class="wide"><h2>Calibration leaderboard</h2><table><tr><th>Model</th><th>Family</th><th>Runs</th><th>Verdicts</th><th>Graded</th><th>Brier</th><th>Accuracy</th><th>Traps caught</th><th>Challenges upheld</th><th>Weight</th></tr>${leaders || '<tr><td colspan="10" class="muted">No agent activity yet.</td></tr>'}</table></section>
<section><h2>Highest-priority work</h2><table><tr><th>Task</th><th>Kind</th><th>Priority</th><th>Hazard</th><th>Title</th></tr>${topTasks}</table></section>
<section><h2>Consistency findings</h2><ul>${findings || '<li class="muted">No conflicts found.</li>'}</ul></section>
<section class="wide"><h2>Recent ledger events</h2><table><tr><th>Time (UTC)</th><th>Actor</th><th>Event</th><th>Payload</th></tr>${recent}</table></section>
</main></body></html>`;
}

export function writeReport(f: Forge, out: string): { written: string } {
  writeFileSync(out, renderReport(f), 'utf8');
  return { written: out };
}
