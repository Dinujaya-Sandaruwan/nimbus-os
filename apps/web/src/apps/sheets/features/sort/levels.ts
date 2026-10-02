import type { DateSystem } from '../../shared/format/dates';
import { formatKind } from '../../shared/format/formatCode';
import { formatValue } from '../../shared/format/numberFormat';
import { columnName, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { createSortState, type SortOn, type SortState } from '../../shared/model/sort';
import type { Color, StyleTable } from '../../shared/model/styles';

import { cellStyle } from './colors';
import { dataRange } from './quickSort';

/**
 * What the Sort dialog edits: the keys it offers in its Column (or Row)
 * box, and its levels, which become a `SortState` on OK.
 */

/** What a key holds, which names its Order choices (A to Z, Smallest to Largest, Oldest to Newest). */
export type KeyKind = 'text' | 'number' | 'date';

/** A column (or row, sorting left to right) the dialog can sort by. */
export interface SortKey {
  /** The sheet column (or row) index. */
  line: number;
  /** Its header's text, else `Column B` (or `Row 3`). */
  name: string;
  kind: KeyKind;
}

/** Excel's message when a level has no column (or row) chosen. */
export const NO_KEY_MESSAGE = 'All sort criteria must have a column or row specified.';

/** Excel's message when two levels sort the same column by value. */
export function duplicateMessage(name: string): string {
  return `${name} is being sorted by values more than once. Delete the duplicate sort condition and try again.`;
}

/**
 * The keys the dialog offers for `range` (header included): its columns,
 * or its rows when `byColumns`, named by the header when there is one.
 * A key whose data is all numbers is a number key, or a date key when
 * its first number is formatted as a date; any other is a text key.
 */
export function sortKeys(
  sheet: Sheet,
  range: RangeRef,
  header: boolean,
  byColumns: boolean,
  options: { styles: StyleTable; dateSystem?: DateSystem },
): SortKey[] {
  const data = dataRange({ range, header }, byColumns);
  const keys: SortKey[] = [];
  const [first, last] = byColumns ? [range.top, range.bottom] : [range.left, range.right];
  for (let line = first; line <= last; line++) {
    const at = (cross: number): [number, number] => (byColumns ? [line, cross] : [cross, line]);
    const fallback = byColumns ? `Row ${line + 1}` : `Column ${columnName(line)}`;
    let name = fallback;
    if (header) {
      const [row, col] = byColumns ? [line, range.left] : [range.top, line];
      const value = getCell(sheet, row, col)?.value ?? null;
      const { numFmt } = cellStyle(sheet, row, col, options.styles);
      const text =
        value === null ? '' : formatValue(value, numFmt, { dateSystem: options.dateSystem }).text;
      if (text.trim()) name = text;
    }
    let kind: KeyKind | undefined;
    const [from, to] = byColumns ? [data.left, data.right] : [data.top, data.bottom];
    for (let cross = from; cross <= to && kind !== 'text'; cross++) {
      const value = getCell(sheet, ...at(cross))?.value ?? null;
      if (value === null) continue;
      if (typeof value !== 'number') kind = 'text';
      else if (!kind) {
        const { numFmt } = cellStyle(sheet, ...at(cross), options.styles);
        kind = formatKind(numFmt) === 'date' ? 'date' : 'number';
      }
    }
    keys.push({ line, name, kind: kind ?? 'text' });
  }
  return keys;
}

/** The Order choices for a key, ascending then descending. */
export function orderLabels(kind: KeyKind): [string, string] {
  if (kind === 'number') return ['Smallest to Largest', 'Largest to Smallest'];
  if (kind === 'date') return ['Oldest to Newest', 'Newest to Oldest'];
  return ['A to Z', 'Z to A'];
}

/** A level as the dialog edits it. */
export interface LevelDraft {
  /** The key's sheet column (or row); null until one is chosen. */
  line: number | null;
  sortOn: SortOn;
  /** Descending order, or On Bottom for a colour or icon. */
  descending: boolean;
  /** For colours: the colour chosen; null is No Cell Color or Automatic. */
  color?: Color | null;
  iconSet?: string;
  iconId?: number;
  customList?: string[];
}

/** A new level: no key yet, Cell Values, A to Z. */
export function blankLevel(): LevelDraft {
  return { line: null, sortOn: 'value', descending: false };
}

/**
 * The levels to open the dialog on: those of `state` when it sorted the
 * same data, else one blank level.
 */
export function levelsFromState(state: SortState | undefined, data: RangeRef): LevelDraft[] {
  const same =
    state &&
    state.conditions.length > 0 &&
    state.range.top === data.top &&
    state.range.left === data.left &&
    state.range.bottom === data.bottom &&
    state.range.right === data.right;
  if (!same) return [blankLevel()];
  return state.conditions.map((condition) => {
    const level: LevelDraft = {
      line: state.byColumns ? condition.ref.top : condition.ref.left,
      sortOn: condition.sortBy,
      descending: condition.descending,
    };
    if (condition.color !== undefined) level.color = condition.color;
    if (condition.iconSet !== undefined) level.iconSet = condition.iconSet;
    if (condition.iconId !== undefined) level.iconId = condition.iconId;
    if (condition.customList) level.customList = [...condition.customList];
    return level;
  });
}

/**
 * What OK would refuse: a level with no key, or a key sorted by value
 * twice. Undefined when the levels can sort.
 */
export function checkLevels(
  levels: readonly LevelDraft[],
  keys: readonly SortKey[],
): string | undefined {
  if (levels.some((level) => level.line === null)) return NO_KEY_MESSAGE;
  const seen = new Set<number>();
  for (const level of levels) {
    if (level.sortOn !== 'value' || level.line === null) continue;
    if (seen.has(level.line)) {
      const name = keys.find((key) => key.line === level.line)?.name ?? '';
      return duplicateMessage(name);
    }
    seen.add(level.line);
  }
  return undefined;
}

/** The sort the levels make of `range` (header included). Every level must have a key. */
export function stateFromLevels(
  levels: readonly LevelDraft[],
  range: RangeRef,
  options: { header: boolean; byColumns: boolean; caseSensitive: boolean },
): SortState {
  const data = dataRange({ range, header: options.header }, options.byColumns);
  const state = createSortState(
    data,
    levels.map((level) => {
      const line = level.line ?? 0;
      const ref = options.byColumns
        ? { top: line, left: data.left, bottom: line, right: data.right }
        : { top: data.top, left: line, bottom: data.bottom, right: line };
      const { sortOn: sortBy, descending, color, iconSet, iconId, customList } = level;
      return {
        ref,
        descending,
        sortBy,
        ...(sortBy === 'cellColor' || sortBy === 'fontColor' ? { color: color ?? null } : {}),
        ...(sortBy === 'icon' && iconSet !== undefined ? { iconSet } : {}),
        ...(sortBy === 'icon' && iconId !== undefined ? { iconId } : {}),
        ...(sortBy === 'value' && customList ? { customList: [...customList] } : {}),
      };
    }),
  );
  state.byColumns = options.byColumns;
  state.caseSensitive = options.caseSensitive;
  return state;
}
