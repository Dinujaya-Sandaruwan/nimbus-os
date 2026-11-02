import { formatColor } from './palette';

/**
 * Excel's number format code language, compiled into sections of tokens.
 *
 * A code has up to four sections split by `;`: positive, negative, zero and
 * text (`#,##0.00;[Red](#,##0.00);"-";@`). Each holds literals (`"kg"`,
 * `\x`, `$-+/():!^&'~{}<>=` and spaces), spacing (`_x`), a fill (`*x`),
 * digit placeholders (`0 # ?`), `.`, `,`, `%`, `E+`, fractions (`# ?/8`),
 * date and time parts (`d m y h s AM/PM [h]`), `@` for text, or General,
 * with an optional `[Colour]` and `[condition]`.
 */

export type ConditionOp = '<' | '<=' | '>' | '>=' | '=' | '<>';

export interface Condition {
  op: ConditionOp;
  value: number;
}

export type DatePart =
  | 'y2'
  | 'y4'
  | 'month'
  | 'month2'
  | 'monthShort'
  | 'monthLong'
  | 'monthLetter'
  | 'day'
  | 'day2'
  | 'dayShort'
  | 'dayLong'
  | 'hour'
  | 'hour2'
  | 'minute'
  | 'minute2'
  | 'second'
  | 'second2';

/** Which part of a number a digit placeholder shows. */
export type DigitRole = 'int' | 'dec' | 'exp' | 'num' | 'den';

export type FormatToken = { start: number; end: number } & (
  | { kind: 'literal'; text: string }
  /** `_x`: a space as wide as `char`. */
  | { kind: 'pad'; char: string }
  /** `*x`: `char` repeated to fill the cell. */
  | { kind: 'fill'; char: string }
  | { kind: 'text' }
  | { kind: 'general' }
  | { kind: 'digit'; char: '0' | '#' | '?'; role: DigitRole }
  | { kind: 'point' }
  /** A `,` between integer digits: group thousands. */
  | { kind: 'group' }
  /** A `,` after the digits: divide by 1000. */
  | { kind: 'scale' }
  | { kind: 'percent' }
  | { kind: 'exponent'; letter: 'E' | 'e'; plus: boolean }
  | { kind: 'slash' }
  /** A fraction's fixed denominator, as the 8 of `?/8`. */
  | { kind: 'denominator'; value: number; text: string }
  | { kind: 'date'; part: DatePart }
  | { kind: 'ampm'; am: string; pm: string }
  | { kind: 'elapsed'; unit: 'h' | 'm' | 's'; width: number }
  | { kind: 'subsecond'; digits: number }
);

export type SectionKind = 'number' | 'date' | 'text' | 'general';

export interface FormatSection {
  kind: SectionKind;
  tokens: FormatToken[];
  /** The CSS colour of `[Red]` or `[Color10]`. */
  color?: string;
  /** The colour as written, without brackets. */
  colorName?: string;
  condition?: Condition;
  /** Each `%` multiplies by 100. */
  percent: number;
  /** Each trailing `,` divides by 1000. */
  scale: number;
  grouping: boolean;
  exponent: boolean;
  fraction: boolean;
  /** Digits of fractional seconds shown (`ss.00` is 2). */
  subsecond: number;
  /** Shows a time of day (hours, minutes, seconds or AM/PM). */
  time: boolean;
  /** Shows a calendar date (years, months or days). */
  date: boolean;
}

export interface CompiledFormat {
  code: string;
  sections: FormatSection[];
  /** The sections numbers use: positive, negative and zero. */
  numbers: FormatSection[];
  /** The section text uses, if any. */
  text?: FormatSection;
}

/** Thrown for a code Excel refuses ("cannot use the number format you typed"). */
export class FormatCodeError extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
    this.name = 'FormatCodeError';
  }
}

// Characters Excel shows as themselves without quotes.
const PLAIN_LITERALS = new Set(Array.from("$-+/():!^&'~{}<>= "));

type RawToken =
  | FormatToken
  | ({ start: number; end: number } & { kind: 'comma' | 'rawPoint' | 'rawSlash' })
  | ({ start: number; end: number } & { kind: 'letters'; letter: string; count: number });

// Indexing a list the caller has already bounds-checked.
function item<T>(list: readonly T[], at: number): T {
  const value = list[at];
  if (value === undefined) throw new RangeError(`No item at ${at}`);
  return value;
}

