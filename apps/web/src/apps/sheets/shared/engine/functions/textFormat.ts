import { isValidFormat } from '../../format/formatCode';
import { formatValue } from '../../format/numberFormat';
import { cellError, isCellError, type CellError } from '../../model/values';
import type { Matrix, Scalar, Value } from '../calcValues';
import { checkText, textToNumber, toBool, toText } from '../coerce';

import { integerArg, numberArg, scalarArg } from './args';
import { roundHalfAway } from './math';
import { registerFunctions, type Arg, type CallContext } from './registry';
import { textArg } from './text';

/** Text functions that turn numbers into text and back. */

const VALUE = cellError('#VALUE!');

/** The most decimals FIXED and DOLLAR take. */
const MAX_DECIMALS = 127;

function dateSystem(ctx: CallContext) {
  return ctx.date1904 ? 1904 : 1900;
}

/** A value as a number format shows it, as TEXT does; #VALUE! for a code Excel refuses. */
function text(value: Scalar, code: string, ctx: CallContext): string | CellError {
  if (code === '') return '';
  if (!isValidFormat(code)) return VALUE;
  let shown: Scalar = value ?? 0;
  if (typeof shown === 'string') shown = textToNumber(shown, dateSystem(ctx)) ?? shown;
  const formatted = formatValue(shown, code, { dateSystem: dateSystem(ctx) });
  return formatted.overflow ? VALUE : checkText(formatted.text);
}

function value(arg: Arg | undefined, ctx: CallContext): number | CellError {
  const v = scalarArg(arg);
  if (typeof v === 'number') return v;
  if (v === null) return 0;
  if (typeof v === 'string') return textToNumber(v, dateSystem(ctx)) ?? VALUE;
  return isCellError(v) ? v : VALUE;
}

/** The first character of an optional separator argument, or `fallback`. */
function separator(arg: Arg | undefined, fallback: string): string | CellError {
  if (arg === undefined) return fallback;
  const sep = textArg(arg);
  if (isCellError(sep)) return sep;
  return sep === '' ? VALUE : sep.charAt(0);
}

const PLAIN_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/**
 * NUMBERVALUE: text with the given separators as a number. Spaces are
 * ignored anywhere, group separators anywhere before the decimal one,
 * and each trailing % divides by 100; empty text is 0.
 */
function numberValue(args: readonly Arg[], ctx: CallContext): number | CellError {
  const source = textArg(args[0]);
  if (isCellError(source)) return source;
  const decimal = separator(args[1], '.');
  if (isCellError(decimal)) return decimal;
  const group = separator(args[2], ',');
  if (isCellError(group)) return group;
  if (decimal === group) return VALUE;
  let body = source.replace(/\s+/g, '');
  if (body === '') return 0;
  let scale = 1;
  while (body.endsWith('%')) {
    body = body.slice(0, -1);
    scale /= 100;
  }
  const point = body.indexOf(decimal);
  const after = point < 0 ? '' : body.slice(point + 1);
  if (after.includes(decimal) || after.includes(group)) return VALUE;
  const whole = (point < 0 ? body : body.slice(0, point)).split(group).join('');
  const normal = point < 0 ? whole : `${whole}.${after}`;
  const n = PLAIN_NUMBER.test(normal) ? Number(normal) : textToNumber(normal, dateSystem(ctx));
  return n === undefined || !Number.isFinite(n) ? VALUE : n * scale;
}

/**
 * FIXED and DOLLAR: a number rounded to `decimals` places (2 when left
 * out; negative rounds left of the point) and shown with `code`, which is
 * given the decimal places as `.00`.
 */
function fixed(args: readonly Arg[], code: (places: string) => string): string | CellError {
  const n = numberArg(args[0]);
  if (isCellError(n)) return n;
  const decimals = args[1] === undefined ? 2 : integerArg(args[1]);
  if (isCellError(decimals)) return decimals;
  if (decimals > MAX_DECIMALS) return VALUE;
  const places = decimals > 0 ? `.${'0'.repeat(decimals)}` : '';
  return formatValue(roundHalfAway(n, decimals), code(places)).text;
}

/** The format argument of VALUETOTEXT and ARRAYTOTEXT: 0 concise, 1 strict. */
function strictArg(arg: Arg | undefined): boolean | CellError {
  const n = arg === undefined ? 0 : integerArg(arg);
  if (isCellError(n)) return n;
  return n === 0 ? false : n === 1 ? true : VALUE;
}

