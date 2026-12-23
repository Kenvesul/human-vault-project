import type { Forge } from './forge.ts';
import { ForgeError } from './forge.ts';
import * as claims from './ops/claims.ts';
import * as work from './ops/work.ts';
import * as query from './ops/query.ts';
import * as catalog from './ops/catalog.ts';
import * as gov from './ops/governance.ts';
import * as hv from './bridge/hv.ts';
import { writeReport, renderReport } from './interfaces/report.ts';
import { join } from 'node:path';

/**
 * One table drives both the CLI and the MCP server, so the two can never drift apart.
 * To add a capability: write the op, add one entry here, add a test.
 */

export type ParamType = 'string' | 'number' | 'boolean' | 'string[]' | 'json';
export interface ParamSpec { type: ParamType; description: string; required?: boolean; enum?: string[] }
export interface CommandSpec {
  name: string;
  summary: string;
  params: Record<string, ParamSpec>;
  positional?: string[];
  /** Exposed as an MCP tool. Human-only and filesystem-writing admin commands are not. */
  mcp?: boolean;
  group: 'work' | 'claims' | 'catalog' | 'query' | 'governance' | 'bridge' | 'session';
  run: (f: Forge, args: Record<string, any>) => unknown;
}

const str = (description: string, required = false, en?: string[]): ParamSpec => ({ type: 'string', description, required, enum: en });
const num = (description: string, required = false): ParamSpec => ({ type: 'number', description, required });
const bool = (description: string): ParamSpec => ({ type: 'boolean', description });
const list = (description: string, required = false): ParamSpec => ({ type: 'string[]', description, required });
const json = (description: string, required = false): ParamSpec => ({ type: 'json', description, required });

const EVIDENCE = 'Evidence items as "sourceId|locator|quote" strings (quote ≤ 300 chars, actually read).';

