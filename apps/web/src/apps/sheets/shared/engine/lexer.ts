import { parseA1, type A1Ref } from '../model/address';
import { ERROR_CODES, type ErrorCode } from '../model/values';

/**
 * Splits a formula into tokens, as the parser reads it and as the formula
 * bar colours it. Every token knows where it starts and ends in the text,
 * so references can be outlined on the grid and errors pointed at.
 */
export type Token = (
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'error'; code: ErrorCode }
  /** A reference, with the sheet prefix written before it; `ref` is null for `Sheet1!#REF!`. */
  | { kind: 'ref'; sheet?: string; sheetEnd?: string; ref: A1Ref | null }
  | { kind: 'name'; name: string; sheet?: string }
  /** A function name and its opening parenthesis. */
  | { kind: 'func'; name: string }
  | { kind: 'table'; table: string; spec: string }
  | { kind: 'op'; op: string }
  | { kind: 'ws' }
  | { kind: '(' | ')' | ',' | ';' | '{' | '}' | '#' }
  /** Text the lexer can't read, as an unclosed string. */
  | { kind: 'bad'; message: string }
) & { start: number; end: number };

const IDENT_START = String.raw`[A-Za-z_\\¡-￿]`;
const IDENT_REST = String.raw`[\w.\\?¡-￿]`;
const SHEET_REST = String.raw`[\w.¡-￿]`;
// What may not follow a reference for it to be one: LOG10( is a function,
// A1B a name.
const NOT_IDENT = String.raw`(?![\w.(\\?¡-￿])`;

const WS = /[ \t\r\n]+/y;
const STRING = /"((?:[^"]|"")*)"/y;
const QUOTED_SHEET = /'((?:[^']|'')+)'!/y;
const BARE_SHEET = new RegExp(
  `(${IDENT_START}${SHEET_REST}*)(?::(${IDENT_START}${SHEET_REST}*))?!`,
  'y',
);
const AREA = new RegExp(
  String.raw`\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?` + NOT_IDENT,
  'y',
);
const COLS = new RegExp(String.raw`\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}` + NOT_IDENT, 'y');
const ROWS = new RegExp(String.raw`\$?\d{1,7}:\$?\d{1,7}` + NOT_IDENT, 'y');
const NUMBER = /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const IDENT = new RegExp(`${IDENT_START}${IDENT_REST}*`, 'y');
const ERRORS = [...ERROR_CODES].sort((a, b) => b.length - a.length);
const OPS = ['<>', '<=', '>=', '+', '-', '*', '/', '^', '&', '=', '<', '>', '%', ':', '@'];
const PUNCT = new Set(['(', ')', ',', ';', '{', '}', '#']);

function match(re: RegExp, text: string, at: number): RegExpExecArray | null {
  re.lastIndex = at;
  return re.exec(text);
}

/** Strips the prefixes `.xlsx` files put on newer functions, as `_xlfn.CONCAT`. */
export function canonicalFunctionName(name: string): string {
  return name.replace(/^(_xlfn\.|_xlws\.|_xludf\.)+/i, '').toUpperCase();
}

function errorAt(text: string, at: number): ErrorCode | undefined {
  const upper = text.slice(at, at + 14).toUpperCase();
  return ERRORS.find((code) => upper.startsWith(code));
}

