import { Forge, ForgeError, FORGE_VERSION } from '../forge.ts';
import { COMMANDS, findCommand } from '../commands.ts';
import type { CommandSpec } from '../commands.ts';

const NO_COMMA_SPLIT = new Set(['evidence']);
const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function parseArgs(argv: string[], spec: CommandSpec): Record<string, any> {
  const out: Record<string, any> = {};
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!tok.startsWith('--')) { positional.push(tok); continue; }
    let key = tok.slice(2); let value: string | undefined;
    const eq = key.indexOf('=');
    if (eq >= 0) { value = key.slice(eq + 1); key = key.slice(0, eq); }
    key = camel(key);
    const p = spec.params[key];
    if (!p) throw new ForgeError(`unknown option --${key} for "${spec.name}" (see forge ${spec.name} --help)`, 'forge.usage');
    if (p.type === 'boolean') {
      if (value === undefined && (argv[i + 1] === 'true' || argv[i + 1] === 'false')) value = argv[++i];
      out[key] = value === undefined ? true : value !== 'false';
      continue;
    }
    if (value === undefined) {
      if (i + 1 >= argv.length) throw new ForgeError(`--${key} needs a value`, 'forge.usage');
      value = argv[++i];
    }
    out[key] = coerce(key, p.type, value, out[key]);
  }
  (spec.positional ?? []).forEach((name, idx) => {
    if (positional[idx] !== undefined && out[name] === undefined) out[name] = coerce(name, spec.params[name].type, positional[idx], undefined);
  });
  if (positional.length > (spec.positional?.length ?? 0)) throw new ForgeError(`too many arguments for "${spec.name}"`, 'forge.usage');
  for (const [k, p] of Object.entries(spec.params)) if (p.required && out[k] === undefined) throw new ForgeError(`missing --${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())} (${p.description})`, 'forge.usage');
  for (const [k, p] of Object.entries(spec.params)) if (p.enum && out[k] !== undefined && p.type === 'string' && !p.enum.includes(out[k])) throw new ForgeError(`--${k} must be one of ${p.enum.join(', ')}`, 'forge.usage');
  return out;
}

function coerce(key: string, type: string, value: string, prev: unknown): unknown {
  switch (type) {
    case 'number': { const n = Number(value); if (!Number.isFinite(n)) throw new ForgeError(`--${key} must be a number`, 'forge.usage'); return n; }
    case 'string[]': {
      const items = NO_COMMA_SPLIT.has(key) ? [value] : value.split(',').map((x) => x.trim()).filter(Boolean);
      return [...((prev as string[]) ?? []), ...items];
    }
    case 'json': try { return JSON.parse(value); } catch { throw new ForgeError(`--${key} must be valid JSON`, 'forge.usage'); }
    default: return value;
  }
}

/** Compact YAML-like rendering: readable for people, cheap in tokens for agents. */
export function toText(v: unknown, indent = ''): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v !== 'object') return typeof v === 'string' && v.includes('\n') ? '|\n' + v.split('\n').map((l) => indent + '  ' + l).join('\n') : String(v);
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (v.every((x) => x === null || typeof x !== 'object')) {
      const line = v.map((x) => String(x)).join(', ');
      if (line.length < 100) return `[${line}]`;
    }
    return '\n' + v.map((x) => {
      const body = toText(x, indent + '  ');
      return `${indent}- ${body.startsWith('\n') ? body.trimStart().replace(/^\s+/, '') : body}`;
    }).join('\n');
  }
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  if (!entries.length) return '{}';
  return '\n' + entries.map(([k, x]) => {
    const body = toText(x, indent + '  ');
    return `${indent}${k}: ${body}`;
  }).join('\n');
}

function help(spec?: CommandSpec): string {
  if (spec) {
    const pos = (spec.positional ?? []).map((p) => `<${p}>`).join(' ');
    const lines = Object.entries(spec.params).map(([k, p]) => `  --${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}${p.type === 'boolean' ? '' : ` <${p.type}>`}${p.required ? ' (required)' : ''}  ${p.description}${p.enum ? ` [${p.enum.join('|')}]` : ''}`);
    return `forge ${spec.name} ${pos}\n${spec.summary}\n\n${lines.join('\n') || '  (no options)'}\n\nGlobal: --json (machine output), --session <file>, --root <dir>`;
  }
  const groups = ['session', 'work', 'claims', 'catalog', 'query', 'governance', 'bridge'];
  const body = groups.map((g) => `${g.toUpperCase()}\n` + COMMANDS.filter((c) => c.group === g).map((c) => `  ${c.name.padEnd(15)} ${c.summary}`).join('\n')).join('\n\n');
  return `Human Vault Forge ${FORGE_VERSION} — adversarial multi-agent knowledge foundry\n\nUsage: forge <command> [args] [--json]\n\n${body}\n\nAgents: read AGENTS.md first. Start with: forge register --model <exact-model-id>; forge next`;
}

export async function main(argv: string[]): Promise<number> {
  const args = [...argv];
  let asJson = false; let sessionFile: string | undefined; let root: string | undefined;
  for (let i = args.length - 1; i >= 0; i--) {
    if (args[i] === '--json') { asJson = true; args.splice(i, 1); }
    else if (args[i] === '--session' && args[i + 1]) { sessionFile = args[i + 1]; args.splice(i, 2); }
    else if (args[i] === '--root' && args[i + 1]) { root = args[i + 1]; args.splice(i, 2); }
  }
  const name = args.shift();
  if (!name || name === 'help' || name === '--help' || name === '-h') { process.stdout.write(help(name === 'help' && args[0] ? findCommand(args[0]) : undefined) + '\n'); return 0; }
  if (name === '--version' || name === 'version') { process.stdout.write(FORGE_VERSION + '\n'); return 0; }
  if (name === 'mcp') {
    const { serveMcp } = await import('./mcp.ts');
    await serveMcp(Forge.open({ root, sessionFile: null }));
    return 0;
  }
  const spec = findCommand(name);
  if (!spec) { process.stderr.write(`unknown command "${name}"\n\n${help()}\n`); return 2; }
  if (args.includes('--help') || args.includes('-h')) { process.stdout.write(help(spec) + '\n'); return 0; }
  try {
    const parsed = parseArgs(args, spec);
    const f = Forge.open({ root, sessionFile });
    const result = await spec.run(f, parsed);
    process.stdout.write((asJson ? JSON.stringify(result, null, 2) : toText(result).replace(/^\n/, '')) + '\n');
    if (spec.name === 'doctor' && (result as { ok: boolean }).ok === false) return 1;
    return 0;
  } catch (err) {
    const e = err as ForgeError;
    const code = e.code ?? 'forge.error';
    if (asJson) process.stdout.write(JSON.stringify({ error: e.message, code }, null, 2) + '\n');
    else process.stderr.write(`error (${code}): ${e.message}\n`);
    if (!(err instanceof ForgeError) && process.env.FORGE_DEBUG) process.stderr.write(String(e.stack) + '\n');
    return code === 'forge.usage' ? 2 : 1;
  }
}
