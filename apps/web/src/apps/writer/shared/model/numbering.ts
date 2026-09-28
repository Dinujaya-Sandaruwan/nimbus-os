import type { AbstractNum, NumFormat, NumLevel, NumRef, Numbering, RunProps } from './types';

/**
 * Word-style list numbering. A paragraph points at a list instance and a
 * level; instances share their definition's counters, so a list carries
 * on after other text until an instance restarts it.
 */

export const LEVELS = 9;

function level(
  format: NumFormat,
  text: string,
  index: number,
  indentStep: number,
  hanging: number,
  extra: Partial<NumLevel> = {},
): NumLevel {
  return {
    format,
    text,
    start: 1,
    align: 'left',
    indent: indentStep * (index + 1),
    hanging,
    suffix: 'tab',
    ...extra,
  };
}

const BULLET_FONT: RunProps = {};
const O_FONT: RunProps = { font: 'Courier New' };

/** A bullet list cycling its bullets through the nine levels, as Word does. */
export function bulletLevels(
  bullets: [string, RunProps?][] = [['•'], ['o', O_FONT], ['▪']],
): NumLevel[] {
  return Array.from({ length: LEVELS }, (_, i) => {
    const [text, run] = bullets[i % bullets.length] ?? ['•'];
    return level('bullet', text, i, 36, 18, { run: run ?? BULLET_FONT });
  });
}

const NUMBER_CYCLE: NumFormat[] = ['decimal', 'lowerLetter', 'lowerRoman'];

/** A numbered list: `1.`, `a.`, `i.` repeating, with the text after a tab. */
export function numberLevels(first: NumFormat = 'decimal', punctuation = '.'): NumLevel[] {
  const cycle = [first, ...NUMBER_CYCLE.filter((format) => format !== first)];
  return Array.from({ length: LEVELS }, (_, i) => {
    const format = i === 0 ? first : (cycle[i % cycle.length] ?? 'decimal');
    const right = format === 'lowerRoman' || format === 'upperRoman';
    return level(
      format,
      `%${i + 1}${punctuation}`,
      i,
      36,
      right ? 9 : 18,
      right ? { align: 'right' } : {},
    );
  });
}

/** The `1.`, `1.1.`, `1.1.1.` multilevel list. */
export function outlineLevels(): NumLevel[] {
  const indents = [18, 39.6, 61.2, 86.4, 111.6, 136.8, 162, 187.2, 216];
  const hangings = [18, 21.6, 25.2, 32.4, 39.6, 46.8, 54, 61.2, 72];
  return Array.from({ length: LEVELS }, (_, i) => ({
    format: 'decimal',
    text: Array.from({ length: i + 1 }, (_, n) => `%${n + 1}.`).join(''),
    start: 1,
    align: 'left',
    indent: indents[i] ?? 216,
    hanging: hangings[i] ?? 72,
    suffix: 'tab',
  }));
}

/** Multilevel numbering tied to Heading 1 to Heading 9. */
export function headingLevels(): NumLevel[] {
  return outlineLevels().map((lvl, i) => ({
    ...lvl,
    text: Array.from({ length: i + 1 }, (_, n) => `%${n + 1}`).join('.'),
    indent: 0,
    hanging: 0,
    suffix: 'space',
    style: `Heading${i + 1}`,
  }));
}

export function emptyNumbering(): Numbering {
  return { abstracts: {}, nums: {} };
}

function nextId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) max = Math.max(max, Number(id) || 0);
  return String(max + 1);
}

/** Adds a list definition and an instance of it; returns the new numbering and the instance id. */
export function addList(
  numbering: Numbering,
  levels: NumLevel[],
  multiLevel = true,
): { numbering: Numbering; numId: string } {
  const abstractId = nextId(Object.keys(numbering.abstracts));
  const numId = nextId(Object.keys(numbering.nums));
  const abstract: AbstractNum = { id: abstractId, levels, multiLevel };
  return {
    numbering: {
      abstracts: { ...numbering.abstracts, [abstractId]: abstract },
      nums: { ...numbering.nums, [numId]: { id: numId, abstractId } },
    },
    numId,
  };
}

/** A new instance of an existing list that starts counting again. */
export function restartList(
  numbering: Numbering,
  numId: string,
  lvl: number,
  start?: number,
): { numbering: Numbering; numId: string } | null {
  const num = numbering.nums[numId];
  const abstract = num ? numbering.abstracts[num.abstractId] : undefined;
  if (!num || !abstract) return null;
  const id = nextId(Object.keys(numbering.nums));
  const value = start ?? abstract.levels[lvl]?.start ?? 1;
  return {
    numbering: {
      ...numbering,
      nums: {
        ...numbering.nums,
        [id]: { id, abstractId: num.abstractId, starts: { [lvl]: value } },
      },
    },
    numId: id,
  };
}

