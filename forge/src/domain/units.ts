/**
 * Units and dimensional analysis, with no dependencies.
 * A dimension is an exponent vector over [length, mass, time, current, temperature, amount, luminosity].
 * Values convert to SI: si = value × factor + offset (offset only for °C/°F used on their own).
 */

export type Dim = [number, number, number, number, number, number, number];
const D = (L = 0, M = 0, T = 0, I = 0, Th = 0, N = 0, J = 0): Dim => [L, M, T, I, Th, N, J];

interface UnitDef { dim: Dim; factor: number; offset?: number; prefixable?: boolean; kind?: string; extractable?: boolean }

const UNITS: Record<string, UnitDef> = {
  m: { dim: D(1), factor: 1, prefixable: true },
  g: { dim: D(0, 1), factor: 1e-3, prefixable: true },
  s: { dim: D(0, 0, 1), factor: 1, prefixable: true },
  A: { dim: D(0, 0, 0, 1), factor: 1, prefixable: true },
  K: { dim: D(0, 0, 0, 0, 1), factor: 1 },
  mol: { dim: D(0, 0, 0, 0, 0, 1), factor: 1, prefixable: true },
  Osm: { dim: D(0, 0, 0, 0, 0, 1), factor: 1, prefixable: true },
  cd: { dim: D(0, 0, 0, 0, 0, 0, 1), factor: 1 },
  N: { dim: D(1, 1, -2), factor: 1, prefixable: true },
  Pa: { dim: D(-1, 1, -2), factor: 1, prefixable: true },
  J: { dim: D(2, 1, -2), factor: 1, prefixable: true },
  W: { dim: D(2, 1, -3), factor: 1, prefixable: true },
  VA: { dim: D(2, 1, -3), factor: 1, prefixable: true },
  V: { dim: D(2, 1, -3, -1), factor: 1, prefixable: true },
  Ω: { dim: D(2, 1, -3, -2), factor: 1, prefixable: true },
  Hz: { dim: D(0, 0, -1), factor: 1, prefixable: true },
  Farad: { dim: D(-2, -1, 4, 2), factor: 1, prefixable: true },
  Coulomb: { dim: D(0, 0, 1, 1), factor: 1, prefixable: true },
  Wh: { dim: D(2, 1, -2), factor: 3600, prefixable: true },
  Ah: { dim: D(0, 0, 1, 1), factor: 3600, prefixable: true },
  L: { dim: D(3), factor: 1e-3, prefixable: true },
  min: { dim: D(0, 0, 1), factor: 60 },
  h: { dim: D(0, 0, 1), factor: 3600 },
  d: { dim: D(0, 0, 1), factor: 86400, extractable: false },
  wk: { dim: D(0, 0, 1), factor: 604800 },
  yr: { dim: D(0, 0, 1), factor: 31557600 },
  bar: { dim: D(-1, 1, -2), factor: 1e5, prefixable: true },
  atm: { dim: D(-1, 1, -2), factor: 101325 },
  psi: { dim: D(-1, 1, -2), factor: 6894.757293 },
  mmHg: { dim: D(-1, 1, -2), factor: 133.322387 },
  cal: { dim: D(2, 1, -2), factor: 4.184, prefixable: true },
  BTU: { dim: D(2, 1, -2), factor: 1055.05585 },
  eV: { dim: D(2, 1, -2), factor: 1.602176634e-19, prefixable: true },
  lb: { dim: D(0, 1), factor: 0.45359237 },
  oz: { dim: D(0, 1), factor: 0.028349523125 },
  t: { dim: D(0, 1), factor: 1000, extractable: false },
  in: { dim: D(1), factor: 0.0254, extractable: false },
  ft: { dim: D(1), factor: 0.3048 },
  yd: { dim: D(1), factor: 0.9144 },
  mi: { dim: D(1), factor: 1609.344 },
  gal: { dim: D(3), factor: 3.785411784e-3 },
  ha: { dim: D(2), factor: 1e4 },
  acre: { dim: D(2), factor: 4046.8564224 },
  degC: { dim: D(0, 0, 0, 0, 1), factor: 1, offset: 273.15 },
  degF: { dim: D(0, 0, 0, 0, 1), factor: 5 / 9, offset: 459.67 * 5 / 9 },
  '%': { dim: D(), factor: 0.01, kind: 'ratio' },
  ppm: { dim: D(), factor: 1e-6, kind: 'ratio' },
  ppb: { dim: D(), factor: 1e-9, kind: 'ratio' },
  deg: { dim: D(), factor: Math.PI / 180, kind: 'angle' },
  rad: { dim: D(), factor: 1, kind: 'angle' },
  rpm: { dim: D(0, 0, -1), factor: 1 / 60 },
  mph: { dim: D(1, 0, -1), factor: 0.44704 },
  kph: { dim: D(1, 0, -1), factor: 1 / 3.6 },
  pH: { dim: D(), factor: 1, kind: 'pH' },
  NTU: { dim: D(), factor: 1, kind: 'turbidity' },
  dB: { dim: D(), factor: 1, kind: 'decibel' },
  AWG: { dim: D(), factor: 1, kind: 'wire-gauge' },
  '1': { dim: D(), factor: 1 },
};

