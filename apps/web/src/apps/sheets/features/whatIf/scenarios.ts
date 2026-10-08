import { forEachInRange, rangeToA1, type CellRef } from '../../shared/model/address';
import { parseRangeList } from '../../shared/model/rangeList';
import type { Sheet } from '../../shared/model/sheet';
import type { CellValue } from '../../shared/model/values';
import { MAX_CHANGING_CELLS, type Scenario } from '../../shared/model/whatIf';

/** Excel's refusals in Add Scenario and Edit Scenario. */
export const NAME_TAKEN = 'Scenario name already exists. Please choose another name.';
export const BAD_CHANGING_CELLS = 'Changing cells reference is not valid.';
export const TOO_MANY_CELLS = `Too many changing cells. A scenario can change up to ${String(MAX_CHANGING_CELLS)} cells.`;

/** A Changing cells box as the cells it names, in order, each once; else why it can't be. */
export function readChangingCells(text: string): CellRef[] | string {
  const ranges = parseRangeList(text);
  if (!ranges) return BAD_CHANGING_CELLS;
  const seen = new Set<string>();
  const cells: CellRef[] = [];
  for (const range of ranges) {
    if ((range.bottom - range.top + 1) * (range.right - range.left + 1) > MAX_CHANGING_CELLS)
      return TOO_MANY_CELLS;
    forEachInRange(range, (row, col) => {
      const key = `${String(row)},${String(col)}`;
      if (seen.has(key)) return;
      seen.add(key);
      cells.push({ row, col });
    });
    if (cells.length > MAX_CHANGING_CELLS) return TOO_MANY_CELLS;
  }
  return cells;
}

/** How Scenario Manager spells a scenario's changing cells: `$B$1,$B$2`. */
export function changingCellsText(cells: readonly CellRef[]): string {
  return cells
    .map(({ row, col }) => rangeToA1({ top: row, left: col, bottom: row, right: col }, true))
    .join(',');
}

/** A value as a scenario keeps it: the text that, typed, gives it back. */
export function scenarioText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'object') return value.error;
  return String(value);
}

/** Whether the sheet's protection keeps this scenario from showing in the list. */
export function scenarioHidden(sheet: Sheet, scenario: Scenario): boolean {
  return scenario.hidden && sheet.protection !== undefined && !sheet.protection.allow.scenarios;
}

/** Whether the sheet's protection keeps this scenario from being edited or deleted. */
export function scenarioFixed(sheet: Sheet, scenario: Scenario): boolean {
  return scenario.locked && sheet.protection !== undefined && !sheet.protection.allow.scenarios;
}

/** Excel's comment for a new scenario: `Created by Ada on 10/8/2026`. */
export function createdComment(user: string, date: Date): string {
  const day = `${String(date.getMonth() + 1)}/${String(date.getDate())}/${String(date.getFullYear())}`;
  return user ? `Created by ${user} on ${day}` : `Created on ${day}`;
}

/** And for one edited: the comment it had, with a line saying who changed it. */
export function modifiedComment(comment: string, user: string, date: Date): string {
  const day = `${String(date.getMonth() + 1)}/${String(date.getDate())}/${String(date.getFullYear())}`;
  const line = user ? `Modified by ${user} on ${day}` : `Modified on ${day}`;
  return comment ? `${comment}\n${line}` : line;
}
