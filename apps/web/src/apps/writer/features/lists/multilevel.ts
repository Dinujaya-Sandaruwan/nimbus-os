import type { Command } from 'prosemirror-state';

import { applyList, applyStyleList, sameLevel } from '../../shared/editor/lists';
import {
  addList,
  emptyNumbering,
  headingLevels,
  LEVELS,
  ListCounter,
  outlineLevels,
} from '../../shared/model/numbering';
import type { NumFormat, NumLevel } from '../../shared/model/types';

/**
 * The Multilevel List library: whole lists, all nine levels at once. The
 * heading lists bind their levels to Heading 1 to Heading 9, so every
 * heading in the document is numbered by them.
 */
export interface MultilevelChoice {
  id: string;
  label: string;
  levels: NumLevel[];
}

type Pattern = (index: number) => [NumFormat, string];

const CYCLE: NumFormat[] = ['decimal', 'lowerLetter', 'lowerRoman'];

/** Levels stepping in by 18pt, each marker hanging 18pt before its text. */
function stepped(pattern: Pattern, extra: (index: number) => Partial<NumLevel> = () => ({})) {
  return Array.from({ length: LEVELS }, (_, i): NumLevel => {
    const [format, text] = pattern(i);
    return {
      format,
      text,
      start: 1,
      align: 'left',
      indent: 18 * (i + 1),
      hanging: 18,
      suffix: 'tab',
      ...extra(i),
    };
  });
}

/**
 * Levels bound to the heading styles, starting at the margin. The text
 * follows its number after a space: a tab would leave no gap, since a
 * marker is only as wide as its level hangs.
 */
function headed(pattern: Pattern, extra: (index: number) => Partial<NumLevel> = () => ({})) {
  return stepped(pattern, (i) => ({
    indent: 0,
    hanging: 0,
    suffix: 'space',
    style: `Heading${i + 1}`,
    ...extra(i),
  }));
}

const cycled = (i: number): NumFormat => CYCLE[i % CYCLE.length] ?? 'decimal';

/** 1) a) i), then (1) (a) (i), then 1. a. i. */
const parenthesis = stepped((i) => {
  const n = `%${i + 1}`;
  return [cycled(i), i < 3 ? `${n})` : i < 6 ? `(${n})` : `${n}.`];
});

const BULLETS = ['➢', '▪', '•'];

const bullets = stepped((i) => ['bullet', BULLETS[i % BULLETS.length] ?? '•']);

const ARTICLE: [NumFormat, string][] = [
  ['upperRoman', 'Article %1.'],
  ['decimalZero', 'Section %1.%2'],
  ['lowerLetter', '(%3)'],
  ['lowerRoman', '(%4)'],
  ['decimal', '%5)'],
  ['lowerLetter', '%6)'],
  ['lowerRoman', '%7)'],
  ['lowerLetter', '%8.'],
  ['lowerRoman', '%9.'],
];

// Section 1.01 counts its article in Arabic numbers.
const article = headed(
  (i) => ARTICLE[i] ?? ['decimal', `%${i + 1}.`],
  (i) => (i === 1 ? { legal: true } : {}),
);

const OUTLINE: [NumFormat, string][] = [
  ['upperRoman', '%1.'],
  ['upperLetter', '%2.'],
  ['decimal', '%3.'],
  ['lowerLetter', '%4)'],
  ['decimal', '(%5)'],
  ['lowerLetter', '(%6)'],
  ['lowerRoman', '(%7)'],
  ['lowerLetter', '(%8)'],
  ['lowerRoman', '(%9)'],
];

const outline = headed((i) => OUTLINE[i] ?? ['decimal', `%${i + 1}.`]);

// Only chapters are numbered; the headings below them are not.
const chapter = headed(
  (i) => (i === 0 ? ['decimal', 'Chapter %1'] : ['none', '']),
  (i) => (i === 0 ? {} : { suffix: 'nothing' }),
);

export const MULTILEVEL_LIBRARY: MultilevelChoice[] = [
  { id: 'parenthesis', label: '1) a) i)', levels: parenthesis },
  { id: 'outline', label: '1. 1.1. 1.1.1.', levels: outlineLevels() },
  { id: 'bullets', label: 'Bullets ➢ ▪ •', levels: bullets },
  { id: 'article', label: 'Article I. Section 1.01 (a)', levels: article },
  { id: 'headings', label: '1 Heading 1, 1.1 Heading 2, 1.1.1 Heading 3', levels: headingLevels() },
  { id: 'outlineHeadings', label: 'I. Heading 1, A. Heading 2, 1. Heading 3', levels: outline },
  { id: 'chapter', label: 'Chapter 1 Heading 1', levels: chapter },
];

/** The marker level `index` draws for its first item under the first of each level above. */
export function levelText(levels: NumLevel[], index: number): string {
  const { numbering, numId } = addList(emptyNumbering(), levels);
  const counter = new ListCounter(numbering);
  let text = '';
  for (let level = 0; level <= index; level++) text = counter.next({ numId, level }) ?? '';
  return text;
}

/** Whether a list's levels draw the same markers as `levels`, level by level. */
export function sameList(a: NumLevel[], b: NumLevel[]): boolean {
  return a.length === b.length && a.every((level, i) => sameLevel(level, b[i]));
}

/** Whether a list numbers paragraph styles rather than the selection. */
export const isStyleList = (levels: NumLevel[]): boolean =>
  levels.some((level) => level.style !== undefined);

/**
 * Applies a library list. A heading list starts over and numbers every
 * heading; another list restyles, at all its levels, the list the
 * selection is in, or puts the selection in a new one.
 */
export function multilevelCommand(levels: NumLevel[], inList: boolean): Command {
  if (isStyleList(levels)) return applyStyleList(levels);
  return inList ? applyList(levels, true) : applyList(levels);
}