/** Reads `[...]` with nesting and `'` escapes, returning where it ends, or -1. */
function bracketEnd(text: string, at: number): number {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'") i++;
    else if (ch === '[') depth++;
    else if (ch === ']' && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * The reference, error or name after a sheet prefix ending at `at`, or
 * undefined when nothing that can follow a sheet does.
 */
function afterSheet(
  text: string,
  at: number,
  sheet: string,
  sheetEnd: string | undefined,
  start: number,
): Token | undefined {
  const sheets = sheetEnd === undefined ? { sheet } : { sheet, sheetEnd };
  for (const re of [AREA, COLS, ROWS]) {
    const m = match(re, text, at);
    const ref = m && parseA1(m[0]);
    if (m && ref) return { kind: 'ref', ...sheets, ref, start, end: at + m[0].length };
  }
  if (text.slice(at, at + 5).toUpperCase() === '#REF!')
    return { kind: 'ref', ...sheets, ref: null, start, end: at + 5 };
  const m = match(IDENT, text, at);
  if (m && sheetEnd === undefined && text[at + m[0].length] !== '(')
    return { kind: 'name', name: m[0], sheet, start, end: at + m[0].length };
  return undefined;
}

/**
 * The tokens of `formula`. A leading `=` is skipped (positions still count
 * it). Never throws: text it can't read becomes a `bad` token.
 */
export function tokenize(formula: string): Token[] {
  const tokens: Token[] = [];
  let at = formula.startsWith('=') ? 1 : 0;
  const push = (token: Token) => {
    tokens.push(token);
    at = token.end;
  };
  while (at < formula.length) {
    const start = at;
    const ch = formula.charAt(at);
    let m: RegExpExecArray | null;

    if ((m = match(WS, formula, at))) {
      push({ kind: 'ws', start, end: at + m[0].length });
      continue;
    }
    if (ch === '"') {
      m = match(STRING, formula, at);
      push(
        m
          ? {
              kind: 'string',
              value: (m[1] ?? '').replace(/""/g, '"'),
              start,
              end: at + m[0].length,
            }
          : {
              kind: 'bad',
              message: 'Text is missing its closing quote',
              start,
              end: formula.length,
            },
      );
      continue;
    }
    if (ch === "'") {
      m = match(QUOTED_SHEET, formula, at);
      const [sheet = '', sheetEnd] = (m?.[1] ?? '').replace(/''/g, "'").split(':');
      const token = m && afterSheet(formula, at + m[0].length, sheet, sheetEnd, start);
      push(
        token ?? { kind: 'bad', message: 'Unreadable sheet reference', start, end: formula.length },
      );
      continue;
    }
    if (ch === '#') {
      const code = errorAt(formula, at);
      push(
        code
          ? { kind: 'error', code, start, end: at + code.length }
          : { kind: '#', start, end: at + 1 },
      );
      continue;
    }
    if (ch === '[') {
      const end = bracketEnd(formula, at);
      push(
        end < 0
          ? {
              kind: 'bad',
              message: 'A table reference is missing its closing bracket',
              start,
              end: formula.length,
            }
          : { kind: 'table', table: '', spec: formula.slice(at, end), start, end },
      );
      continue;
    }
    if (/[A-Za-z_\\$¡-￿]/.test(ch)) {
      if ((m = match(BARE_SHEET, formula, at))) {
        const token = afterSheet(formula, at + m[0].length, m[1] ?? '', m[2], start);
        if (token) {
          push(token);
          continue;
        }
      }
      const area = match(AREA, formula, at) ?? match(COLS, formula, at);
      const ref = area && parseA1(area[0]);
      if (area && ref) {
        push({ kind: 'ref', ref, start, end: at + area[0].length });
        continue;
      }
      if ((m = match(IDENT, formula, at))) {
        const word = m[0];
        const end = at + word.length;
        const next = formula.charAt(end);
        if (next === '(')
          push({ kind: 'func', name: canonicalFunctionName(word), start, end: end + 1 });
        else if (next === '[') {
          const close = bracketEnd(formula, end);
          push(
            close < 0
              ? {
                  kind: 'bad',
                  message: 'A table reference is missing its closing bracket',
                  start,
                  end: formula.length,
                }
              : { kind: 'table', table: word, spec: formula.slice(end, close), start, end: close },
          );
        } else if (/^(TRUE|FALSE)$/i.test(word))
          push({ kind: 'bool', value: word.toUpperCase() === 'TRUE', start, end });
        else push({ kind: 'name', name: word, start, end });
        continue;
      }
    }
    if (/[\d.$]/.test(ch)) {
      m = match(ROWS, formula, at);
      const rows = m && parseA1(m[0]);
      if (m && rows) {
        push({ kind: 'ref', ref: rows, start, end: at + m[0].length });
        continue;
      }
      if ((m = match(NUMBER, formula, at))) {
        push({ kind: 'number', value: Number(m[0]), start, end: at + m[0].length });
        continue;
      }
    }
    const op = OPS.find((candidate) => formula.startsWith(candidate, at));
    if (op) {
      push({ kind: 'op', op, start, end: at + op.length });
      continue;
    }
    if (PUNCT.has(ch)) {
      push({ kind: ch as '(', start, end: at + 1 });
      continue;
    }
    push({ kind: 'bad', message: `Unexpected "${ch}"`, start, end: at + 1 });
  }
  return tokens;
}
