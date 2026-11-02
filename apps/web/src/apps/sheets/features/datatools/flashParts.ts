/**
 * The pieces a Flash Fill program is built from: a part either copies a
 * stretch of one source column (a word, a field between delimiters, some
 * characters), optionally changing its case, or adds constant text. A
 * program is its parts run one after another.
 */

export type CaseChange = 'none' | 'lower' | 'upper' | 'proper';

/** Runs of characters a cell is read as: words split at spaces, letters, digits, or letters and digits. */
export type TokenKind = 'word' | 'alpha' | 'digits' | 'alnum';

/** What part of a cell a part starts from. Indexes count from 1, or back from -1 for the last. */
export type Selector =
  | { kind: 'whole' }
  | { kind: 'token'; token: TokenKind; index: number }
  | { kind: 'field'; delimiter: string; index: number }
  | { kind: 'between'; open: string; close: string };

/** Which characters of the selection a part keeps. */
export type Trim =
  | { kind: 'all' }
  | { kind: 'prefix'; length: number }
  | { kind: 'suffix'; length: number }
  | { kind: 'slice'; start: number; length: number };

export interface Extract {
  type: 'extract';
  col: number;
  selector: Selector;
  trim: Trim;
  change: CaseChange;
}

export interface Constant {
  type: 'const';
  text: string;
}

export type Part = Extract | Constant;

export type Program = Part[];

const TOKENS: Record<TokenKind, RegExp> = {
  word: /\S+/gu,
  alpha: /\p{L}+/gu,
  digits: /\d+/gu,
  alnum: /[\p{L}\d]+/gu,
};

export const TOKEN_KINDS: readonly TokenKind[] = ['word', 'alpha', 'digits', 'alnum'];

export const CASES: readonly CaseChange[] = ['none', 'lower', 'upper', 'proper'];

/** The item at a 1-based index, or counting back from -1. */
function at<T>(list: readonly T[], index: number): T | undefined {
  return index > 0 ? list[index - 1] : list[list.length + index];
}

export function tokens(text: string, kind: TokenKind): string[] {
  return text.match(TOKENS[kind]) ?? [];
}

/** The characters splitting fields: anything but letters and digits. */
export function delimitersIn(text: string): string[] {
  return [...new Set(text.match(/[^\p{L}\d]/gu) ?? [])];
}

export function select(text: string, selector: Selector): string | undefined {
  switch (selector.kind) {
    case 'whole':
      return text;
    case 'token':
      return at(tokens(text, selector.token), selector.index);
    case 'field': {
      const fields = text.split(selector.delimiter);
      return fields.length < 2 ? undefined : at(fields, selector.index);
    }
    case 'between': {
      const open = text.indexOf(selector.open);
      if (open < 0) return undefined;
      const close = text.indexOf(selector.close, open + 1);
      return close < 0 ? undefined : text.slice(open + 1, close);
    }
  }
}

export function trim(text: string, how: Trim): string | undefined {
  switch (how.kind) {
    case 'all':
      return text;
    case 'prefix':
      return how.length <= text.length ? text.slice(0, how.length) : undefined;
    case 'suffix':
      return how.length <= text.length ? text.slice(text.length - how.length) : undefined;
    case 'slice':
      return how.start + how.length <= text.length
        ? text.slice(how.start, how.start + how.length)
        : undefined;
  }
}

/** PROPER's casing: a capital after anything that isn't a letter, small letters elsewhere. */
function proper(text: string): string {
  let out = '';
  let afterLetter = false;
  for (const char of text) {
    out += afterLetter ? char.toLowerCase() : char.toUpperCase();
    afterLetter = /\p{L}/u.test(char);
  }
  return out;
}

export function changeCase(text: string, change: CaseChange): string {
  switch (change) {
    case 'none':
      return text;
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'proper':
      return proper(text);
  }
}

/** What a part makes of a row's source cells; undefined when the row hasn't what it takes. */
export function runPart(part: Part, row: readonly string[]): string | undefined {
  if (part.type === 'const') return part.text;
  const source = row[part.col];
  if (source === undefined) return undefined;
  const selected = select(source, part.selector);
  if (selected === undefined) return undefined;
  const kept = trim(selected, part.trim);
  return kept === undefined ? undefined : changeCase(kept, part.change);
}

export function runProgram(program: Program, row: readonly string[]): string | undefined {
  let out = '';
  for (const part of program) {
    const text = runPart(part, row);
    if (text === undefined) return undefined;
    out += text;
  }
  return out;
}

/** Every selector that picks something out of `text`, simplest first. */
export function selectorsFor(text: string): Selector[] {
  const selectors: Selector[] = [{ kind: 'whole' }];
  for (const token of TOKEN_KINDS) {
    const count = tokens(text, token).length;
    for (let index = 1; index <= count; index++)
      selectors.push({ kind: 'token', token, index }, { kind: 'token', token, index: -index });
  }
  const delimiters = delimitersIn(text);
  for (const delimiter of delimiters) {
    const count = text.split(delimiter).length;
    for (let index = 1; count > 1 && index <= count; index++)
      selectors.push(
        { kind: 'field', delimiter, index },
        { kind: 'field', delimiter, index: -index },
      );
  }
  for (const open of delimiters)
    for (const close of delimiters)
      if (open !== close && text.indexOf(close, text.indexOf(open) + 1) > 0)
        selectors.push({ kind: 'between', open, close });
  return selectors;
}

const TOKEN_COST: Record<TokenKind, number> = { digits: 1.08, word: 1.1, alpha: 1.15, alnum: 1.2 };

/** Further from either end costs more; counting from the end costs a hair more. */
const indexCost = (index: number) => 0.05 * (Math.abs(index) - 1) + (index < 0 ? 0.01 : 0);

function selectorCost(selector: Selector): number {
  switch (selector.kind) {
    case 'whole':
      return 1;
    case 'token':
      return TOKEN_COST[selector.token] + indexCost(selector.index);
    case 'field':
      return 1.3 + indexCost(selector.index);
    case 'between':
      return 1.4;
  }
}

function trimCost(how: Trim): number {
  switch (how.kind) {
    case 'all':
      return 0;
    case 'prefix':
      return how.length === 1 ? 0.4 : 0.6;
    case 'suffix':
      return 0.7;
    case 'slice':
      return 1.6;
  }
}

/**
 * How complex a part is, which ranks programs: copying a whole cell or a
 * word is simplest, counting characters less so, and constant text costs
 * the most, more as it gets longer, so text found in the source is copied.
 */
export function partCost(part: Part): number {
  if (part.type === 'const') return 0.5 + 4.5 * part.text.length;
  return selectorCost(part.selector) + trimCost(part.trim) + (part.change === 'none' ? 0 : 0.3);
}