interface RawSection {
  tokens: RawToken[];
  colorName?: string;
  color?: string;
  condition?: Condition;
  start: number;
}

const CONDITION = /^(<=|>=|<>|<|>|=)\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i;

function lex(code: string): RawSection[] {
  let section: RawSection = { tokens: [], start: 0 };
  const sections: RawSection[] = [section];
  let i = 0;
  const fail = (message: string, at = i): never => {
    throw new FormatCodeError(message, at);
  };
  const push = (token: RawToken) => section.tokens.push(token);

  while (i < code.length) {
    const start = i;
    const ch = code.charAt(i);
    const next = code.charAt(i + 1);
    if (ch === ';') {
      section = { tokens: [], start: i + 1 };
      sections.push(section);
      i++;
    } else if (ch === '"') {
      const close = code.indexOf('"', i + 1);
      if (close < 0) fail('Unclosed quotation mark');
      push({ kind: 'literal', text: code.slice(i + 1, close), start, end: close + 1 });
      i = close + 1;
    } else if (ch === '\\' || ch === '_' || ch === '*') {
      if (next === '') fail(`Nothing follows ${ch}`);
      const kind = ch === '\\' ? 'literal' : ch === '_' ? 'pad' : 'fill';
      push(
        kind === 'literal'
          ? { kind, text: next, start, end: i + 2 }
          : { kind, char: next, start, end: i + 2 },
      );
      i += 2;
    } else if (ch === '[') {
      const close = code.indexOf(']', i + 1);
      if (close < 0) fail('Unclosed bracket');
      bracket(code.slice(i + 1, close), start, close + 1);
      i = close + 1;
    } else if (ch === '@') {
      push({ kind: 'text', start, end: ++i });
    } else if (ch === '0' || ch === '#' || ch === '?') {
      push({ kind: 'digit', char: ch, role: 'int', start, end: ++i });
    } else if (ch === '.') {
      push({ kind: 'rawPoint', start, end: ++i });
    } else if (ch === ',') {
      push({ kind: 'comma', start, end: ++i });
    } else if (ch === '%') {
      push({ kind: 'percent', start, end: ++i });
    } else if (ch === '/') {
      push({ kind: 'rawSlash', start, end: ++i });
    } else if ((ch === 'E' || ch === 'e') && (next === '+' || next === '-')) {
      push({ kind: 'exponent', letter: ch, plus: next === '+', start, end: i + 2 });
      i += 2;
    } else if (code.slice(i, i + 7).toLowerCase() === 'general') {
      push({ kind: 'general', start, end: (i += 7) });
    } else if (code.slice(i, i + 5).toLowerCase() === 'am/pm') {
      push({
        kind: 'ampm',
        // Excel shows AM and PM in capitals however the code spells them.
        am: 'AM',
        pm: 'PM',
        start,
        end: (i += 5),
      });
    } else if (code.slice(i, i + 3).toLowerCase() === 'a/p') {
      push({ kind: 'ampm', am: ch, pm: code.charAt(i + 2), start, end: (i += 3) });
    } else if (/[ymdhse]/i.test(ch)) {
      const letter = ch.toLowerCase();
      let end = i + 1;
      while (end < code.length && code.charAt(end).toLowerCase() === letter) end++;
      push({ kind: 'letters', letter, count: end - i, start, end });
      i = end;
    } else if (/[1-9]/.test(ch) || PLAIN_LITERALS.has(ch) || ch.charCodeAt(0) > 127) {
      push({ kind: 'literal', text: ch, start, end: ++i });
    } else {
      fail(`Excel can't use ${ch} here`);
    }
  }
  return sections;

  function bracket(body: string, start: number, end: number): void {
    const lower = body.toLowerCase();
    const color = formatColor(body);
    if (color) {
      section.color = color;
      section.colorName = body;
      return;
    }
    const condition = CONDITION.exec(body);
    if (condition) {
      section.condition = { op: condition[1] as ConditionOp, value: Number(condition[2]) };
      return;
    }
    if (/^(h+|m+|s+)$/.test(lower)) {
      const unit = lower[0] as 'h' | 'm' | 's';
      push({ kind: 'elapsed', unit, width: body.length, start, end });
      return;
    }
    if (body.startsWith('$')) {
      // [$€-x-euro2] shows €; [$-409] only names a locale.
      const dash = body.indexOf('-');
      const text = body.slice(1, dash < 0 ? undefined : dash);
      if (text) push({ kind: 'literal', text, start, end });
      return;
    }
    if (/^(dbnum|natnum)\d+$/.test(lower)) return;
    fail(`Excel doesn't know [${body}]`, start);
  }
}

