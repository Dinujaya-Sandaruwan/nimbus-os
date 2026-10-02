import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Scalar } from '../calcValues';
import { checkText, MAX_TEXT_LENGTH, toText } from '../coerce';

import { integerArg, scalarArg, valuesInOrder } from './args';
import { wildcardRegExp } from './criteria';
import { registerFunctions, type Arg, type FunctionDef } from './registry';

/**
 * Text functions that cut, search, change and build text. Positions and
 * lengths count UTF-16 code units, as Excel's do (an emoji is 2). The
 * byte versions (LEFTB, FINDB, ...) count bytes only in double-byte
 * languages; in English Excel, as here, they are the same as the others.
 */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');

/** A 'value' argument as text, as `&` reads it. */
export function textArg(arg: Arg | undefined): string | CellError {
  return toText(scalarArg(arg));
}

/** An optional count or position: `fallback` when left out; an empty argument is 0. */
function countArg(arg: Arg | undefined, fallback: number): number | CellError {
  return arg === undefined ? fallback : integerArg(arg);
}

/** Text arguments then whole-number arguments, read in order; the first error wins. */
function readArgs(
  args: readonly Arg[],
  texts: number,
): { texts: string[]; numbers: (number | undefined)[] } | CellError {
  const strings: string[] = [];
  const numbers: (number | undefined)[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (i < texts) {
      const text = textArg(arg);
      if (isCellError(text)) return text;
      strings.push(text);
    } else {
      const n = arg === undefined ? undefined : integerArg(arg);
      if (isCellError(n)) return n;
      numbers.push(n);
    }
  }
  return { texts: strings, numbers };
}

/** LEFT/RIGHT: the first or last `count` characters. */
function edge(args: readonly Arg[], fromEnd: boolean) {
  const text = textArg(args[0]);
  if (isCellError(text)) return text;
  const count = countArg(args[1], 1);
  if (isCellError(count)) return count;
  if (count < 0) return VALUE;
  return fromEnd ? text.slice(Math.max(text.length - count, 0)) : text.slice(0, count);
}

function mid(args: readonly Arg[]) {
  const read = readArgs(args, 1);
  if (isCellError(read)) return read;
  const [text = ''] = read.texts;
  const [start = 0, count = 0] = read.numbers;
  if (start < 1 || count < 0) return VALUE;
  return text.slice(start - 1, start - 1 + count);
}

/**
 * FIND and SEARCH: where `find` first occurs in `within` at or after
 * `start`, counting from 1. SEARCH ignores case and takes wildcards.
 */
function locate(args: readonly Arg[], search: boolean) {
  const find = textArg(args[0]);
  if (isCellError(find)) return find;
  const within = textArg(args[1]);
  if (isCellError(within)) return within;
  const start = countArg(args[2], 1);
  if (isCellError(start)) return start;
  if (start < 1 || start > within.length + 1) return VALUE;
  if (find === '') return start;
  const rest = within.slice(start - 1);
  let index: number;
  if (search) {
    // The pattern unanchored: wildcardRegExp matches whole text.
    const pattern = new RegExp(wildcardRegExp(find).source.slice(1, -1), 'i');
    index = rest.search(pattern);
  } else index = rest.indexOf(find);
  return index < 0 ? VALUE : index + start;
}

function replace(args: readonly Arg[]) {
  const read = readArgs(args.slice(0, 3), 1);
  if (isCellError(read)) return read;
  const replacement = textArg(args[3]);
  if (isCellError(replacement)) return replacement;
  const [text = ''] = read.texts;
  const [start = 0, count = 0] = read.numbers;
  if (start < 1 || count < 0) return VALUE;
  return checkText(text.slice(0, start - 1) + replacement + text.slice(start - 1 + count));
}

function substitute(args: readonly Arg[]) {
  const read = readArgs(args, 3);
  if (isCellError(read)) return read;
  const [text = '', old = '', replacement = ''] = read.texts;
  const [instance] = read.numbers;
  if (instance !== undefined && instance < 1) return VALUE;
  if (old === '') return text;
  if (instance === undefined) return checkText(text.split(old).join(replacement));
  let at = -1;
  for (let n = 0; n < instance; n++) {
    at = text.indexOf(old, at < 0 ? 0 : at + old.length);
    if (at < 0) return text;
  }
  return checkText(text.slice(0, at) + replacement + text.slice(at + old.length));
}

/** Changes case character by character, leaving any whose other case is longer (ß). */
function recase(text: string, upper: boolean): string {
  const whole = upper ? text.toUpperCase() : text.toLowerCase();
  if (whole.length === text.length) return whole;
  let out = '';
  for (const ch of text) {
    const changed = upper ? ch.toUpperCase() : ch.toLowerCase();
    out += changed.length === ch.length ? changed : ch;
  }
  return out;
}

const LETTER = /\p{L}/u;

/** PROPER: a letter after anything but a letter is capitalised, every other letter lowered. */
function proper(text: string): string {
  let out = '';
  let afterLetter = false;
  for (const ch of text) {
    const letter = LETTER.test(ch);
    out += letter ? recase(ch, !afterLetter) : ch;
    afterLetter = letter;
  }
  return out;
}

