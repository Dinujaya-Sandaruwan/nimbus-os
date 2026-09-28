import type { Command } from 'prosemirror-state';

import {
  applyList,
  listKind,
  sameLevel,
  selectionList,
  type ListKind,
  type SelectionList,
} from '../../shared/editor/lists';
import { bulletLevels, formatNumber, LEVELS, numberLevels } from '../../shared/model/numbering';
import type { NumFormat, NumLevel, Numbering, RunProps } from '../../shared/model/types';

/**
 * The Bullet Library and Numbering Library: the markers the Bullets and
 * Numbering buttons offer. Each choice is written as a first level and
 * moved to whichever level it is applied at.
 */
export interface ListChoice {
  id: string;
  label: string;
  level: NumLevel;
}

export function firstOf(levels: NumLevel[]): NumLevel {
  const [first] = levels;
  if (!first) throw new Error('A list has levels');
  return first;
}

function bullet(id: string, label: string, text: string, run: RunProps = {}): ListChoice {
  return { id, label, level: firstOf(bulletLevels([[text, run]])) };
}

function number(id: string, label: string, format: NumFormat, punctuation: string): ListChoice {
  return { id, label, level: firstOf(numberLevels(format, punctuation)) };
}

export const BULLET_LIBRARY: ListChoice[] = [
  bullet('disc', 'Filled Round Bullet', '•'),
  bullet('circle', 'Hollow Round Bullet', 'o', { font: 'Courier New' }),
  bullet('square', 'Filled Square Bullet', '▪'),
  bullet('diamond', 'Four Diamonds Bullet', '❖'),
  bullet('arrow', 'Arrow Bullet', '➢'),
  bullet('check', 'Check Mark Bullet', '✓'),
];

export const NUMBER_LIBRARY: ListChoice[] = [
  number('decimal', 'Number Alignment: Left, 1. 2. 3.', 'decimal', '.'),
  number('decimalParen', 'Number Alignment: Left, 1) 2) 3)', 'decimal', ')'),
  number('upperRoman', 'Number Alignment: Right, I. II. III.', 'upperRoman', '.'),
  number('upperLetter', 'Number Alignment: Left, A. B. C.', 'upperLetter', '.'),
  number('lowerLetterParen', 'Number Alignment: Left, a) b) c)', 'lowerLetter', ')'),
  number('lowerLetter', 'Number Alignment: Left, a. b. c.', 'lowerLetter', '.'),
  number('lowerRoman', 'Number Alignment: Right, i. ii. iii.', 'lowerRoman', '.'),
];

export const LIBRARIES: Record<ListKind, ListChoice[]> = {
  bullet: BULLET_LIBRARY,
  number: NUMBER_LIBRARY,
};

const defaults = (kind: ListKind) => (kind === 'bullet' ? bulletLevels() : numberLevels());

/** A first-level marker moved to level `index`: its indent, and its own number. */
export function levelAt(first: NumLevel, index: number): NumLevel {
  const { run: _run, ...base } = defaults(listKind(first))[index] ?? first;
  return {
    ...base,
    format: first.format,
    text: first.text.replace(/%1/g, `%${index + 1}`),
    align: first.align,
    hanging: first.hanging,
    suffix: first.suffix,
    ...(first.run && { run: first.run }),
  };
}

/**
 * The levels to put the selection in a list with. A new list draws the
 * choice at its first level and Word's usual markers below; a list the
 * selection is already in takes the choice at the levels it is used at.
 */
export function choiceLevels(first: NumLevel, inList: boolean): NumLevel[] {
  if (inList) return Array.from({ length: LEVELS }, (_, i) => levelAt(first, i));
  const levels = defaults(listKind(first));
  levels[0] = levelAt(first, 0);
  return levels;
}

/** The selection's level as a first level, to find it in a library or start from it. */
export function currentFirst(current: SelectionList | null): NumLevel | undefined {
  const index = current?.level ?? null;
  const level = index === null ? undefined : current?.levels[index];
  return level && { ...level, text: level.text.replaceAll(`%${(index ?? 0) + 1}`, '%1') };
}

/**
 * Puts the selection in a list drawn with `first`, as picking it from a
 * library does. A list of the same kind is restyled and keeps its levels;
 * one of the other kind becomes a list of this one.
 */
export function choiceCommand(first: NumLevel): Command {
  return (state, dispatch, view) => {
    const current = selectionList(state);
    const at = current?.levels[current.level ?? 0];
    const restyle = !!at && listKind(at) === listKind(first);
    return applyList(choiceLevels(first, restyle), !!at && !restyle)(state, dispatch, view);
  };
}

/**
 * The markers the document's lists already use, as first levels, for the
 * libraries' Document Bullets and Document Numbering Formats. Levels that
 * count other levels too (1.1.) are left for Multilevel List.
 */
export function documentChoices(numbering: Numbering, kind: ListKind): NumLevel[] {
  const out: NumLevel[] = [];
  const library = LIBRARIES[kind].map((choice) => choice.level);
  for (const abstract of Object.values(numbering.abstracts)) {
    abstract.levels.forEach((level, index) => {
      if (listKind(level) !== kind || level.format === 'none') return;
      const placeholders = level.text.match(/%[1-9]/g) ?? [];
      if (placeholders.some((placeholder) => placeholder !== `%${index + 1}`)) return;
      const first: NumLevel = {
        ...level,
        text: level.text.replaceAll(`%${index + 1}`, '%1'),
        indent: 36,
        start: 1,
      };
      if (![...library, ...out].some((seen) => sameLevel(seen, first))) out.push(first);
    });
  }
  return out;
}

/** The marker a level draws for its `n`th item, as the library tiles show it. */
export function markerText(level: NumLevel, n = 1): string {
  if (level.format === 'bullet') return level.text;
  return level.text.replace(/%[1-9]/g, formatNumber(n, level.format));
}
