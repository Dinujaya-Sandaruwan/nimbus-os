import { cellError, isCellError, type CellError } from '../../model/values';
import type { Scalar } from '../calcValues';
import { toText } from '../coerce';

import { numberArg, scalarArg } from './args';
import { registerFunctions, type Arg, type FunctionDef } from './registry';

/**
 * Engineering functions that work on whole numbers: the base conversions
 * (DEC2BIN, HEX2OCT, ...), the BIT functions, DELTA and GESTEP.
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');

/** A base Excel converts between, and how many bits its 10 digits hold. */
interface Base {
  radix: number;
  /** Bits in a 10-digit two's-complement number: 10, 30 or 40. */
  bits: number;
  digits: RegExp;
}

const BIN: Base = { radix: 2, bits: 10, digits: /^[01]*$/ };
const OCT: Base = { radix: 8, bits: 30, digits: /^[0-7]*$/ };
const HEX: Base = { radix: 16, bits: 40, digits: /^[0-9a-f]*$/i };
const DEC: Base = { radix: 10, bits: 0, digits: /^$/ };

/**
 * Reads a binary, octal or hexadecimal number as Excel does: up to 10
 * digits, the top bit of a full 10 digits making it negative (two's
 * complement). Numbers are read as their digits; anything else is #NUM!.
 */
function parseBase(value: Scalar, base: Base): number | CellError {
  if (isCellError(value)) return value;
  if (typeof value === 'boolean') return VALUE;
  const text = toText(value);
  if (isCellError(text)) return text;
  if (text.length > 10 || !base.digits.test(text)) return NUM;
  if (text === '') return 0;
  const n = parseInt(text, base.radix);
  const full = 2 ** base.bits;
  return text.length === 10 && n >= full / 2 ? n - full : n;
}

/**
 * Writes a number in `base`, padded to `places` digits. Negatives take 10
 * digits of two's complement and ignore places. #NUM! when the number is
 * out of the base's range or needs more digits than places allows.
 */
function formatBase(n: number, base: Base, places: number | undefined): string | CellError {
  const full = 2 ** base.bits;
  if (n < -full / 2 || n >= full / 2) return NUM;
  if (n < 0) return (full + n).toString(base.radix).toUpperCase();
  const text = n.toString(base.radix).toUpperCase();
  if (places === undefined) return text;
  if (places < 0 || places > 10 || text.length > places) return NUM;
  return text.padStart(places, '0');
}

/** The optional places argument, truncated; undefined when left out. */
function placesArg(arg: Arg | undefined): number | undefined | CellError {
  if (arg === undefined || arg === null) return undefined;
  const value = scalarArg(arg);
  if (typeof value === 'boolean') return VALUE;
  const n = numberArg(value);
  return isCellError(n) ? n : Math.trunc(n);
}

/** A conversion function such as BIN2HEX, from one base to another. */
function conversion(from: Base, to: Base, name: string): FunctionDef {
  const hasPlaces = to !== DEC;
  return {
    name,
    minArgs: 1,
    maxArgs: hasPlaces ? 2 : 1,
    args: ['value', 'value'],
    call: ([numberValue, placesValue]) => {
      let n: number | CellError;
      if (from === DEC) {
        const value = scalarArg(numberValue);
        if (typeof value === 'boolean') return VALUE;
        n = numberArg(value);
        if (isCellError(n)) return n;
        n = Math.trunc(n);
      } else n = parseBase(scalarArg(numberValue), from);
      if (isCellError(n)) return n;
      if (to === DEC) return n;
      const places = placesArg(placesValue);
      if (isCellError(places)) return places;
      return formatBase(n, to, places);
    },
  };
}

const BASES: [string, Base][] = [
  ['BIN', BIN],
  ['OCT', OCT],
  ['DEC', DEC],
  ['HEX', HEX],
];

const conversions: FunctionDef[] = [];
for (const [fromName, from] of BASES)
  for (const [toName, to] of BASES)
    if (from !== to) conversions.push(conversion(from, to, `${fromName}2${toName}`));

/** The largest number the BIT functions take: 2^48 - 1. */
const MAX_BITS = 2 ** 48 - 1;

/** A BIT function's number: a whole number from 0 to 2^48 - 1, or #NUM!. */
function bitArg(arg: Arg | undefined): bigint | CellError {
  const value = scalarArg(arg);
  if (typeof value === 'boolean') return VALUE;
  const n = numberArg(value);
  if (isCellError(n)) return n;
  if (n < 0 || n > MAX_BITS || !Number.isInteger(n)) return NUM;
  return BigInt(n);
}

function bitwise(name: string, op: (a: bigint, b: bigint) => bigint): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([a, b]) => {
      const x = bitArg(a);
      if (isCellError(x)) return x;
      const y = bitArg(b);
      if (isCellError(y)) return y;
      return Number(op(x, y));
    },
  };
}

/** BITLSHIFT, or BITRSHIFT as `direction` -1: shifts left for positive amounts. */
function shift(name: string, direction: 1 | -1): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([numberValue, amountValue]) => {
      const n = bitArg(numberValue);
      if (isCellError(n)) return n;
      const amountRaw = scalarArg(amountValue);
      if (typeof amountRaw === 'boolean') return VALUE;
      const amountNumber = numberArg(amountRaw);
      if (isCellError(amountNumber)) return amountNumber;
      const amount = Math.trunc(amountNumber) * direction;
      if (Math.abs(amount) > 53) return NUM;
      const result = amount >= 0 ? n << BigInt(amount) : n >> BigInt(-amount);
      return result > BigInt(MAX_BITS) ? NUM : Number(result);
    },
  };
}

/** A number argument for DELTA and GESTEP: logicals are #VALUE!, as in Excel. */
function strictNumber(arg: Arg | undefined, fallback: number): number | CellError {
  const value = scalarArg(arg);
  if (arg === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return VALUE;
  return numberArg(value);
}

registerFunctions([
  ...conversions,
  bitwise('BITAND', (a, b) => a & b),
  bitwise('BITOR', (a, b) => a | b),
  bitwise('BITXOR', (a, b) => a ^ b),
  shift('BITLSHIFT', 1),
  shift('BITRSHIFT', -1),
  {
    name: 'DELTA',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([a, b]) => {
      const x = strictNumber(a, 0);
      if (isCellError(x)) return x;
      const y = strictNumber(b, 0);
      if (isCellError(y)) return y;
      return x === y ? 1 : 0;
    },
  },
  {
    name: 'GESTEP',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([a, b]) => {
      const x = strictNumber(a, 0);
      if (isCellError(x)) return x;
      const step = strictNumber(b, 0);
      if (isCellError(step)) return step;
      return x >= step ? 1 : 0;
    },
  },
]);
