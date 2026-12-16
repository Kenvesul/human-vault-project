import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionName, extractQuantities, parseUnit, parseUnitLoose, toSI } from '../src/domain/units.ts';
import { normalizeFact } from '../src/domain/facts.ts';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

test('units parse to dimensions and SI factors', () => {
  const cases: [string, string, number][] = [
    ['mm', 'length', 1e-3], ['kg', 'mass', 1], ['km/h', 'velocity', 1 / 3.6], ['kPa', 'pressure', 1e3], ['psi', 'pressure', 6894.757293],
    ['mA', 'current', 1e-3], ['kWh', 'energy', 3.6e6], ['W/m²', 'irradiance', 1], ['mg/L', 'density', 1e-3], ['µF', 'capacitance', 1e-6],
    ['rpm', 'frequency', 1 / 60], ['L/min', 'flow', 1e-3 / 60], ['mAh', 'charge', 3.6], ['mOsm/L', 'molar-concentration', 1], ['N m', 'energy', 1],
  ];
  for (const [u, dim, factor] of cases) {
    const p = parseUnit(u);
    assert.ok(p, `failed to parse ${u}`);
    assert.equal(dimensionName(p!), dim, u);
    close(p!.factor, factor);
  }
  assert.equal(parseUnit('furlongs per fortnight'), null);
});

test('temperatures convert with offsets', () => {
  close(toSI(100, parseUnit('°C')!), 373.15);
  close(toSI(212, parseUnit('°F')!), 373.15);
  close(toSI(32, parseUnit('degF')!), 273.15);
  close(toSI(1000, parseUnit('degrees Celsius')!), 1273.15);
});

test('loose unit phrases from Human Vault resource amounts', () => {
  assert.equal(dimensionName(parseUnitLoose('grams bast fiber')!), 'mass');
  assert.equal(dimensionName(parseUnitLoose('meters 2-ply cordage')!), 'length');
  assert.equal(dimensionName(parseUnitLoose('litres of water')!), 'volume');
});

test('quantity extraction finds ranges and skips ambiguous words', () => {
  const qs = extractQuantities('Fire at 900–1100 °C for 6 to 8 hours. Use 3–5 mm cord, a 30 mA RCD, keep pH < 4.6, dip 5 in water, then 1,200 °F.');
  const by = (t: string) => qs.find((q) => q.text.startsWith(t));
  assert.equal(by('900')!.dimension, 'temperature');
  close(by('900')!.siMax, 1373.15);
  assert.equal(by('6 to 8')!.dimension, 'time');
  assert.equal(by('3–5')!.dimension, 'length');
  assert.equal(by('30 mA')!.dimension, 'current');
  assert.ok(qs.some((q) => q.dimension === 'pH' && q.min === 4.6));
  assert.ok(!qs.some((q) => q.text.startsWith('5 in')), '"5 in water" is not five inches');
  assert.equal(by('1,200')!.min, 1200);
});

test('facts are normalised and checked against the property registry', () => {
  const reg = { 'temperature.firing': { dimension: 'temperature', description: '' }, 'current.trip': { dimension: 'current', description: '' } };
  const ok = normalizeFact({ property: 'temperature.firing', min: 900, max: 1100, unit: '°C' }, reg);
  assert.equal(ok.problem, undefined);
  close(ok.siMin!, 1173.15);
  assert.match(normalizeFact({ property: 'temperature.firing', value: 30, unit: 'mA' }, reg).problem!, /expects temperature/);
  assert.match(normalizeFact({ property: 'nonsense', value: 1, unit: 'm' }, reg).problem!, /not in registry/);
  assert.match(normalizeFact({ property: 'current.trip', value: 1, unit: 'zorks' }, reg).problem!, /unrecognised unit/);
  assert.match(normalizeFact({ property: 'current.trip', min: 5, max: 1, unit: 'mA' }, reg).problem!, /min is greater/);
});
