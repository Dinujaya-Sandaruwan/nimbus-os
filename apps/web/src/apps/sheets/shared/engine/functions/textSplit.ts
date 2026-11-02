import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Scalar, type Value } from '../calcValues';
import { checkText, MAX_TEXT_LENGTH, toBool, toText } from '../coerce';

import { integerArg, scalarArg, valuesInOrder } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';
import { textArg } from './text';

/** Text functions that join text from many values and split it apart again. */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');
const CALC = cellError('#CALC!');

/** Every value of an argument in reading order: a range's blanks too, as null. */
function allValues(arg: Arg | undefined, ctx: CallContext): Scalar[] | CellError {
  if (arg instanceof RefValue || arg instanceof ArrayValue) {
    const matrix = ctx.matrix(arg);
    if (isCellError(matrix)) return matrix;
    const values: Scalar[] = [];
    for (let r = 0; r < matrix.rows; r++)
      for (let c = 0; c < matrix.cols; c++) values.push(matrix.get(r, c));
    return values;
  }
  return [scalarArg(arg)];
}

/** Every value of an argument as text; the first error wins. */
function textsOf(arg: Arg | undefined, ctx: CallContext): string[] | CellError {
  const values = allValues(arg, ctx);
  if (isCellError(values)) return values;
  const texts: string[] = [];
  for (const value of values) {
    const text = toText(value);
    if (isCellError(text)) return text;
    texts.push(text);
  }
  return texts;
}

/** An optional 0/1 switch: false when left out or empty. */
function flagArg(arg: Arg | undefined): boolean | CellError {
  return arg === undefined || arg === null ? false : toBool(scalarArg(arg));
}

/** match_mode: 0 matches case, 1 ignores it. */
function matchModeArg(arg: Arg | undefined): boolean | CellError {
  const mode = arg === undefined || arg === null ? 0 : integerArg(arg);
  if (isCellError(mode)) return mode;
  return mode === 0 ? false : mode === 1 ? true : VALUE;
}

/**
 * A regular expression matching any of `delimiters`, longest first, so
 * that `{", ", ","}` takes the comma and its space together.
 */
function delimiterPattern(delimiters: readonly string[], ignoreCase: boolean): RegExp {
  const sorted = [...new Set(delimiters)].sort((a, b) => b.length - a.length);
  const escaped = sorted.map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(escaped.join('|'), ignoreCase ? 'gi' : 'g');
}

/** TEXTJOIN: values joined by delimiters taken in turn, skipping empty ones when asked. */
function textJoin(args: readonly Arg[], ctx: CallContext): string | CellError {
  const delimiters = textsOf(args[0], ctx);
  if (isCellError(delimiters)) return delimiters;
  const ignoreEmpty = toBool(scalarArg(args[1]));
  if (isCellError(ignoreEmpty)) return ignoreEmpty;
  const parts: string[] = [];
  for (const arg of args.slice(2)) {
    // Skipping blanks, a whole column costs only what it holds.
    const values =
      ignoreEmpty && arg instanceof RefValue ? valuesInOrder(arg, ctx) : allValues(arg, ctx);
    if (isCellError(values)) return values;
    for (const value of values) {
      const text = toText(value);
      if (isCellError(text)) return text;
      if (ignoreEmpty && text === '') continue;
      parts.push(text);
    }
  }
  let result = '';
  for (const [i, part] of parts.entries()) {
    if (i > 0) result += delimiters[(i - 1) % delimiters.length] ?? '';
    result += part;
    if (result.length > MAX_TEXT_LENGTH) return VALUE;
  }
  return result;
}

/** A delimiter argument as the non-empty texts it holds; [] when left out or empty. */
function delimitersOf(arg: Arg | undefined, ctx: CallContext): string[] | CellError {
  if (arg === undefined || arg === null) return [];
  const texts = textsOf(arg, ctx);
  return isCellError(texts) ? texts : texts.filter((text) => text !== '');
}

function splitBy(
  text: string,
  delimiters: readonly string[],
  ignoreCase: boolean,
  ignoreEmpty: boolean,
) {
  const parts = delimiters.length ? text.split(delimiterPattern(delimiters, ignoreCase)) : [text];
  return ignoreEmpty ? parts.filter((part) => part !== '') : parts;
}

