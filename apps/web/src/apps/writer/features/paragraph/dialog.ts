import type { LineRule, ParaProps } from '../../shared/model/types';
import { PT_PER_INCH } from '../../shared/model/units';

/**
 * How the Paragraph dialog reads and writes line spacing and the special
 * first-line indent, which Word shows as a choice and a size.
 */

/** The Paragraph dialog's name in the store, which the app shows it by. */
export const PARAGRAPH_DIALOG = 'paragraph';

/** Word's limits: indents from -11" to 22", spacing to 1584 pt. */
export const MAX_INDENT = 22 * PT_PER_INCH;
export const MIN_INDENT = -11 * PT_PER_INCH;
export const MAX_SPACE = 1584;

export type LineKind = 'single' | 'oneHalf' | 'double' | 'atLeast' | 'exactly' | 'multiple';

export const LINE_KINDS: readonly (readonly [LineKind, string])[] = [
  ['single', 'Single'],
  ['oneHalf', '1.5 lines'],
  ['double', 'Double'],
  ['atLeast', 'At least'],
  ['exactly', 'Exactly'],
  ['multiple', 'Multiple'],
];

const NAMED: Partial<Record<number, LineKind>> = { 1: 'single', 1.5: 'oneHalf', 2: 'double' };

/** The line spacing choice a paragraph shows, or '' when the selection's differ. */
export function lineKind(para: ParaProps): LineKind | '' {
  if (para.line === undefined) return '';
  const rule = para.lineRule ?? 'auto';
  if (rule === 'atLeast') return 'atLeast';
  if (rule === 'exact') return 'exactly';
  return NAMED[para.line] ?? 'multiple';
}

/**
 * The spacing a choice sets. A size already in the right terms is kept, as
 * when going from At least to Exactly; otherwise Word starts Multiple at 3
 * lines and the others at 12 pt.
 */
export function lineFor(kind: LineKind, para: ParaProps): { line: number; lineRule: LineRule } {
  const rule = para.lineRule ?? 'auto';
  switch (kind) {
    case 'single':
      return { line: 1, lineRule: 'auto' };
    case 'oneHalf':
      return { line: 1.5, lineRule: 'auto' };
    case 'double':
      return { line: 2, lineRule: 'auto' };
    case 'multiple':
      return { line: lineKind(para) === 'multiple' ? (para.line ?? 3) : 3, lineRule: 'auto' };
    default:
      return {
        line: rule !== 'auto' && para.line !== undefined ? para.line : 12,
        lineRule: kind === 'atLeast' ? 'atLeast' : 'exact',
      };
  }
}

export type Special = 'none' | 'firstLine' | 'hanging';

export const SPECIALS: readonly (readonly [Special, string])[] = [
  ['none', '(none)'],
  ['firstLine', 'First line'],
  ['hanging', 'Hanging'],
];

/** The special indent a first-line indent shows as, or '' when the selection's differ. */
export function specialOf(first: number | undefined): Special | '' {
  if (first === undefined) return '';
  return first > 0 ? 'firstLine' : first < 0 ? 'hanging' : 'none';
}

/** Word starts a first-line or hanging indent at half an inch. */
const SPECIAL_DEFAULT = 36;

/** The first-line indent a special indent and its size set. */
export function firstFor(special: Special, by: number): number {
  if (special === 'none') return 0;
  const size = Math.abs(by) || SPECIAL_DEFAULT;
  return special === 'hanging' ? -size : size;
}

/** Outline levels as Word lists them: body text, then levels 1 to 9. */
export const OUTLINE_LEVELS: readonly (readonly [string, string])[] = [
  ['body', 'Body Text'],
  ...Array.from({ length: 9 }, (_, level) => [String(level), `Level ${level + 1}`] as const),
];