/** Windows-1252, the code page CHAR and CODE use, where it differs from Latin-1 (128–159). */
const CP1252 = [
  0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152,
  0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122,
  0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
];

function charOf(code: number): string | CellError {
  if (code < 1 || code > 255) return VALUE;
  return String.fromCharCode(code >= 128 && code < 160 ? (CP1252[code - 128] ?? code) : code);
}

function codeOf(text: string): number | CellError {
  if (text === '') return VALUE;
  const unit = text.charCodeAt(0);
  if (unit < 128 || (unit >= 160 && unit < 256)) return unit;
  const index = CP1252.indexOf(unit);
  return index < 0 ? 63 : index + 128;
}

function unichar(n: number): string | CellError {
  if (n < 1 || n > 0x10ffff) return VALUE;
  if (n >= 0xd800 && n <= 0xdfff) return NA;
  return String.fromCodePoint(n);
}

/** ENCODEURL: everything but letters, digits and `-_.~` as UTF-8 `%XX`. */
function encodeUrl(text: string): string {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/** A function of one text argument giving `fn` of it. */
function oneText(name: string, fn: (text: string) => Scalar): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const text = textArg(arg);
      return isCellError(text) ? text : fn(text);
    },
  };
}

/** A function and its double-byte twin, the same in English Excel. */
function withBytes(def: FunctionDef): FunctionDef[] {
  return [def, { ...def, name: `${def.name}B` }];
}

registerFunctions([
  {
    name: 'CONCAT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let result = '';
      const append = (value: Scalar): CellError | undefined => {
        const text = toText(value);
        if (isCellError(text)) return text;
        result += text;
        return result.length > MAX_TEXT_LENGTH ? VALUE : undefined;
      };
      for (const arg of args) {
        let values: Scalar[];
        if (arg instanceof RefValue) values = valuesInOrder(arg, ctx);
        else if (arg instanceof ArrayValue) values = arg.data;
        else values = [scalarArg(arg)];
        for (const value of values) {
          const error = append(value);
          if (error) return error;
        }
      }
      return result;
    },
  },
  {
    // Unlike CONCAT, each argument is one value: a range spills one result per cell.
    name: 'CONCATENATE',
    minArgs: 1,
    maxArgs: 255,
    args: ['value'],
    call: (args) => {
      let result = '';
      for (const arg of args) {
        const text = textArg(arg);
        if (isCellError(text)) return text;
        result += text;
        if (result.length > MAX_TEXT_LENGTH) return VALUE;
      }
      return result;
    },
  },
  ...withBytes(oneText('LEN', (text) => text.length)),
  ...withBytes({
    name: 'LEFT',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => edge(args, false),
  }),
  ...withBytes({
    name: 'RIGHT',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => edge(args, true),
  }),
  ...withBytes({
    name: 'MID',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: mid,
  }),
  ...withBytes({
    name: 'FIND',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: (args) => locate(args, false),
  }),
  ...withBytes({
    name: 'SEARCH',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: (args) => locate(args, true),
  }),
  ...withBytes({
    name: 'REPLACE',
    minArgs: 4,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'value'],
    call: replace,
  }),
  {
    name: 'SUBSTITUTE',
    minArgs: 3,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'value'],
    call: substitute,
  },
  oneText('UPPER', (text) => recase(text, true)),
  oneText('LOWER', (text) => recase(text, false)),
  oneText('PROPER', proper),
  // Only the space character: non-breaking spaces (CHAR(160)) stay, as in Excel.
  oneText('TRIM', (text) => text.replace(/ {2,}/g, ' ').replace(/^ | $/g, '')),
  // eslint-disable-next-line no-control-regex -- CLEAN removes exactly these.
  oneText('CLEAN', (text) => text.replace(/[\u0000-\u001f]/g, '')),
  oneText('CODE', codeOf),
  oneText('UNICODE', (text) => (text === '' ? VALUE : (text.codePointAt(0) ?? VALUE))),
  oneText('ENCODEURL', encodeUrl),
  // Full- and half-width forms only differ in double-byte languages.
  oneText('ASC', (text) => text),
  oneText('DBCS', (text) => text),
  {
    name: 'CHAR',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const n = integerArg(arg);
      return isCellError(n) ? n : charOf(n);
    },
  },
  {
    name: 'UNICHAR',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const n = integerArg(arg);
      return isCellError(n) ? n : unichar(n);
    },
  },
  {
    name: 'REPT',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => {
      const read = readArgs(args, 1);
      if (isCellError(read)) return read;
      const [text = ''] = read.texts;
      const [times = 0] = read.numbers;
      if (times < 0 || text.length * times > MAX_TEXT_LENGTH) return VALUE;
      return text.repeat(times);
    },
  },
  {
    name: 'EXACT',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => {
      const read = readArgs(args, 2);
      if (isCellError(read)) return read;
      return read.texts[0] === read.texts[1];
    },
  },
  {
    name: 'T',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const value = scalarArg(arg);
      return typeof value === 'string' ? value : '';
    },
  },
]);