function datePart(letter: string, count: number, minute: boolean): DatePart {
  switch (letter) {
    case 'y':
      return count <= 2 ? 'y2' : 'y4';
    case 'e':
      return 'y4';
    case 'd':
      return (['day', 'day2', 'dayShort'] as const)[count - 1] ?? 'dayLong';
    case 'h':
      return count === 1 ? 'hour' : 'hour2';
    case 's':
      return count === 1 ? 'second' : 'second2';
    default:
      if (minute) return count === 1 ? 'minute' : 'minute2';
      return (
        (['month', 'month2', 'monthShort', 'monthLong', 'monthLetter'] as const)[count - 1] ??
        'monthLong'
      );
  }
}

function isDateToken(token: RawToken): boolean {
  return token.kind === 'letters' || token.kind === 'ampm' || token.kind === 'elapsed';
}

function letterOf(token: RawToken | undefined): string | undefined {
  if (!token) return undefined;
  if (token.kind === 'letters') return token.letter;
  if (token.kind === 'elapsed') return token.unit;
  return undefined;
}

function emptySection(raw: RawSection, kind: SectionKind): FormatSection {
  return {
    kind,
    tokens: [],
    ...(raw.color && { color: raw.color, colorName: raw.colorName }),
    ...(raw.condition && { condition: raw.condition }),
    percent: 0,
    scale: 0,
    grouping: false,
    exponent: false,
    fraction: false,
    subsecond: 0,
    time: false,
    date: false,
  };
}

function literalOf(token: RawToken, text: string): FormatToken {
  return { kind: 'literal', text, start: token.start, end: token.end };
}

function compileDate(raw: RawSection): FormatSection {
  const out = emptySection(raw, 'date');
  const tokens = raw.tokens;
  const dated = tokens.filter(isDateToken);
  for (let i = 0; i < tokens.length; i++) {
    const token = item(tokens, i);
    const { start, end } = token;
    if (token.kind === 'letters') {
      // m and mm are minutes after an hour or before seconds, else months.
      const at = dated.indexOf(token);
      const minute =
        token.letter === 'm' &&
        token.count <= 2 &&
        (letterOf(dated[at - 1]) === 'h' || letterOf(dated[at + 1]) === 's');
      const part = datePart(token.letter, token.count, minute);
      if (/^(y|month|day)/.test(part)) out.date = true;
      else out.time = true;
      out.tokens.push({ kind: 'date', part, start, end });
    } else if (token.kind === 'ampm' || token.kind === 'elapsed') {
      out.time = true;
      out.tokens.push(token);
    } else if (token.kind === 'rawPoint' && tokens[i + 1]?.kind === 'digit') {
      const before = tokens[i - 1];
      if (letterOf(before) !== 's')
        throw new FormatCodeError('Decimals belong after seconds', start);
      let digits = 0;
      while (tokens[i + 1]?.kind === 'digit') {
        const digit = item(tokens, ++i);
        if (digit.kind !== 'digit' || digit.char !== '0' || ++digits > 3) {
          throw new FormatCodeError('Seconds show up to three 0 decimals', digit.start);
        }
      }
      out.subsecond = Math.max(out.subsecond, digits);
      out.tokens.push({ kind: 'subsecond', digits, start, end: item(tokens, i).end });
    } else if (token.kind === 'rawPoint' || token.kind === 'comma' || token.kind === 'rawSlash') {
      out.tokens.push(
        literalOf(token, token.kind === 'rawPoint' ? '.' : token.kind === 'comma' ? ',' : '/'),
      );
    } else if (token.kind === 'percent') {
      out.tokens.push(literalOf(token, '%'));
    } else if (token.kind === 'literal' || token.kind === 'pad' || token.kind === 'fill') {
      out.tokens.push(token);
    } else {
      throw new FormatCodeError('A date format holds a number part', start);
    }
  }
  return out;
}