export function listLevel(numbering: Numbering, ref: NumRef): NumLevel | undefined {
  const num = numbering.nums[ref.numId];
  return num ? numbering.abstracts[num.abstractId]?.levels[ref.level] : undefined;
}

const ROMAN: [number, string][] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];

function roman(n: number): string {
  let rest = n;
  let out = '';
  for (const [value, digits] of ROMAN) {
    while (rest >= value) {
      out += digits;
      rest -= value;
    }
  }
  return out;
}

/** Word's letters: a…z, then aa…zz, then aaa. */
function letters(n: number): string {
  const letter = String.fromCharCode(97 + ((n - 1) % 26));
  return letter.repeat(Math.floor((n - 1) / 26) + 1);
}

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function cardinalText(n: number): string {
  if (n < 20) return ONES[n] ?? String(n);
  if (n < 100) {
    const tens = TENS[Math.floor(n / 10)] ?? '';
    return n % 10 ? `${tens}-${ONES[n % 10] ?? ''}` : tens;
  }
  if (n < 1000) {
    const rest = n % 100;
    return `${ONES[Math.floor(n / 100)] ?? ''} hundred${rest ? ` ${cardinalText(rest)}` : ''}`;
  }
  return String(n);
}

const ORDINAL_WORDS: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};

export function ordinalText(n: number): string {
  const words = cardinalText(n);
  return words.replace(/([a-z]+)$/, (last) => {
    if (last in ORDINAL_WORDS) return ORDINAL_WORDS[last] ?? last;
    if (last.endsWith('y')) return `${last.slice(0, -1)}ieth`;
    return `${last}th`;
  });
}

function ordinalSuffix(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A number in a list or page number format. */
export function formatNumber(n: number, format: NumFormat): string {
  switch (format) {
    case 'decimal':
      return String(n);
    case 'decimalZero':
      return n < 10 ? `0${n}` : String(n);
    case 'lowerLetter':
      return n > 0 ? letters(n) : '';
    case 'upperLetter':
      return n > 0 ? letters(n).toUpperCase() : '';
    case 'lowerRoman':
      return roman(n);
    case 'upperRoman':
      return roman(n).toUpperCase();
    case 'ordinal':
      return `${n}${ordinalSuffix(n)}`;
    case 'cardinalText':
      return capitalize(cardinalText(n));
    case 'ordinalText':
      return capitalize(ordinalText(n));
    case 'bullet':
    case 'none':
      return '';
  }
}

/**
 * Counts through a document's numbered paragraphs, in order, and gives
 * each its marker text (null for paragraphs outside lists).
 */
export class ListCounter {
  private counters = new Map<string, (number | undefined)[]>();
  private started = new Set<string>();
  /** The number the last item counted has at its own level. */
  value: number | null = null;

  constructor(private readonly numbering: Numbering) {}

  next(ref: NumRef | null | undefined): string | null {
    this.value = null;
    if (!ref) return null;
    const num = this.numbering.nums[ref.numId];
    const abstract = num ? this.numbering.abstracts[num.abstractId] : undefined;
    const lvl = abstract?.levels[ref.level];
    if (!num || !abstract || !lvl) return null;
    let counts = this.counters.get(abstract.id);
    if (!counts) {
      counts = [];
      this.counters.set(abstract.id, counts);
    }
    if (num.starts && !this.started.has(num.id)) {
      this.started.add(num.id);
      for (const [index, start] of Object.entries(num.starts)) {
        const at = Number(index);
        counts[at] = start - 1;
        counts.fill(undefined, at + 1);
      }
    }
    this.value = (counts[ref.level] ?? lvl.start - 1) + 1;
    counts[ref.level] = this.value;
    counts.fill(undefined, ref.level + 1);
    if (lvl.format === 'bullet') return lvl.text;
    return lvl.text.replace(/%([1-9])/g, (_, digit: string) => {
      const at = Number(digit) - 1;
      const other = abstract.levels[at];
      if (!other) return '';
      const value = counts[at] ?? other.start;
      // Legal numbering shows the levels above in Arabic; the level's own
      // number keeps its format, so Section 1.01 keeps its zero.
      const arabic = lvl.legal && at !== ref.level && other.format !== 'none';
      const format = arabic ? 'decimal' : other.format;
      return formatNumber(value, format);
    });
  }
}
