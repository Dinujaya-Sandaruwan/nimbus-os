import { cellError, isCellError } from '../../model/values';
import { checkNumber } from '../coerce';

import { numberArg, scalarArg } from './args';
import { registerFunctions } from './registry';

/** CONVERT: Excel's measurement units, with metric and binary prefixes. */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');

type Group =
  | 'mass'
  | 'distance'
  | 'time'
  | 'pressure'
  | 'force'
  | 'energy'
  | 'power'
  | 'magnetism'
  | 'temperature'
  | 'volume'
  | 'area'
  | 'information'
  | 'speed';

interface Unit {
  /** The unit's first spelling, which temperature conversion keys on. */
  name: string;
  group: Group;
  /** The unit in its group's base unit: grams, metres, seconds, pascals, newtons, joules, watts, teslas, m³, m², bits, m/s. */
  factor: number;
  /** Whether metric prefixes (k, m, µ as u, ...) may go in front. */
  prefix: boolean;
  /** Whether binary prefixes (ki, Mi, ...) may go in front: bits and bytes. */
  binary?: boolean;
  /** 2 for areas and 3 for volumes made of a length (m2, ang3): a prefix counts that many times. */
  power?: number;
}

const INCH = 0.0254;
const FOOT = 0.3048;
const YARD = 0.9144;
const MILE = 1609.344;
const NAUTICAL_MILE = 1852;
const LIGHT_YEAR = 9460730472580800;
const PICA_POINT = INCH / 72;
const HORSEPOWER = 745.6998715822702;
const POUND_FORCE = 4.4482216152605;
const MM_HG = 101325 / 760;