function compilePlain(raw: RawSection, kind: 'text' | 'general'): FormatSection {
  const out = emptySection(raw, kind);
  for (const token of raw.tokens) {
    if (token.kind === 'rawPoint') out.tokens.push(literalOf(token, '.'));
    else if (token.kind === 'comma') out.tokens.push(literalOf(token, ','));
    else if (token.kind === 'rawSlash') out.tokens.push(literalOf(token, '/'));
    else if (token.kind === 'percent' && kind === 'text') out.tokens.push(literalOf(token, '%'));
    else if (
      token.kind === 'literal' ||
      token.kind === 'pad' ||
      token.kind === 'fill' ||
      (token.kind === 'text' && kind === 'text') ||
      (token.kind === 'general' && kind === 'general') ||
      (token.kind === 'percent' && kind === 'general')
    ) {
      if (token.kind === 'percent') out.percent++;
      out.tokens.push(token);
    } else {
      throw new FormatCodeError(`A ${kind} format can't hold this`, token.start);
    }
  }
  return out;
}

function compileNumber(raw: RawSection): FormatSection {
  const out = emptySection(raw, 'number');
  const tokens = raw.tokens;
  const exponentAt = tokens.findIndex((token) => token.kind === 'exponent');
  const slashAt = tokens.findIndex((token) => token.kind === 'rawSlash');
  const hasDigitAfter = (at: number) =>
    tokens
      .slice(at + 1)
      .some((t) => t.kind === 'digit' || (t.kind === 'literal' && /^[1-9]$/.test(t.text)));
  const fraction =
    exponentAt < 0 &&
    slashAt > 0 &&
    tokens.slice(0, slashAt).some((t) => t.kind === 'digit') &&
    hasDigitAfter(slashAt);

  // The numerator is the run of placeholders just before the slash.
  let numeratorStart = slashAt;
  if (fraction) {
    let at = slashAt - 1;
    while (at >= 0 && tokens[at]?.kind !== 'digit') at--;
    numeratorStart = at;
    while (numeratorStart > 0 && tokens[numeratorStart - 1]?.kind === 'digit') numeratorStart--;
  }

  let role: DigitRole = 'int';
  let seenPoint = false;
  const typed: (FormatToken | (RawToken & { kind: 'comma' }))[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = item(tokens, i);
    if (fraction && i === numeratorStart) role = 'num';
    if (token.kind === 'digit') {
      typed.push({ ...token, role });
    } else if (token.kind === 'rawPoint') {
      if (fraction) throw new FormatCodeError("A fraction can't have decimals", token.start);
      if (!seenPoint && role === 'int') {
        seenPoint = true;
        role = 'dec';
        typed.push({ kind: 'point', start: token.start, end: token.end });
      } else typed.push(literalOf(token, '.'));
    } else if (token.kind === 'exponent') {
      if (role === 'exp') throw new FormatCodeError('Only one exponent', token.start);
      if (!tokens.slice(i + 1).some((t) => t.kind === 'digit')) {
        throw new FormatCodeError('The exponent needs digits', token.start);
      }
      out.exponent = true;
      role = 'exp';
      typed.push(token);
    } else if (token.kind === 'rawSlash' && fraction && i === slashAt) {
      out.fraction = true;
      typed.push({ kind: 'slash', start: token.start, end: token.end });
      role = 'den';
      // A fixed denominator: digits written after the slash, as ?/16.
      let text = '';
      let end = token.end;
      let at = i + 1;
      for (; at < tokens.length; at++) {
        const t = item(tokens, at);
        if (t.kind === 'literal' && /^[0-9]$/.test(t.text) && (text || t.text !== '0'))
          text += t.text;
        else if (t.kind === 'digit' && t.char === '0' && text) text += '0';
        else break;
        end = t.end;
      }
      if (text) {
        typed.push({ kind: 'denominator', value: Number(text), text, start: token.end, end });
        i = at - 1;
      }
    } else if (token.kind === 'rawSlash') {
      typed.push(literalOf(token, '/'));
    } else if (token.kind === 'percent') {
      out.percent++;
      typed.push(token);
    } else if (token.kind === 'comma') {
      typed.push({ kind: 'comma', start: token.start, end: token.end });
    } else if (token.kind === 'literal' || token.kind === 'pad' || token.kind === 'fill') {
      typed.push(token);
    } else {
      throw new FormatCodeError("A number format can't hold this", token.start);
    }
  }

  // Commas between integer digits group thousands; commas right after the
  // digits scale by 1000 each; any other comma is a literal.
  for (let i = 0; i < typed.length; i++) {
    const token = item(typed, i);
    if (token.kind !== 'comma') {
      out.tokens.push(token);
      continue;
    }
    let runEnd = i;
    while (typed[runEnd + 1]?.kind === 'comma') runEnd++;
    const before = typed[i - 1];
    const after = typed[runEnd + 1];
    const afterDigits = before?.kind === 'digit' && before.role !== 'exp' && before.role !== 'den';
    for (let at = i; at <= runEnd; at++) {
      const { start, end } = item(typed, at);
      if (
        afterDigits &&
        after?.kind === 'digit' &&
        after.role === before.role &&
        before.role !== 'dec'
      ) {
        out.grouping = true;
        out.tokens.push({ kind: 'group', start, end });
      } else if (afterDigits && !(after?.kind === 'digit')) {
        out.scale++;
        out.tokens.push({ kind: 'scale', start, end });
      } else {
        out.tokens.push({ kind: 'literal', text: ',', start, end });
      }
    }
    i = runEnd;
  }
  return out;
}

