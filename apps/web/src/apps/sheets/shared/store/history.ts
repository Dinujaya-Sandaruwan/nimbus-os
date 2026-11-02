import type { CellInput } from '../engine/engine';
import type { RangeRef } from '../model/address';
import { forEachCellIn, getCell, type Cell } from '../model/cells';
import { restoreStyleAt } from '../model/styleAt';
import { nameIn, type Workbook } from '../model/workbook';

import type { Selection } from './selection';
import { cloneWorkbook } from './snapshot';
import { enterText, patchStyles, sheetOf, type SheetPatch, type Step, type Tx } from './tx';

/**
 * Undo and redo. A transaction's Tx records, before each change, how to
 * take it back; the steps of one transaction are one entry, undone
 * together, as typing into a cell or pasting a range is one Undo in Excel.
 *
 * Most steps are inverse edits (the cell's old contents, the column's old
 * width). Changes that reshape the workbook (inserting rows, deleting a
 * sheet) instead keep copies of the workbook from before and after, and
 * undoing one replaces the engine with a new one built from the copy:
 * every later step finds the engine through the store, never holding one.
 */

/** Where the window was before or after an entry, to go back to. */
export interface Mark {
  sheetId: number;
  selection: Selection;
  version: number;
}

export interface HistoryEntry {
  label: string;
  steps: Step[];
  before: Mark;
  after: Mark;
}

/** Excel keeps the last 100 actions. */
export const HISTORY_LIMIT = 100;

export class History {
  private done: HistoryEntry[] = [];
  private undone: HistoryEntry[] = [];

  push(entry: HistoryEntry): void {
    this.done.push(entry);
    if (this.done.length > HISTORY_LIMIT) this.done.shift();
    this.undone = [];
  }

  /** The entry to undo next, moved to the redo list. */
  undo(): HistoryEntry | undefined {
    const entry = this.done.pop();
    if (entry) this.undone.push(entry);
    return entry;
  }

  redo(): HistoryEntry | undefined {
    const entry = this.undone.pop();
    if (entry) this.done.push(entry);
    return entry;
  }

  /** What Undo would take back, latest first, for its tip and list. */
  get undoLabels(): string[] {
    return this.done.map((entry) => entry.label).reverse();
  }

  get redoLabels(): string[] {
    return this.undone.map((entry) => entry.label).reverse();
  }
}

/** Takes back an entry's steps, last first. */
export function undoSteps(steps: readonly Step[]): void {
  for (let i = steps.length - 1; i >= 0; i--) steps[i]?.undo();
}

export function redoSteps(steps: readonly Step[]): void {
  for (const step of steps) step.redo();
}

/** What a cell holds as it would be typed back in: a spilled value is nothing of its own. */
function inputOf(cell: Cell | undefined): CellInput {
  if (!cell || cell.spillFrom) return null;
  return cell.formula === undefined ? cell.value : { formula: cell.formula };
}

export interface RecordContext {
  /** Replaces the workbook (and the engine around it), as undoing a structural change does. */
  replace: (workbook: Workbook) => void;
}

/**
 * A Tx that makes its changes through `raw` and gives `push` a step for
 * each, saying how to undo and redo it.
 */