export const COMMANDS: CommandSpec[] = [
  {
    name: 'register', group: 'session', mcp: true, summary: 'Start a run (your identity in the ledger). Agents must give their exact model id.',
    params: { model: str('Exact model id, e.g. claude-opus-5-5 (required for agents)'), harness: str('Harness or client, e.g. claude-code'), name: str('Display name (required for humans)'), purpose: str('What this run intends to do'), role: str('agent (default), human, auditor', false, ['agent', 'human', 'auditor']), key: str('Human/auditor key id from forge keygen') },
    run: (f, a) => {
      if (a.role && a.role !== 'agent' && process.env.FORGE_MCP) throw new ForgeError('MCP sessions are agent runs only', 'forge.forbidden');
      const s = f.startRun({ role: a.role ?? 'agent', model: a.model, harness: a.harness, name: a.name, purpose: a.purpose, keyId: a.key });
      return { run: s.run, role: s.role, model: s.model, next: 'forge next  (or forge status for an overview)' };
    },
  },
  { name: 'whoami', group: 'session', mcp: true, summary: 'Show the active run.', params: {}, run: (f) => (f.session ? { run: f.session.run, role: f.session.role, model: f.session.model, events: f.state.runs.get(f.session.run)?.events } : { run: null, hint: 'forge register --model <exact-model-id>' }) },
  { name: 'status', group: 'work', mcp: true, summary: 'Overview: ledger health, claim statuses, open tasks.', params: {}, run: (f) => work.status(f) },
  {
    name: 'next', group: 'work', mcp: true, summary: 'Get (and lease) the highest-priority task you may do, with full instructions and a blind payload.',
    params: { kind: list('Only these task kinds (verify, red-team, check-source, revise, expand-frontier, build, …)'), lease: bool('Lease it (default true). --lease false to peek.'), minutes: num('Lease length in minutes'), audience: str('agent (default) or coder', false, ['agent', 'coder']) },
    run: (f, a) => work.next(f, a),
  },
  { name: 'tasks', group: 'work', mcp: true, summary: 'List open tasks.', params: { kind: list('Filter by kind'), limit: num('Max rows (default 25)'), audience: str('agent, coder or human', false, ['agent', 'coder', 'human']), all: bool('Include tasks unavailable to you') }, run: (f, a) => work.tasks(f, a) },
  { name: 'lease', group: 'work', mcp: true, summary: 'Lease a specific task.', positional: ['taskId'], params: { taskId: str('Task id', true), minutes: num('Lease minutes') }, run: (f, a) => work.lease(f, a as any) },
  { name: 'release', group: 'work', mcp: true, summary: 'Give a leased task back.', positional: ['taskId'], params: { taskId: str('Task id', true) }, run: (f, a) => work.release(f, a as any) },
  {
    name: 'complete', group: 'work', mcp: true, summary: 'Close a task: done, skipped, blocked, no-flaw-found (red-team), flaw-found.', positional: ['taskId'],
    params: { taskId: str('Task id', true), outcome: str('Outcome', true, ['done', 'skipped', 'blocked', 'no-flaw-found', 'flaw-found']), note: str('What you did or why you stopped'), kind: str('Task kind, if the task already disappeared'), target: str('Task target, if the task already disappeared') },
    run: (f, a) => work.complete(f, a as any),
  },
  {
    name: 'propose', group: 'claims', mcp: true, summary: 'Propose a new claim on a node or glossary term field. Use path "safety[+]" etc. to append.',
    params: { subject: str('Node or term id', true), path: str('Field path, e.g. summary, steps[2].instructions, safety[+]', true), text: str('Claim text; omit for an explicit unknown'), unknownReason: str('Why it is unknown (when text is omitted)'), context: str('Human-readable context, e.g. "Step 3: Fire the kiln"'), kind: str('summary, instruction, cue, failure, safety, success, specification, definition, substitution'), sources: list('Source ids'), evidence: list(EVIDENCE), facts: json('Structured facts: [{"property","min","max"|"value","unit","conditions","about"}]') },
    run: (f, a) => claims.propose(f, a as any),
  },
  {
    name: 'revise', group: 'claims', mcp: true, summary: 'Write a new revision of a claim (resets verification for the new text).', positional: ['claimId'],
    params: { claimId: str('Claim id', true), text: str('New text ("" for explicit unknown)'), unknownReason: str('Why unknown'), sources: list('Replace source ids'), evidence: list(EVIDENCE), reason: str('Why this revision', true) },
    run: (f, a) => claims.revise(f, a as any),
  },
  { name: 'facts', group: 'claims', mcp: true, summary: 'Set the structured facts of a claim.', positional: ['claimId'], params: { claimId: str('Claim id', true), facts: json('JSON array of facts', true), reason: str('Why') }, run: (f, a) => claims.setFacts(f, a as any) },
  {
    name: 'verify', group: 'claims', mcp: true, summary: 'Record your independent verdict on the current revision of a claim.', positional: ['claimId'],
    params: { claimId: str('Claim id', true), verdict: str('Verdict', true, ['supports', 'refutes', 'insufficient']), p: num('Your probability (0–1) that the claim is true', true), note: str('What you checked', true), evidence: list(EVIDENCE), rev: num('Revision you checked (defaults to current)') },
    run: (f, a) => claims.verify(f, a as any),
  },
  {
    name: 'challenge', group: 'claims', mcp: true, summary: 'Formally challenge a claim.', positional: ['claimId'],
    params: { claimId: str('Claim id', true), kind: str('Challenge kind', true, ['factual', 'source-mismatch', 'unsupported', 'unsafe', 'ambiguous', 'license', 'originality', 'scope']), argument: str('The argument (≥ 20 chars)', true), evidence: list(EVIDENCE) },
    run: (f, a) => claims.challenge(f, a as any),
  },
  { name: 'respond', group: 'claims', mcp: true, summary: 'Respond to a challenge.', positional: ['challengeId'], params: { challengeId: str('Challenge id', true), response: str('Response', true) }, run: (f, a) => claims.respond(f, a as any) },
  { name: 'resolve', group: 'claims', mcp: true, summary: 'Resolve a challenge as an independent third party.', positional: ['challengeId'], params: { challengeId: str('Challenge id', true), outcome: str('Outcome', true, ['upheld', 'dismissed']), rationale: str('Rationale (≥ 20 chars)', true) }, run: (f, a) => claims.resolve(f, a as any) },
  { name: 'withdraw', group: 'claims', mcp: true, summary: 'Withdraw a claim you wrote.', positional: ['claimId'], params: { claimId: str('Claim id', true), reason: str('Reason', true) }, run: (f, a) => claims.withdraw(f, a as any) },
  { name: 'rule', group: 'governance', summary: 'HUMAN ONLY: accept or reject the current revision of a claim.', positional: ['claimId', 'ruling'], params: { claimId: str('Claim id', true), ruling: str('accept or reject', true, ['accept', 'reject']), note: str('What you checked (≥ 20 chars)', true) }, run: (f, a) => claims.rule(f, a as any) },

  {
    name: 'source-add', group: 'catalog', mcp: true, summary: 'Register a source you have actually opened.',
    params: { id: str('Lowercase id, e.g. src-fao-irrigation-56', true), title: str('Title', true), url: str('URL'), kind: str('paper, book, standard, video, field-report, expert-testimony, other'), authors: str('Authors'), locator: str('Edition, chapter, pages'), license: str('Licence'), rights: str('unknown, reference-only, reuse-permitted', false, ['unknown', 'reference-only', 'reuse-permitted']), doi: str('DOI'), isbn: str('ISBN'), notes: str('Notes'), counterpartOf: list('National source ids this international standard parallels') },
    run: (f, a) => catalog.addSource(f, a as any),
  },
  {
    name: 'source-check', group: 'catalog', mcp: true, summary: 'Record a metadata check of a source against Crossref, Open Library or the URL.', positional: ['sourceId'],
    params: { sourceId: str('Source id', true), verdict: str('Verdict', true, ['match', 'partial', 'mismatch', 'not-found', 'unreachable']), method: str('crossref, openlibrary, url, manual'), note: str('What you compared', true), observed: json('What the authority returned, e.g. {"title":"…","year":2012}') },
    run: (f, a) => catalog.checkSource(f, a as any),
  },
  { name: 'term-propose', group: 'catalog', mcp: true, summary: 'Propose a new glossary term (provisional id T-…).', params: { name: str('Name', true), category: str('Category', true, ['Material', 'Tool', 'Process', 'Concept']), aliases: list('Aliases, e.g. Wikidata:Q…') }, run: (f, a) => catalog.proposeTerm(f, a as any) },
  {
    name: 'node-propose', group: 'catalog', mcp: true, summary: 'Propose a new technology node (provisional id N-…).',
    params: { title: str('Technique title (never a standard or agency name)', true), branch: str('P, A, F, M, C, E or S', true, ['P', 'A', 'F', 'M', 'C', 'E', 'S']), sub: str('Sub-block letter A–Z'), epoch: str('Epoch', true, ['Paleolithic', 'Neolithic', 'Bronze Age', 'Iron Age', 'Industrial', 'Information']), tags: list('Tags'), deps: list('Prerequisite node ids'), improves: list('Node ids this improves (non-blocking)'), inputs: list('Input glossary ids'), outputs: list('Output glossary ids'), tools: list('Tool glossary ids'), frontierKey: str('Key from registry/frontier.json'), hazard: str('Raise hazard', false, ['elevated', 'critical']), hazardReason: str('Why') },
    run: (f, a) => catalog.proposeNode(f, a as any),
  },
  { name: 'node-revise', group: 'catalog', mcp: true, summary: 'Change a node’s structure (deps, inputs, outputs, tools, epoch, hazard).', positional: ['nodeId'], params: { nodeId: str('Node id', true), changes: json('Fields to replace, e.g. {"deps":[{"nodeId":"PA000001","type":"prerequisite"}]}', true), reason: str('Reason', true) }, run: (f, a) => catalog.reviseNode(f, a as any) },
  { name: 'note', group: 'catalog', mcp: true, summary: 'Post a note to the shared journal (handoffs, dead ends, search logs).', params: { text: str('Note', true), about: str('Id it concerns'), tags: list('Tags, e.g. handoff, dead-end') }, run: (f, a) => catalog.note(f, a as any) },
  { name: 'notes', group: 'catalog', mcp: true, summary: 'Read the shared journal.', params: { about: str('Filter by id'), tag: str('Filter by tag'), limit: num('Max') }, run: (f, a) => catalog.notes(f, a as any) },
  { name: 'code-changed', group: 'catalog', mcp: true, summary: 'Record a code change you made to Forge (provenance for AI-written code).', params: { summary: str('What changed and why', true), commit: str('Commit sha'), files: list('Files'), tests: str('Test result line') }, run: (f, a) => catalog.codeChanged(f, a as any) },

  { name: 'show', group: 'query', mcp: true, summary: 'Show anything by id: claim dossier, node, term, source, challenge, task, run, finding.', positional: ['id'], params: { id: str('Id', true) }, run: (f, a) => query.show(f, a as any) },
  { name: 'search', group: 'query', mcp: true, summary: 'Search nodes, terms, claims and sources.', positional: ['query'], params: { query: str('Words', true), limit: num('Max'), types: list('node, term, claim, source') }, run: (f, a) => query.search(f, a as any) },
  { name: 'plan', group: 'query', mcp: true, summary: 'Build plan: every prerequisite of a node in order, plus what to gather and make.', positional: ['nodeId'], params: { nodeId: str('Target node', true) }, run: (f, a) => query.plan(f, a as any) },
  { name: 'frontier', group: 'query', mcp: true, summary: 'Bootstrap simulation: what can be built, wave by wave, from what you have.', params: { have: list('Glossary ids on hand'), done: list('Nodes already mastered'), strict: bool('Do not assume raw materials are gatherable') }, run: (f, a) => query.frontier(f, a as any) },
  { name: 'counterfactual', group: 'query', mcp: true, summary: 'What becomes unreachable if a node is lost or proven wrong.', positional: ['nodeId'], params: { nodeId: str('Node', true) }, run: (f, a) => query.counterfactual(f, a as any) },
  { name: 'graph', group: 'query', mcp: true, summary: 'Graph statistics: bottlenecks, depth, cycles, anachronisms, supply gaps.', params: {}, run: (f) => query.graphStats(f) },
  { name: 'consistency', group: 'query', mcp: true, summary: 'Contradictions, unit problems, duplicates, broken references.', params: { kind: str('fact-conflict, fact-problem, fact-ungrounded, duplicate, cycle, anachronism, dangling, source-failed'), limit: num('Max') }, run: (f, a) => query.consistency(f, a as any) },
  { name: 'leaderboard', group: 'query', mcp: true, summary: 'Calibration of each model against human rulings and audit claims.', params: {}, run: (f) => query.leaderboard(f) },
  { name: 'log', group: 'query', mcp: true, summary: 'Recent ledger events.', params: { limit: num('Max'), type: str('Event type prefix, e.g. claim.'), run: str('Run id') }, run: (f, a) => work.log(f, a as any) },
  { name: 'doctor', group: 'governance', mcp: true, summary: 'Check every invariant: ledger integrity, human gate, hazard policy, graph, protected files.', params: {}, run: (f) => gov.doctor(f) },

  { name: 'keygen', group: 'governance', summary: 'HUMAN ONLY: create a signing key (private key stays in ~/.forge/keys).', params: { name: str('Your name', true), orcid: str('ORCID iD') }, run: (f, a) => gov.keygen(f, a as any) },
  { name: 'ratify', group: 'governance', summary: 'HUMAN ONLY: ratify the current protected files (charter, invariants, hazard policy).', params: { note: str('What you reviewed', true) }, run: (f, a) => gov.ratify(f, a as any) },
  { name: 'audit-commit', group: 'governance', summary: 'AUDITOR: plant audit claims from a secret file outside the repo; only commitments enter the ledger.', params: { file: str('Secret JSON file path', true) }, run: (f, a) => gov.auditCommit(f, a as any) },
  { name: 'audit-reveal', group: 'governance', summary: 'AUDITOR: reveal audit labels so calibration can be scored.', params: { file: str('Secret JSON file path', true) }, run: (f, a) => gov.auditReveal(f, a as any) },

  { name: 'import-hv', group: 'bridge', summary: 'Import the Human Vault knowledge base : add new claims, follow moved ones, renew changed ones. Writes nothing if nothing changed.', params: { kb: str('Backup file (default from forge.config.json)'), excluded: str('Demo exclusion list (default from config)'), dryRun: bool('Report what would change without writing'), allowRemovals: bool('Allow withdrawing more than 10% of the imported claims') }, run: (f, a) => hv.importHv(f, a) },
  { name: 'export-review', group: 'bridge', mcp: true, summary: 'Export dossiers of claims at given statuses for human reviewers.', params: { status: list('Statuses (default ready-for-human)'), out: str('Output file'), limit: num('Max claims') }, run: (f, a) => hv.exportReview(f, a as any) },
  { name: 'export-hv', group: 'bridge', summary: 'EXPERIMENTAL: Human Vault backup-v2 patch with agent-revised claims as new revisions.', params: { out: str('Output file', true), kb: str('Base backup'), status: list('Statuses to include (default ready-for-human, accepted)') }, run: (f, a) => hv.exportHvPatch(f, a as any) },
  { name: 'report', group: 'bridge', mcp: true, summary: 'Write the Observatory HTML page.', params: { out: str('Output file (default data/observatory.html)') }, run: (f, a) => writeReport(f, a.out ?? join(f.root, 'data', 'observatory.html')) },
];

export function findCommand(name: string): CommandSpec | undefined {
  return COMMANDS.find((c) => c.name === name);
}

export { renderReport };
