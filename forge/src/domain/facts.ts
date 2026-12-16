import type { Fact, NormalizedFact } from '../core/types.ts';
import { dimensionName, parseUnit, sameDimension, toSI } from './units.ts';

export interface PropertyDef { dimension: string; description: string }
export type PropertyRegistry = Record<string, PropertyDef>;

/**
 * Validates a structured fact and converts its range to SI so facts written in
 * different units (°F vs °C, psi vs kPa) can be compared.
 */
export function normalizeFact(f: Fact, registry: PropertyRegistry): NormalizedFact {
  const out: NormalizedFact = { ...f };
  if (typeof f.property !== 'string' || !f.property) return { ...out, problem: 'missing property' };
  let lo = f.min ?? f.value;
  let hi = f.max ?? f.value;
  if (lo === undefined && hi === undefined) return { ...out, problem: 'no value, min or max' };
  if (lo === undefined) lo = -Infinity;
  if (hi === undefined) hi = Infinity;
  if (typeof lo !== 'number' || typeof hi !== 'number' || Number.isNaN(lo) || Number.isNaN(hi)) return { ...out, problem: 'values must be numbers' };
  if (lo > hi) return { ...out, problem: 'min is greater than max' };
  const u = parseUnit(f.unit);
  if (!u) return { ...out, problem: `unrecognised unit "${f.unit}"` };
  out.dimension = dimensionName(u);
  out.siMin = Number.isFinite(lo) ? toSI(lo, u) : lo;
  out.siMax = Number.isFinite(hi) ? toSI(hi, u) : hi;
  const def = registry[f.property];
  if (!def) out.problem = `property "${f.property}" is not in registry/properties.json`;
  else if (!sameDimension(def.dimension, out.dimension)) out.problem = `property "${f.property}" expects ${def.dimension}, unit "${f.unit}" is ${out.dimension}`;
  return out;
}

/** Strip derived fields before writing facts into an event. */
export function plainFact(f: Fact): Fact {
  const { property, about, min, max, value, unit, conditions } = f;
  return { property, about, min, max, value, unit, conditions };
}
