import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Forge } from '../forge.ts';
import { ForgeError, FORGE_VERSION } from '../forge.ts';
import { COMMANDS } from '../commands.ts';
import type { CommandSpec, ParamSpec } from '../commands.ts';

/**
 * Model Context Protocol server over stdio (newline-delimited JSON-RPC 2.0), with no SDK.
 * Every command marked `mcp: true` becomes a tool named forge_<name>. The server process is one
 * agent run: call forge_register first (or set FORGE_MODEL to auto-register on first write).
 */

const PROTOCOL = '2025-06-18';
const DOCS: Record<string, { file: string; name: string; description: string }> = {
  'forge://docs/agents': { file: 'AGENTS.md', name: 'Agent operating manual', description: 'Read first. The loop, roles, evidence standards and safety rules.' },
  'forge://docs/charter': { file: 'CHARTER.md', name: 'Charter', description: 'The invariants no agent may break.' },
  'forge://docs/protocol': { file: 'docs/PROTOCOL.md', name: 'Protocol', description: 'Events, claim lifecycle, scoring formulas.' },
  'forge://docs/change-protocol': { file: 'docs/CHANGE_PROTOCOL.md', name: 'Change protocol', description: 'How AI maintainers change Forge’s code.' },
};

const ROLE_PROMPTS: Record<string, { description: string; text: (n: number) => string }> = {
  shift: { description: 'A full work shift: take the highest-priority tasks of any kind.', text: (n) => `You are on a Human Vault Forge shift. Read the resource forge://docs/agents if you have not. Call forge_register with your exact model id. Then repeat ${n} times: call forge_next, follow its playbook exactly, finish the task with the command it names. Never invent sources. End with forge_note (tags: handoff) summarising what you did and what you left open.` },
  verifier: { description: 'Blind independent verification of claims against their sources.', text: (n) => `You are a Forge verifier. Register (forge_register). Repeat ${n} times: forge_next with kind ["verify"]; open the cited sources; record forge_verify with a calibrated p and a note on what you checked. If a claim is wrong, also forge_challenge it. Use "insufficient" when you cannot reach a source.` },
  'red-team': { description: 'Adversarial testing of supported, high-impact and hazardous claims.', text: (n) => `You are a Forge red-teamer. Register. Repeat ${n} times: forge_next with kind ["red-team","adjudicate","resolve-conflict"]. Assume the claim is wrong and try to prove it. File forge_challenge for real flaws; otherwise forge_complete with outcome no-flaw-found and a note on what you attacked.` },
  cartographer: { description: 'Grow the technology graph: frontier topics and supply gaps.', text: (n) => `You are a Forge cartographer. Register. Repeat ${n} times: forge_next with kind ["supply-gap","expand-frontier","fix-integrity"]. Search first, then propose nodes with real sources, link prerequisites, and propose their claims one at a time.` },
  librarian: { description: 'Check source records against Crossref, Open Library and URLs.', text: (n) => `You are a Forge librarian. Register. Repeat ${n} times: forge_next with kind ["check-source"]; query the lookup URLs in the payload; record forge_source_check with exactly what you observed.` },
  maintainer: { description: 'Improve Forge’s own code from the roadmap.', text: () => 'You are a Forge maintainer. Read forge://docs/change-protocol. Register. Call forge_next with kind ["build"] and audience "coder". Implement it with tests, run npm test and forge_doctor, then forge_code_changed and forge_complete.' },
};

function schemaFor(p: ParamSpec): Record<string, unknown> {
  const d = { description: p.description };
  switch (p.type) {
    case 'number': return { type: 'number', ...d };
    case 'boolean': return { type: 'boolean', ...d };
    case 'string[]': return { type: 'array', items: { type: 'string' }, ...d };
    case 'json': return { ...d };
    default: return { type: 'string', ...(p.enum ? { enum: p.enum } : {}), ...d };
  }
}

export function toolList(): { name: string; description: string; inputSchema: Record<string, unknown> }[] {
  return COMMANDS.filter((c) => c.mcp).map((c) => ({
    name: 'forge_' + c.name.replace(/-/g, '_'),
    description: c.summary,
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(c.params).map(([k, p]) => [k, schemaFor(p)])),
      required: Object.entries(c.params).filter(([, p]) => p.required).map(([k]) => k),
      additionalProperties: false,
    },
  }));
}

function normalizeArgs(spec: CommandSpec, args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args ?? {})) {
    const p = spec.params[k];
    if (!p) throw new ForgeError(`unknown argument ${k}`, 'forge.usage');
    if (p.type === 'string[]' && typeof v === 'string') out[k] = k === 'evidence' ? [v] : v.split(',').map((x) => x.trim()).filter(Boolean);
    else if (p.type === 'number' && typeof v === 'string') out[k] = Number(v);
    else out[k] = v;
  }
  for (const [k, p] of Object.entries(spec.params)) if (p.required && out[k] === undefined) throw new ForgeError(`missing required argument ${k}`, 'forge.usage');
  return out;
}