function compileSection(raw: RawSection): FormatSection {
  const tokens = raw.tokens;
  if (tokens.some(isDateToken)) return compileDate(raw);
  if (tokens.some((token) => token.kind === 'text')) return compilePlain(raw, 'text');
  if (tokens.some((token) => token.kind === 'general')) return compilePlain(raw, 'general');
  return compileNumber(raw);
}

// [$-F800] and [$-F400] stand for the system's long date and time, which
// on en-US are these whatever the rest of the section says.
const SYSTEM_FORMATS: [RegExp, string][] = [
  [/\[\$-F800\][^;]*/i, '[$-F800]dddd, mmmm d, yyyy'],
  [/\[\$-F400\][^;]*/i, '[$-F400]h:mm:ss AM/PM'],
];

/** Compiles a format code, throwing FormatCodeError for one Excel refuses. */
export function compileFormat(code: string): CompiledFormat {
  let source = code.trim() === '' ? 'General' : code;
  for (const [pattern, format] of SYSTEM_FORMATS) source = source.replace(pattern, format);
  const raws = lex(source);
  if (raws.length > 4) throw new FormatCodeError('A format has at most four sections', code.length);
  const sections = raws.map(compileSection);
  let numbers = sections;
  let text: FormatSection | undefined;
  const last = sections.at(-1);
  if (last && (sections.length === 4 || last.kind === 'text')) {
    text = last;
    numbers = sections.slice(0, -1);
  }
  sections.forEach((section, index) => {
    if (section.kind === 'text' && section !== text) {
      throw new FormatCodeError('Text (@) belongs in the last section', raws[index]?.start ?? 0);
    }
  });
  if (text) {
    const at = raws.at(-1)?.start ?? 0;
    if (text.condition) throw new FormatCodeError("The text section can't have a condition", at);
    if (
      text.kind !== 'text' &&
      text.tokens.some((token) => !['literal', 'pad', 'fill'].includes(token.kind))
    ) {
      throw new FormatCodeError('The text section shows only text', at);
    }
  }
  return { code, sections, numbers, ...(text && { text }) };
}

const cache = new Map<string, CompiledFormat | FormatCodeError>();
const CACHE_LIMIT = 2000;

/**
 * A compiled format, cached by code; undefined when Excel would refuse the
 * code.
 */
export function compiledFormat(code: string): CompiledFormat | undefined {
  let entry = cache.get(code);
  if (!entry) {
    try {
      entry = compileFormat(code);
    } catch (error) {
      if (!(error instanceof FormatCodeError)) throw error;
      entry = error;
    }
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(code, entry);
  }
  return entry instanceof FormatCodeError ? undefined : entry;
}

/** Whether Excel accepts `code` (the Format Cells dialog's check). */
export function isValidFormat(code: string): boolean {
  return compiledFormat(code) !== undefined;
}

/** What a format shows numbers as, judged by its first section. */
export function formatKind(code: string): SectionKind {
  const compiled = compiledFormat(code);
  return compiled?.numbers[0]?.kind ?? (compiled?.text ? 'text' : 'general');
}
