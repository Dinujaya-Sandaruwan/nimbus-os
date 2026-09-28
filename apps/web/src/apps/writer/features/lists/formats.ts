import type { NumFormat, NumLevel } from '../../shared/model/types';

/**
 * What the Define New Number Format and Define New Bullet dialogs read
 * and write: a first level, as the list libraries hold them.
 */

/** The dialogs' names in the store. */
export const NUMBER_FORMAT_DIALOG = 'numberFormat';
export const BULLET_FORMAT_DIALOG = 'bulletFormat';

/** Word's number styles, in its order. */
export const NUMBER_STYLES: readonly (readonly [NumFormat, string])[] = [
  ['decimal', '1, 2, 3, …'],
  ['upperRoman', 'I, II, III, …'],
  ['lowerRoman', 'i, ii, iii, …'],
  ['upperLetter', 'A, B, C, …'],
  ['lowerLetter', 'a, b, c, …'],
  ['ordinal', '1st, 2nd, 3rd, …'],
  ['cardinalText', 'One, Two, Three, …'],
  ['ordinalText', 'First, Second, Third, …'],
  ['decimalZero', '01, 02, 03, …'],
];

export const ALIGNMENTS: readonly (readonly [NumLevel['align'], string])[] = [
  ['left', 'Left'],
  ['center', 'Centered'],
  ['right', 'Right'],
];

/** The text either side of a first level's number. */
export function splitFormat(text: string): { before: string; after: string } {
  const at = text.indexOf('%1');
  if (at < 0) return { before: text, after: '' };
  return { before: text.slice(0, at), after: text.slice(at + 2) };
}

/** Typed text as marker text: a `%` before a digit would count a level. */
const literal = (text: string) => text.replace(/%(?=[1-9])/g, '');

export interface NumberFormat {
  format: NumFormat;
  before: string;
  after: string;
  align: NumLevel['align'];
}

/**
 * The bullets Define New Bullet offers, standing in for the Symbol and
 * Wingdings fonts Word picks them from.
 */
export const BULLET_SYMBOLS: readonly string[] = Array.from(
  '•◦▪▫■□●○◆◇❖◊➢➤►▸→⇒⇨➔✓✔✗✘☐☑☒❑★☆✦✧♦♣♠♥–—·※☛☞❥✱◉◘',
);

/** A character's Unicode code, as the Symbol dialog shows it: `2022`. */
export const charCode = (char: string): string =>
  (char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');

/** The character a typed code names, or null when it names none that can be drawn. */
export function codeChar(code: string): string | null {
  const typed = code.trim().replace(/^(U\+|0x)/i, '');
  if (!/^[0-9a-f]{1,6}$/i.test(typed)) return null;
  const point = parseInt(typed, 16);
  const control = point < 0x20 || (point >= 0x7f && point < 0xa0);
  const surrogate = point >= 0xd800 && point <= 0xdfff;
  return control || surrogate || point > 0x10ffff ? null : String.fromCodePoint(point);
}

/**
 * The first level Define New Bullet makes from `base`. A new bullet drops
 * the font the old one was drawn in, as Courier New for `o`.
 */
export function bulletLevel(base: NumLevel, bullet: string, align: NumLevel['align']): NumLevel {
  const { font: _font, ...run } = base.run ?? {};
  return {
    ...base,
    format: 'bullet',
    text: bullet,
    align,
    run: bullet === base.text ? (base.run ?? {}) : run,
  };
}

/** The first level the Define New Number Format choices make from `base`. */
export function numberFormatLevel(base: NumLevel, choice: NumberFormat): NumLevel {
  return {
    ...base,
    format: choice.format,
    text: `${literal(choice.before)}%1${literal(choice.after)}`,
    align: choice.align,
  };
}