/** A value as VALUETOTEXT spells it: text quoted in strict form, errors as their code. */
function valueText(value: Scalar, strict: boolean): string {
  if (typeof value === 'string') return strict ? `"${value.replace(/"/g, '""')}"` : value;
  if (isCellError(value)) return value.error;
  const shown = toText(value);
  return isCellError(shown) ? shown.error : shown;
}

/** ARRAYTOTEXT: concise joins every value with ", "; strict writes an array constant. */
function arrayText(matrix: Matrix, strict: boolean): string | CellError {
  const rows: string[] = [];
  for (let r = 0; r < matrix.rows; r++) {
    const cells: string[] = [];
    for (let c = 0; c < matrix.cols; c++) cells.push(valueText(matrix.get(r, c), strict));
    rows.push(cells.join(strict ? ',' : ', '));
  }
  return checkText(strict ? `{${rows.join(';')}}` : rows.join(', '));
}

const THAI_DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const THAI_PLACES = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

/** A whole number below a million in Thai words, empty for 0. */
function thaiBelowMillion(n: number): string {
  const digits = String(n).split('').reverse().map(Number);
  let out = '';
  for (let place = digits.length - 1; place >= 0; place--) {
    const d = digits[place] ?? 0;
    if (d === 0) continue;
    if (place === 1 && d === 1) out += 'สิบ';
    else if (place === 1 && d === 2) out += 'ยี่สิบ';
    else if (place === 0 && d === 1 && n > 9) out += 'เอ็ด';
    else out += (THAI_DIGITS[d] ?? '') + (THAI_PLACES[place] ?? '');
  }
  return out;
}

function thaiNumber(n: number): string {
  if (n < 1_000_000) return thaiBelowMillion(n);
  return thaiNumber(Math.floor(n / 1_000_000)) + 'ล้าน' + thaiBelowMillion(n % 1_000_000);
}

/** BAHTTEXT: an amount in Thai words, as baht and satang. */
function bahtText(n: number): string {
  const satangs = Math.round(roundHalfAway(Math.abs(n), 2) * 100);
  const baht = Math.floor(satangs / 100);
  const satang = satangs % 100;
  let out = n < 0 && satangs > 0 ? 'ลบ' : '';
  if (baht > 0) out += `${thaiNumber(baht)}บาท`;
  if (satang > 0) out += `${thaiNumber(satang)}สตางค์`;
  else out += baht > 0 ? 'ถ้วน' : 'ศูนย์บาทถ้วน';
  return out;
}

registerFunctions([
  {
    name: 'TEXT',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([v, codeArg], ctx) => {
      const code = textArg(codeArg);
      return isCellError(code) ? code : text(scalarArg(v), code, ctx);
    },
  },
  {
    name: 'VALUE',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg], ctx) => value(arg, ctx),
  },
  {
    name: 'NUMBERVALUE',
    minArgs: 1,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: numberValue,
  },
  {
    name: 'FIXED',
    minArgs: 1,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: (args) => {
      const noCommas = toBool(scalarArg(args[2]));
      if (isCellError(noCommas)) return noCommas;
      return fixed(args, (places) => (noCommas ? '0' : '#,##0') + places);
    },
  },
  {
    name: 'DOLLAR',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => fixed(args, (places) => `$#,##0${places};($#,##0${places})`),
  },
  {
    name: 'VALUETOTEXT',
    minArgs: 1,
    maxArgs: 2,
    args: ['valueOrError', 'value'],
    call: ([v, format]) => {
      const strict = strictArg(format);
      return isCellError(strict) ? strict : valueText(scalarArg(v), strict);
    },
  },
  {
    name: 'ARRAYTOTEXT',
    minArgs: 1,
    maxArgs: 2,
    args: ['any', 'value'],
    call: ([v, format], ctx) => {
      const strict = strictArg(format);
      if (isCellError(strict)) return strict;
      const matrix = ctx.matrix(v as Value);
      return isCellError(matrix) ? matrix : arrayText(matrix, strict);
    },
  },
  {
    name: 'BAHTTEXT',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const n = numberArg(arg);
      return isCellError(n) ? n : bahtText(n);
    },
  },
]);
