import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { world, seed, ROOT } from './helpers.ts';
import { createMcpHandler, toolList } from '../src/interfaces/mcp.ts';
import { parseArgs, toText } from '../src/interfaces/cli.ts';
import { COMMANDS, findCommand } from '../src/commands.ts';

test('every command has a unique name and well-formed params', () => {
  const names = COMMANDS.map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
  for (const c of COMMANDS) for (const p of c.positional ?? []) assert.ok(c.params[p], `${c.name}: positional ${p} has no param`);
  const tools = toolList().map((t) => t.name);
  assert.ok(tools.includes('forge_verify') && tools.includes('forge_next') && tools.includes('forge_register'));
  assert.ok(!tools.includes('forge_rule') && !tools.includes('forge_keygen') && !tools.includes('forge_ratify'), 'human-only commands are not MCP tools');
});

test('CLI argument parsing: kebab options, lists, evidence, json, positionals', () => {
  const a = parseArgs(['c0123456789', '--verdict', 'supports', '--p', '0.8', '--note', 'ok note here', '--evidence', 'src-a|p. 3|a, b, c', '--evidence', 'src-b'], findCommand('verify')!);
  assert.deepEqual(a, { claimId: 'c0123456789', verdict: 'supports', p: 0.8, note: 'ok note here', evidence: ['src-a|p. 3|a, b, c', 'src-b'] });
  const b = parseArgs(['--subject', 'PA000001', '--path', 'safety[+]', '--sources', 'src-a,src-b', '--facts', '[{"property":"ph","value":4.6,"unit":"pH"}]', '--unknown-reason', 'none'], findCommand('propose')!);
  assert.deepEqual(b.sources, ['src-a', 'src-b']);
  assert.equal(b.unknownReason, 'none');
  assert.equal(b.facts[0].value, 4.6);
  assert.throws(() => parseArgs(['--bogus', '1'], findCommand('status')!), /unknown option/);
  assert.throws(() => parseArgs(['c0123456789', '--verdict', 'maybe', '--p', '1', '--note', 'x'], findCommand('verify')!), /must be one of/);
  assert.match(toText({ a: 1, b: [1, 2], c: { d: 'x' } }), /a: 1\nb: \[1, 2\]\nc: \n  d: x/);
});

test('MCP: initialize, list, register, call, resources and prompts', async () => {
  const w = world(); seed(w);
  const h = createMcpHandler(w.f);
  const init = await h.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  assert.equal(init.result.serverInfo.name, 'human-vault-forge');
  assert.equal(await h.handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  const list = await h.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.ok(list.result.tools.length > 25);
  const noSession = await h.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'forge_note', arguments: { text: 'hello' } } });
  assert.equal(noSession.result.isError, true);
  const reg = await h.handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'forge_register', arguments: { model: 'claude-opus-5-5', harness: 'claude-code' } } });
  assert.equal(reg.result.isError, false, reg.result.content[0].text);
  const humanTry = await h.handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'forge_register', arguments: { role: 'human', name: 'x' } } });
  assert.equal(humanTry.result.isError, true);
  const next = await h.handle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'forge_next', arguments: { kind: 'verify' } } });
  assert.equal(next.result.isError, false, next.result.content[0].text);
  assert.ok(next.result.structuredContent.payload.playbook);
  const prompts = await h.handle({ jsonrpc: '2.0', id: 7, method: 'prompts/get', params: { name: 'verifier', arguments: { tasks: '3' } } });
  assert.match(prompts.result.messages[0].content.text, /3 times/);
  const unknown = await h.handle({ jsonrpc: '2.0', id: 8, method: 'nope' });
  assert.equal(unknown.error.code, -32601);
  delete process.env.FORGE_MCP;
});

test('CLI runs end to end in a child process (register → next → verify → status)', () => {
  const w = world(); seed(w);
  const env = { ...process.env, FORGE_ROOT: w.dir, FORGE_SESSION: join(w.dir, '.forge', 'agent.json') };
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'bin', 'forge.ts'), ...args, '--json'], { env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`forge ${args.join(' ')} failed: ${r.stdout}${r.stderr}`);
    return JSON.parse(r.stdout);
  };
  assert.match(run('register', '--model', 'claude-opus-5-5', '--harness', 'test').run, /^r\d{8}-/);
  const nx = run('next', '--kind', 'verify');
  const v = run('verify', nx.task.target, '--verdict', 'insufficient', '--p', '0.5', '--note', 'could not open the source from here');
  assert.ok(v.event);
  assert.equal(run('status').ledger.rejectedEvents, 0);
  assert.equal(run('doctor').ok, true);
});