const ALIASES: Record<string, string> = {
  meter: 'm', meters: 'm', metre: 'm', metres: 'm', millimeter: 'mm', millimeters: 'mm', millimetre: 'mm', millimetres: 'mm',
  centimeter: 'cm', centimeters: 'cm', centimetre: 'cm', centimetres: 'cm', kilometer: 'km', kilometers: 'km', kilometre: 'km', kilometres: 'km',
  micron: 'µm', microns: 'µm', gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg', milligram: 'mg', milligrams: 'mg',
  liter: 'L', liters: 'L', litre: 'L', litres: 'L', l: 'L', ml: 'mL', milliliter: 'mL', milliliters: 'mL', millilitre: 'mL', millilitres: 'mL',
  second: 's', seconds: 's', sec: 's', secs: 's', minute: 'min', minutes: 'min', mins: 'min', hour: 'h', hours: 'h', hr: 'h', hrs: 'h',
  day: 'd', days: 'd', week: 'wk', weeks: 'wk', year: 'yr', years: 'yr', yrs: 'yr',
  volt: 'V', volts: 'V', amp: 'A', amps: 'A', ampere: 'A', amperes: 'A', watt: 'W', watts: 'W', kilowatt: 'kW', kilowatts: 'kW',
  ohm: 'Ω', ohms: 'Ω', 'Ω': 'Ω', joule: 'J', joules: 'J', newton: 'N', newtons: 'N', pascal: 'Pa', pascals: 'Pa', hertz: 'Hz',
  kelvin: 'K', celsius: 'degC', fahrenheit: 'degF', inch: 'in', inches: 'in', foot: 'ft', feet: 'ft', pound: 'lb', pounds: 'lb', lbs: 'lb',
  gallon: 'gal', gallons: 'gal', percent: '%', degree: 'deg', degrees: 'deg', tonne: 't', tonnes: 't', hectare: 'ha', hectares: 'ha',
  acres: 'acre', mAh: 'mAh', kWh: 'kWh', 'km/h': 'km/h', C: 'degC', F: 'degF', farad: 'Farad', farads: 'Farad', coulomb: 'Coulomb', coulombs: 'Coulomb',
};

const PREFIXES: [string, number][] = [['G', 1e9], ['M', 1e6], ['k', 1e3], ['h', 1e2], ['c', 1e-2], ['m', 1e-3], ['µ', 1e-6], ['μ', 1e-6], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12]];
/** Prefixed electrical units whose bare letter means something else here (C = °C, F = °F). */
const PREFIXED_ONLY: Record<string, string> = { F: 'Farad', C: 'Coulomb' };