export function recordingTx(raw: Tx, context: RecordContext, push: (step: Step) => void): Tx {
  const sheet = (sheetId: number) => sheetOf(raw.workbook, sheetId);

  const tx: Tx = {
    get engine() {
      return raw.engine;
    },
    get workbook() {
      return raw.workbook;
    },
    setCell(sheetId, row, col, input) {
      const before = inputOf(getCell(sheet(sheetId), row, col));
      push({
        undo: () => raw.setCell(sheetId, row, col, before),
        redo: () => raw.setCell(sheetId, row, col, input),
      });
      raw.setCell(sheetId, row, col, input);
    },
    enter: (sheetId, row, col, text) => enterText(tx, sheetId, row, col, text),
    clearContents(sheetId, ranges) {
      const before: [number, number, CellInput][] = [];
      for (const range of ranges)
        forEachCellIn(sheet(sheetId), range, (cell, row, col) => {
          const input = inputOf(cell);
          if (input !== null) before.push([row, col, input]);
        });
      const copy = ranges.map((range) => ({ ...range }));
      push({
        undo: () => {
          for (const [row, col, input] of before) raw.setCell(sheetId, row, col, input);
        },
        redo: () => raw.clearContents(sheetId, copy),
      });
      raw.clearContents(sheetId, copy);
    },
    setStyleId(sheetId, row, col, id) {
      const before = getCell(sheet(sheetId), row, col)?.style;
      push({
        undo: () => {
          restoreStyleAt(sheet(sheetId), row, col, before);
          raw.touch(sheetId, [row]);
        },
        redo: () => raw.setStyleId(sheetId, row, col, id),
      });
      raw.setStyleId(sheetId, row, col, id);
    },
    setColStyle(sheetId, col, id) {
      const before = sheet(sheetId).colStyles.get(col) ?? null;
      push({
        undo: () => raw.setColStyle(sheetId, col, before),
        redo: () => raw.setColStyle(sheetId, col, id),
      });
      raw.setColStyle(sheetId, col, id);
    },
    setRowStyle(sheetId, row, id) {
      const before = sheet(sheetId).rowStyles.get(row) ?? null;
      push({
        undo: () => raw.setRowStyle(sheetId, row, before),
        redo: () => raw.setRowStyle(sheetId, row, id),
      });
      raw.setRowStyle(sheetId, row, id);
    },
    patchStyle: (sheetId, ranges, patch) => patchStyles(tx, sheetId, ranges, patch),
    setColWidth(sheetId, col, width) {
      const before = sheet(sheetId).colWidths.get(col) ?? null;
      push({
        undo: () => raw.setColWidth(sheetId, col, before),
        redo: () => raw.setColWidth(sheetId, col, width),
      });
      raw.setColWidth(sheetId, col, width);
    },
    setRowHeight(sheetId, row, height) {
      const before = sheet(sheetId).rowHeights.get(row) ?? null;
      push({
        undo: () => raw.setRowHeight(sheetId, row, before),
        redo: () => raw.setRowHeight(sheetId, row, height),
      });
      raw.setRowHeight(sheetId, row, height);
    },
    setHidden(sheetId, axis, indices, hidden) {
      const target = sheet(sheetId);
      const set = axis === 'rows' ? target.hiddenRows : target.hiddenCols;
      const changed = [...indices].filter((index) => set.has(index) !== hidden);
      push({
        undo: () => raw.setHidden(sheetId, axis, changed, !hidden),
        redo: () => raw.setHidden(sheetId, axis, changed, hidden),
      });
      raw.setHidden(sheetId, axis, changed, hidden);
    },
    setMerges(sheetId, merges) {
      const before: RangeRef[] = sheet(sheetId).merges.map((merge) => ({ ...merge }));
      const after = merges.map((merge) => ({ ...merge }));
      push({
        undo: () => raw.setMerges(sheetId, before),
        redo: () => raw.setMerges(sheetId, after),
      });
      raw.setMerges(sheetId, after);
    },
    defineName(definition) {
      const found = nameIn(raw.workbook, definition.name, definition.scope);
      const before = found && { ...found };
      const after = { ...definition };
      push({
        undo: () => (before ? raw.defineName(before) : raw.deleteName(after.name, after.scope)),
        redo: () => raw.defineName(after),
      });
      raw.defineName(after);
    },
    deleteName(name, scope) {
      const found = nameIn(raw.workbook, name, scope);
      const before = found && { ...found };
      if (!before) return;
      push({
        undo: () => raw.defineName(before),
        redo: () => raw.deleteName(name, scope),
      });
      raw.deleteName(name, scope);
    },
    updateSheet(sheetId, patch) {
      const target = sheet(sheetId);
      const before: SheetPatch = {};
      for (const key of Object.keys(patch) as (keyof SheetPatch)[])
        Object.assign(before, { [key]: structuredClone(target[key]) });
      const after = structuredClone(patch);
      push({
        undo: () => raw.updateSheet(sheetId, structuredClone(before)),
        redo: () => raw.updateSheet(sheetId, structuredClone(after)),
      });
      raw.updateSheet(sheetId, patch);
    },
    structure(change) {
      const before = cloneWorkbook(raw.workbook);
      const result = raw.structure(change);
      const after = cloneWorkbook(raw.workbook);
      push({
        undo: () => context.replace(cloneWorkbook(before)),
        redo: () => context.replace(cloneWorkbook(after)),
      });
      return result;
    },
    touch: (sheetId, rows) => raw.touch(sheetId, rows),
    record: push,
  };
  return tx;
}
