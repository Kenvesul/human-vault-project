import type { HazardLevel } from '../core/types.ts';

export interface HazardPolicy {
  prohibited: { patterns: { id: string; regex: string }[] };
  elevated: { terms: string[] };
}

export interface CompiledHazardPolicy {
  prohibited: { id: string; re: RegExp }[];
  elevated: RegExp | null;
}

export function compileHazardPolicy(policy: HazardPolicy): CompiledHazardPolicy {
  const terms = policy.elevated?.terms ?? [];
  const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    prohibited: (policy.prohibited?.patterns ?? []).map((p) => ({ id: p.id, re: new RegExp(p.regex, 'i') })),
    elevated: terms.length ? new RegExp('\\b(' + terms.map(escape).join('|') + ')', 'i') : null,
  };
}

/** Returns the id of the first prohibited pattern the text matches, or null. */
export function prohibitedMatch(policy: CompiledHazardPolicy, text: string | null | undefined): string | null {
  if (!text) return null;
  for (const p of policy.prohibited) if (p.re.test(text)) return p.id;
  return null;
}

export function textHazard(policy: CompiledHazardPolicy, text: string | null | undefined): HazardLevel {
  if (!text || !policy.elevated) return 'none';
  return policy.elevated.test(text) ? 'elevated' : 'none';
}

const ORDER: HazardLevel[] = ['none', 'elevated', 'critical'];
export function maxHazard(...levels: HazardLevel[]): HazardLevel {
  return levels.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), 'none' as HazardLevel);
}
export function hazardRank(level: HazardLevel): number {
  return ORDER.indexOf(level);
}