export interface ParsedUnit { dim: Dim; factor: number; offset: number; kind: string; extractable: boolean }

function lookup(token: string): UnitDef | null {
  const direct = UNITS[token] ?? (ALIASES[token] && UNITS[ALIASES[token]]);
  if (direct) return direct;
  const aliased = ALIASES[token] ?? ALIASES[token.toLowerCase()];
  if (aliased && aliased !== token) return lookup(aliased);
  for (const [p, f] of PREFIXES) {
    if (token.length > p.length && token.startsWith(p)) {
      const rest = token.slice(p.length);
      const base = UNITS[rest] ?? (PREFIXED_ONLY[rest] ? UNITS[PREFIXED_ONLY[rest]] : undefined);
      if (base?.prefixable) return { ...base, factor: base.factor * f };
    }
  }
  return null;
}

export function parseUnit(raw: string): ParsedUnit | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim()
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/°\s*C\b/g, 'degC').replace(/°\s*F\b/g, 'degF').replace(/°/g, 'deg')
    .replace(/\bdeg(?:rees?)?\s+(?:celsius|C)\b/gi, 'degC').replace(/\bdeg(?:rees?)?\s+(?:fahrenheit|F)\b/gi, 'degF')
    .replace(/\bper\b/gi, '/').replace(/[·⋅*×]/g, ' ');
  if (!s) return null;
  if (UNITS[s] || ALIASES[s]) s = ALIASES[s] && !UNITS[s] ? ALIASES[s] : s;
  if (s === 'km/h') s = 'km / h';
  const parts = s.split('/');
  let dim: Dim = D();
  let factor = 1;
  let offset = 0;
  let kind = '';
  let tokens = 0;
  let extractable = true;
  for (let i = 0; i < parts.length; i++) {
    const sign = i === 0 ? 1 : -1;
    const words = parts[i].trim().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    for (const w of words) {
      const m = w.match(/^([^\d^-]+|1)\^?(-?\d+)?$/);
      if (!m) return null;
      const def = lookup(m[1]);
      if (!def) return null;
      const exp = (m[2] ? parseInt(m[2], 10) : 1) * sign;
      dim = dim.map((v, k) => v + def.dim[k] * exp) as Dim;
      factor *= Math.pow(def.factor, exp);
      if (def.offset) offset = def.offset;
      if (def.kind) kind = def.kind;
      if (def.extractable === false) extractable = false;
      tokens++;
    }
  }
  if (tokens > 1 || parts.length > 1) offset = 0;
  return { dim, factor, offset, kind, extractable };
}

/** Accepts unit phrases such as "grams bast fiber" by trying ever shorter word prefixes. */
export function parseUnitLoose(raw: string): ParsedUnit | null {
  const words = String(raw ?? '').trim().split(/\s+/);
  for (let n = words.length; n > 0; n--) {
    const u = parseUnit(words.slice(0, n).join(' '));
    if (u) return u;
  }
  return null;
}

const DIM_NAMES: [string, Dim][] = [
  ['dimensionless', D()], ['length', D(1)], ['area', D(2)], ['volume', D(3)], ['mass', D(0, 1)], ['time', D(0, 0, 1)],
  ['current', D(0, 0, 0, 1)], ['temperature', D(0, 0, 0, 0, 1)], ['amount', D(0, 0, 0, 0, 0, 1)], ['frequency', D(0, 0, -1)],
  ['velocity', D(1, 0, -1)], ['acceleration', D(1, 0, -2)], ['force', D(1, 1, -2)], ['pressure', D(-1, 1, -2)], ['energy', D(2, 1, -2)],
  ['power', D(2, 1, -3)], ['voltage', D(2, 1, -3, -1)], ['resistance', D(2, 1, -3, -2)], ['charge', D(0, 0, 1, 1)],
  ['capacitance', D(-2, -1, 4, 2)], ['density', D(-3, 1)], ['flow', D(3, 0, -1)], ['mass-flow', D(0, 1, -1)],
  ['torque', D(2, 1, -2)], ['irradiance', D(0, 1, -3)], ['linear-density', D(-1, 1)], ['areal-density', D(-2, 1)],
  ['molar-concentration', D(-3, 0, 0, 0, 0, 1)],
];