/** [spellings, group, factor, prefixable, power]: Excel's unit table. */
const TABLE: [string[], Group, number, boolean, number?][] = [
  // Weight and mass, in grams.
  [['g'], 'mass', 1, true],
  [['sg'], 'mass', 14593.90293720636, false],
  [['lbm'], 'mass', 453.59237, false],
  [['u'], 'mass', 1.660538782e-24, true],
  [['ozm'], 'mass', 28.349523125, false],
  [['grain'], 'mass', 0.06479891, false],
  [['cwt', 'shweight'], 'mass', 45359.237, false],
  [['uk_cwt', 'lcwt', 'hweight'], 'mass', 50802.34544, false],
  [['stone'], 'mass', 6350.29318, false],
  [['ton'], 'mass', 907184.74, false],
  [['uk_ton', 'LTON', 'brton'], 'mass', 1016046.9088, false],
  // Distance, in metres.
  [['m'], 'distance', 1, true],
  [['mi'], 'distance', MILE, false],
  [['Nmi'], 'distance', NAUTICAL_MILE, false],
  [['in'], 'distance', INCH, false],
  [['ft'], 'distance', FOOT, false],
  [['yd'], 'distance', YARD, false],
  [['ang'], 'distance', 1e-10, true],
  [['ell'], 'distance', 1.143, false],
  [['ly'], 'distance', LIGHT_YEAR, true],
  [['parsec', 'pc'], 'distance', 3.08567758128155e16, true],
  [['Picapt', 'Pica'], 'distance', PICA_POINT, false],
  [['pica'], 'distance', INCH / 6, false],
  [['survey_mi'], 'distance', (5280 * 1200) / 3937, false],
  // Time, in seconds.
  [['yr'], 'time', 365.25 * 86400, false],
  [['day', 'd'], 'time', 86400, false],
  [['hr'], 'time', 3600, false],
  [['mn', 'min'], 'time', 60, false],
  [['sec', 's'], 'time', 1, true],
  // Pressure, in pascals.
  [['Pa', 'p'], 'pressure', 1, true],
  [['atm', 'at'], 'pressure', 101325, true],
  [['mmHg'], 'pressure', MM_HG, true],
  [['psi'], 'pressure', 6894.757293168361, false],
  [['Torr'], 'pressure', MM_HG, false],
  // Force, in newtons.
  [['N'], 'force', 1, true],
  [['dyn', 'dy'], 'force', 1e-5, true],
  [['lbf'], 'force', POUND_FORCE, false],
  [['pond'], 'force', 0.00980665, true],
  // Energy, in joules.
  [['J'], 'energy', 1, true],
  [['e'], 'energy', 1e-7, true],
  [['c'], 'energy', 4.184, true],
  [['cal'], 'energy', 4.1868, true],
  [['eV', 'ev'], 'energy', 1.602176487e-19, true],
  [['HPh', 'hh'], 'energy', HORSEPOWER * 3600, false],
  [['Wh', 'wh'], 'energy', 3600, true],
  [['flb'], 'energy', FOOT * POUND_FORCE, false],
  [['BTU', 'btu'], 'energy', 1055.05585262, false],
  // Power, in watts.
  [['HP', 'h'], 'power', HORSEPOWER, false],
  [['PS'], 'power', 735.49875, false],
  [['W', 'w'], 'power', 1, true],
  // Magnetism, in teslas.
  [['T'], 'magnetism', 1, true],
  [['ga'], 'magnetism', 1e-4, true],
  // Temperature: converted by formula (see toCelsius), the factor unused.
  [['C', 'cel'], 'temperature', 1, false],
  [['F', 'fah'], 'temperature', 1, false],
  [['K', 'kel'], 'temperature', 1, true],
  [['Rank'], 'temperature', 1, false],
  [['Reau'], 'temperature', 1, false],
  // Volume, in cubic metres.
  [['tsp'], 'volume', 4.92892159375e-6, false],
  [['tspm'], 'volume', 5e-6, false],
  [['tbs'], 'volume', 1.478676478125e-5, false],
  [['oz'], 'volume', 2.95735295625e-5, false],
  [['cup'], 'volume', 2.365882365e-4, false],
  [['pt', 'us_pt'], 'volume', 4.73176473e-4, false],
  [['uk_pt'], 'volume', 5.6826125e-4, false],
  [['qt'], 'volume', 9.46352946e-4, false],
  [['uk_qt'], 'volume', 1.1365225e-3, false],
  [['gal'], 'volume', 3.785411784e-3, false],
  [['uk_gal'], 'volume', 4.54609e-3, false],
  [['l', 'L', 'lt'], 'volume', 1e-3, true],
  [['ang3', 'ang^3'], 'volume', 1e-30, true, 3],
  [['barrel'], 'volume', 0.158987294928, false],
  [['bushel'], 'volume', 0.03523907016688, false],
  [['ft3', 'ft^3'], 'volume', FOOT ** 3, false],
  [['in3', 'in^3'], 'volume', INCH ** 3, false],
  [['ly3', 'ly^3'], 'volume', LIGHT_YEAR ** 3, true, 3],
  [['m3', 'm^3'], 'volume', 1, true, 3],
  [['mi3', 'mi^3'], 'volume', MILE ** 3, false],
  [['yd3', 'yd^3'], 'volume', YARD ** 3, false],
  [['Nmi3', 'Nmi^3'], 'volume', NAUTICAL_MILE ** 3, false],
  [['Picapt3', 'Picapt^3', 'Pica3', 'Pica^3'], 'volume', PICA_POINT ** 3, false],
  [['GRT', 'regton'], 'volume', 2.8316846592, false],
  [['MTON'], 'volume', 1.13267386368, false],
  // Area, in square metres.
  [['uk_acre'], 'area', 4046.8564224, false],
  [['us_acre'], 'area', 43560 * (1200 / 3937) ** 2, false],
  [['ang2', 'ang^2'], 'area', 1e-20, true, 2],
  [['ar'], 'area', 100, true],
  [['ft2', 'ft^2'], 'area', FOOT ** 2, false],
  [['ha'], 'area', 10000, false],
  [['in2', 'in^2'], 'area', INCH ** 2, false],
  [['ly2', 'ly^2'], 'area', LIGHT_YEAR ** 2, true, 2],
  [['m2', 'm^2'], 'area', 1, true, 2],
  [['Morgen'], 'area', 2500, false],
  [['mi2', 'mi^2'], 'area', MILE ** 2, false],
  [['Nmi2', 'Nmi^2'], 'area', NAUTICAL_MILE ** 2, false],
  [['Picapt2', 'Pica2', 'Pica^2', 'Picapt^2'], 'area', PICA_POINT ** 2, false],
  [['yd2', 'yd^2'], 'area', YARD ** 2, false],
  // Information, in bits.
  [['bit'], 'information', 1, true],
  [['byte'], 'information', 8, true],
  // Speed, in metres per second.
  [['admkn'], 'speed', (6080 * FOOT) / 3600, false],
  [['kn'], 'speed', NAUTICAL_MILE / 3600, false],
  [['m/h', 'm/hr'], 'speed', 1 / 3600, true],
  [['m/s', 'm/sec'], 'speed', 1, true],
  [['mph'], 'speed', MILE / 3600, false],
];