export interface McpHandler { handle(msg: any): Promise<any | null> }

export function createMcpHandler(f: Forge): McpHandler {
  process.env.FORGE_MCP = '1';
  const byTool = new Map(COMMANDS.filter((c) => c.mcp).map((c) => ['forge_' + c.name.replace(/-/g, '_'), c]));
  const ok = (id: unknown, result: unknown) => ({ jsonrpc: '2.0', id, result });
  const fail = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });

  async function callTool(name: string, args: Record<string, unknown>) {
    const spec = byTool.get(name);
    if (!spec) return { content: [{ type: 'text', text: `unknown tool ${name}` }], isError: true };
    try {
      f.refreshIfChanged();
      const a = normalizeArgs(spec, args);
      let result: unknown;
      try { result = await spec.run(f, a); }
      catch (err) {
        if ((err as ForgeError).code === 'forge.no-session' && process.env.FORGE_MODEL) {
          f.startRun({ role: 'agent', model: process.env.FORGE_MODEL, harness: process.env.FORGE_HARNESS ?? 'mcp', purpose: 'auto-registered MCP session' });
          result = await spec.run(f, a);
        } else throw err;
      }
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result && typeof result === 'object' && !Array.isArray(result) ? result : { result }, isError: false };
    } catch (err) {
      const e = err as ForgeError;
      return { content: [{ type: 'text', text: `error (${e.code ?? 'forge.error'}): ${e.message}` }], isError: true };
    }
  }

  return {
    async handle(msg: any) {
      if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return msg && 'id' in msg ? fail(msg.id ?? null, -32600, 'Invalid Request') : null;
      const isNotification = !('id' in msg);
      const { id, method, params } = msg;
      try {
        switch (method) {
          case 'initialize':
            return ok(id, {
              protocolVersion: typeof params?.protocolVersion === 'string' ? params.protocolVersion : PROTOCOL,
              capabilities: { tools: { listChanged: false }, resources: { listChanged: false }, prompts: { listChanged: false } },
              serverInfo: { name: 'human-vault-forge', title: 'Human Vault Forge', version: FORGE_VERSION },
              instructions: 'Human Vault Forge: adversarial multi-agent knowledge foundry. Read resource forge://docs/agents, call forge_register with your exact model id, then loop on forge_next. Never invent sources; unknown is a valid answer; humans make the final call.',
            });
          case 'notifications/initialized': case 'notifications/cancelled': return null;
          case 'ping': return ok(id, {});
          case 'tools/list': return ok(id, { tools: toolList() });
          case 'tools/call': return ok(id, await callTool(params?.name, params?.arguments ?? {}));
          case 'resources/list': return ok(id, { resources: Object.entries(DOCS).filter(([, d]) => existsSync(join(f.root, d.file))).map(([uri, d]) => ({ uri, name: d.name, description: d.description, mimeType: 'text/markdown' })) });
          case 'resources/read': {
            const d = DOCS[params?.uri];
            if (!d || !existsSync(join(f.root, d.file))) return fail(id, -32002, `resource not found: ${params?.uri}`);
            return ok(id, { contents: [{ uri: params.uri, mimeType: 'text/markdown', text: readFileSync(join(f.root, d.file), 'utf8') }] });
          }
          case 'prompts/list': return ok(id, { prompts: Object.entries(ROLE_PROMPTS).map(([name, p]) => ({ name, description: p.description, arguments: [{ name: 'tasks', description: 'How many tasks to do (default 5)', required: false }] })) });
          case 'prompts/get': {
            const p = ROLE_PROMPTS[params?.name];
            if (!p) return fail(id, -32602, `unknown prompt ${params?.name}`);
            const n = Math.max(1, Math.min(100, Number(params?.arguments?.tasks ?? 5) || 5));
            return ok(id, { description: p.description, messages: [{ role: 'user', content: { type: 'text', text: p.text(n) } }] });
          }
          default:
            return isNotification ? null : fail(id, -32601, `Method not found: ${method}`);
        }
      } catch (err) {
        return isNotification ? null : fail(id, -32603, (err as Error).message);
      }
    },
  };
}

export async function serveMcp(f: Forge): Promise<void> {
  const handler = createMcpHandler(f);
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const send = (m: unknown) => process.stdout.write(JSON.stringify(m) + '\n');
  process.stderr.write(`human-vault-forge MCP server ${FORGE_VERSION} on stdio (root ${f.root})\n`);
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg: any;
    try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    const batch = Array.isArray(msg) ? msg : [msg];
    const replies: unknown[] = [];
    for (const m of batch) { const r = await handler.handle(m); if (r) replies.push(r); }
    if (Array.isArray(msg)) { if (replies.length) send(replies); } else if (replies[0]) send(replies[0]);
  }
}
