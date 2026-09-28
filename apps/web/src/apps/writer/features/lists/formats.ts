import type { NumFormat, NumLevel } from '../../shared/model/types';

/**
 * What the Define New Number Format and Define New Bullet dialogs read
 * and write: a first level, as the list libraries hold them.
 */

/** The dialogs' names in the store. */
export const NUMBER_FORMAT_DIALOG = 'numberFormat';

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

/** The first level the Define New Number Format choices make from `base`. */
export function numberFormatLevel(base: NumLevel, choice: NumberFormat): NumLevel {
  return {
    ...base,
    format: choice.format,
    text: `${literal(choice.before)}%1${literal(choice.after)}`,
    align: choice.align,
  };
}