const UNITS = new Map<string, Unit>();
for (const [names, group, factor, prefix, power] of TABLE) {
  const unit: Unit = { name: names[0] ?? '', group, factor, prefix, power };
  if (group === 'information') unit.binary = true;
  for (const name of names) UNITS.set(name, unit);
}

/** The metric prefixes, as Excel spells them (u for micro; da and e for deka). */
const PREFIXES = new Map<string, number>([
  ['Y', 1e24],
  ['Z', 1e21],
  ['E', 1e18],
  ['P', 1e15],
  ['T', 1e12],
  ['G', 1e9],
  ['M', 1e6],
  ['k', 1e3],
  ['h', 1e2],
  ['da', 1e1],
  ['e', 1e1],
  ['d', 1e-1],
  ['c', 1e-2],
  ['m', 1e-3],
  ['u', 1e-6],
  ['n', 1e-9],
  ['p', 1e-12],
  ['f', 1e-15],
  ['a', 1e-18],
  ['z', 1e-21],
  ['y', 1e-24],
]);

/** The binary prefixes, for bits and bytes only. */
const BINARY_PREFIXES = new Map<string, number>([
  ['ki', 2 ** 10],
  ['Mi', 2 ** 20],
  ['Gi', 2 ** 30],
  ['Ti', 2 ** 40],
  ['Pi', 2 ** 50],
  ['Ei', 2 ** 60],
  ['Zi', 2 ** 70],
  ['Yi', 2 ** 80],
]);

/** A unit as written, maybe with a prefix: the unit and what the prefix multiplies by. */
function resolveUnit(text: string): { unit: Unit; scale: number } | undefined {
  const exact = UNITS.get(text);
  if (exact) return { unit: exact, scale: 1 };
  const binary = BINARY_PREFIXES.get(text.slice(0, 2));
  const binaryUnit = UNITS.get(text.slice(2));
  if (binary !== undefined && binaryUnit?.binary) return { unit: binaryUnit, scale: binary };
  for (const length of [2, 1]) {
    const prefix = PREFIXES.get(text.slice(0, length));
    const unit = UNITS.get(text.slice(length));
    if (prefix !== undefined && unit?.prefix) return { unit, scale: prefix ** (unit.power ?? 1) };
  }
  return undefined;
}

/** A temperature in degrees Celsius. */
function toCelsius(name: string, t: number): number {
  switch (name) {
    case 'F':
      return ((t - 32) * 5) / 9;
    case 'K':
      return t - 273.15;
    case 'Rank':
      return ((t - 491.67) * 5) / 9;
    case 'Reau':
      return t * 1.25;
    default:
      return t;
  }
}

/** A temperature in degrees Celsius in another scale. */
function fromCelsius(name: string, c: number): number {
  switch (name) {
    case 'F':
      return (c * 9) / 5 + 32;
    case 'K':
      return c + 273.15;
    case 'Rank':
      return ((c + 273.15) * 9) / 5;
    case 'Reau':
      return c / 1.25;
    default:
      return c;
  }
}

/**
 * CONVERT(number, from, to): a measurement in another unit of the same
 * kind. Unit names are case-sensitive; an unknown unit, a prefix the unit
 * doesn't take, or units of different kinds give #N/A.
 */
export function convert(n: number, fromText: string, toText: string): number | undefined {
  const from = resolveUnit(fromText);
  const to = resolveUnit(toText);
  if (!from || to?.unit.group !== from.unit.group) return undefined;
  if (from.unit.group === 'temperature') {
    if (from.unit.name === to.unit.name && from.scale === to.scale) return n;
    const celsius = toCelsius(from.unit.name, n * from.scale);
    return fromCelsius(to.unit.name, celsius) / to.scale;
  }
  if (fromText === toText) return n;
  return (n * from.unit.factor * from.scale) / (to.unit.factor * to.scale);
}

registerFunctions([
  {
    name: 'CONVERT',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([numberValue, fromValue, toValue]) => {
      const value = scalarArg(numberValue);
      if (typeof value === 'boolean') return VALUE;
      const n = numberArg(value);
      if (isCellError(n)) return n;
      const from = scalarArg(fromValue);
      const to = scalarArg(toValue);
      if (isCellError(from)) return from;
      if (isCellError(to)) return to;
      if (typeof from !== 'string' || typeof to !== 'string') return NA;
      const result = convert(n, from, to);
      return result === undefined ? NA : checkNumber(result);
    },
  },
]);