export function dimensionName(u: ParsedUnit): string {
  if (u.kind && u.kind !== 'ratio') return u.kind;
  const found = DIM_NAMES.find(([, d]) => d.every((v, i) => v === u.dim[i]));
  if (found) return found[1].every((v) => v === 0) && u.kind === 'ratio' ? 'dimensionless' : found[0];
  return 'dim[' + u.dim.join(',') + ']';
}

/** Dimensions that share an exponent vector but are compared as the same physical quantity. */
export function sameDimension(a: string, b: string): boolean {
  if (a === b) return true;
  const energyLike = new Set(['energy', 'torque']);
  if (energyLike.has(a) && energyLike.has(b)) return true;
  const unitless = new Set(['dimensionless', 'ratio']);
  return unitless.has(a) && unitless.has(b);
}

export function toSI(value: number, u: ParsedUnit): number {
  return value * u.factor + u.offset;
}

export interface ExtractedQuantity { text: string; min: number; max: number; unit: string; dimension: string; siMin: number; siMax: number }

const NUM = String.raw`[-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const UNIT_TOKEN = String.raw`°\s?[CF]\b|°|%|[A-Za-zµμΩ][A-Za-zµμΩ²³0-9]*(?:\/[A-Za-zµμΩ][A-Za-zµμΩ²³0-9]*)*(?:\^-?\d)?`;
const QUANTITY_RE = new RegExp(String.raw`(?<![\w.])(${NUM})(?:\s*(?:–|—|-|to)\s*(${NUM}))?\s?(${UNIT_TOKEN})`, 'g');
const PH_RE = new RegExp(String.raw`\bpH\s*(?:of\s*|<\s*|>\s*|≤\s*|≥\s*|below\s*|above\s*)?(${NUM})(?:\s*(?:–|—|-|to)\s*(${NUM}))?`, 'g');

/** Bare symbols that are also common English words or letters in prose. */
const AMBIGUOUS = new Set(['in', 't', 'd', 'a', 'cd', 'l']);

const num = (s: string) => parseFloat(s.replace(/,/g, '').replace('−', '-'));

/** Pulls numeric quantities with recognised units out of prose. Ambiguous units (in, t, d) are skipped. */
export function extractQuantities(text: string | null): ExtractedQuantity[] {
  if (!text) return [];
  const prepared = text.replace(/\bdegrees?\s+(Celsius|C)\b/gi, '°C').replace(/\bdegrees?\s+(Fahrenheit|F)\b/gi, '°F');
  const out: ExtractedQuantity[] = [];
  for (const m of prepared.matchAll(QUANTITY_RE)) {
    const unitText = m[3].replace(/[.,;:]+$/, '');
    const u = parseUnit(unitText);
    if (!u || AMBIGUOUS.has(unitText)) continue;
    if (/^[A-Z]$/.test(unitText) && !/^[ACFKVWJN]$/.test(unitText)) continue;
    let a = num(m[1]);
    let b = m[2] !== undefined ? num(m[2]) : a;
    if (m[2] !== undefined && m[0].includes('-') && !m[0].includes('–') && b < 0) b = -b;
    if (a > b) [a, b] = [b, a];
    out.push({ text: m[0], min: a, max: b, unit: unitText, dimension: dimensionName(u), siMin: toSI(a, u), siMax: toSI(b, u) });
  }
  for (const m of prepared.matchAll(PH_RE)) {
    const a = num(m[1]); const b = m[2] !== undefined ? num(m[2]) : a;
    out.push({ text: m[0], min: Math.min(a, b), max: Math.max(a, b), unit: 'pH', dimension: 'pH', siMin: Math.min(a, b), siMax: Math.max(a, b) });
  }
  return out;
}