/**
 * TEXTSPLIT: text cut into rows at `row_delimiter`, then each row into
 * columns at `col_delimiter`; short rows are padded with `pad_with`
 * (#N/A by default).
 */
function textSplit(args: readonly Arg[], ctx: CallContext): Value {
  const text = textArg(args[0]);
  if (isCellError(text)) return text;
  const colDelimiters = delimitersOf(args[1], ctx);
  if (isCellError(colDelimiters)) return colDelimiters;
  const rowDelimiters = delimitersOf(args[2], ctx);
  if (isCellError(rowDelimiters)) return rowDelimiters;
  const ignoreEmpty = flagArg(args[3]);
  if (isCellError(ignoreEmpty)) return ignoreEmpty;
  const ignoreCase = matchModeArg(args[4]);
  if (isCellError(ignoreCase)) return ignoreCase;
  const pad = args[5] === undefined ? NA : scalarArg(args[5]);
  if (text === '' || (colDelimiters.length === 0 && rowDelimiters.length === 0)) return VALUE;
  const rows = splitBy(text, rowDelimiters, ignoreCase, ignoreEmpty).map((row) =>
    splitBy(row, colDelimiters, ignoreCase, ignoreEmpty),
  );
  const cols = Math.max(0, ...rows.map((row) => row.length));
  if (rows.length === 0 || cols === 0) return CALC;
  const data: Scalar[] = [];
  for (const row of rows) for (let c = 0; c < cols; c++) data.push(row[c] ?? pad);
  return new ArrayValue(rows.length, cols, data);
}

interface Match {
  start: number;
  end: number;
}

/**
 * TEXTBEFORE and TEXTAFTER: the text before or after the `instance`th
 * delimiter (counting from the end when negative). With match_end, the
 * end of the text (the start, counting back) is one more delimiter.
 */
function textAround(args: readonly Arg[], ctx: CallContext, before: boolean): Value {
  const text = textArg(args[0]);
  if (isCellError(text)) return text;
  const all = textsOf(args[1], ctx);
  if (isCellError(all)) return all;
  const instance = args[2] === undefined || args[2] === null ? 1 : integerArg(args[2]);
  if (isCellError(instance)) return instance;
  const ignoreCase = matchModeArg(args[3]);
  if (isCellError(ignoreCase)) return ignoreCase;
  const matchEnd = flagArg(args[4]);
  if (isCellError(matchEnd)) return matchEnd;
  if (instance === 0 || Math.abs(instance) > text.length + (text === '' ? 1 : 0)) return VALUE;
  const delimiters = all.filter((d) => d !== '');
  if (delimiters.length === 0) {
    // An empty delimiter matches at once: at the start going forward, the end going back.
    const atStart = instance > 0;
    return before === atStart ? '' : text;
  }
  const matches: Match[] = [];
  for (const m of text.matchAll(delimiterPattern(delimiters, ignoreCase)))
    matches.push({ start: m.index, end: m.index + m[0].length });
  if (matchEnd) {
    if (instance > 0) matches.push({ start: text.length, end: text.length });
    else matches.unshift({ start: 0, end: 0 });
  }
  const match = instance > 0 ? matches[instance - 1] : matches[matches.length + instance];
  if (!match) return args[5] === undefined ? NA : scalarArg(args[5]);
  return checkText(before ? text.slice(0, match.start) : text.slice(match.end));
}

registerFunctions([
  {
    name: 'TEXTJOIN',
    minArgs: 3,
    maxArgs: 254,
    args: ['any', 'value', 'any'],
    call: textJoin,
  },
  {
    name: 'TEXTSPLIT',
    minArgs: 2,
    maxArgs: 6,
    args: ['value', 'any', 'any', 'value', 'value', 'valueOrError'],
    call: textSplit,
  },
  {
    name: 'TEXTBEFORE',
    minArgs: 2,
    maxArgs: 6,
    args: ['value', 'any', 'value', 'value', 'value', 'valueOrError'],
    call: (args, ctx) => textAround(args, ctx, true),
  },
  {
    name: 'TEXTAFTER',
    minArgs: 2,
    maxArgs: 6,
    args: ['value', 'any', 'value', 'value', 'value', 'valueOrError'],
    call: (args, ctx) => textAround(args, ctx, false),
  },
]);
