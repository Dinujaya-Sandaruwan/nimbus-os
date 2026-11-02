import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import { createSheet } from '../../shared/model/sheet';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { goToSpecial, goToText, recentReferences } from './goTo';
import { cellsToRanges, specialCells, visibleParts } from './special';

const all = [{ top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 }];

function book() {
  const store = createSheetsStore();
  const state = store.getState();
  const sheet = activeSheetOf(state);
  state.transact('x', (tx) => {
    tx.enter(sheet.id, 0, 0, '1');
    tx.enter(sheet.id, 0, 1, 'a');
    tx.enter(sheet.id, 1, 0, '2');
    tx.enter(sheet.id, 1, 1, '=A2*2');
    tx.enter(sheet.id, 2, 0, '3');
    tx.enter(sheet.id, 2, 1, '=A3*2');
    tx.enter(sheet.id, 3, 2, 'TRUE');
  });
  return { store, sheet };
}

describe('Go To Special', () => {
  it('joins cells into the fewest ranges', () => {
    expect(
      cellsToRanges([
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 2, col: 1 },
      ]),
    ).toEqual([
      { top: 0, left: 0, bottom: 1, right: 1 },
      { top: 2, left: 1, bottom: 2, right: 1 },
    ]);
  });

  it('picks constants or formulas of the kinds asked for, and blanks', () => {
    const { sheet } = book();
    const at = { row: 0, col: 0 };
    expect(specialCells(sheet, 'formulas', all, at)).toEqual([
      { top: 1, left: 1, bottom: 2, right: 1 },
    ]);
    expect(
      specialCells(sheet, 'constants', all, at, {
        numbers: true,
        text: false,
        logicals: false,
        errors: false,
      }),
    ).toEqual([{ top: 0, left: 0, bottom: 2, right: 0 }]);
    expect(specialCells(sheet, 'blanks', all, at)).toEqual([
      { top: 0, left: 2, bottom: 2, right: 2 },
      { top: 3, left: 0, bottom: 3, right: 1 },
    ]);
    expect(specialCells(sheet, 'lastCell', all, at)).toEqual([
      { top: 3, left: 2, bottom: 3, right: 2 },
    ]);
  });

  it('finds row differences against the active column, formulas compared as moved', () => {
    const { sheet } = book();
    const area = [{ top: 0, left: 0, bottom: 2, right: 1 }];
    // Column B against column A: B1 'a' differs from 1; B2 and B3 differ from 2 and 3.
    expect(specialCells(sheet, 'rowDiffs', area, { row: 0, col: 0 })).toEqual([
      { top: 0, left: 1, bottom: 2, right: 1 },
    ]);
    // Rows 2 and 3 against row 2: =A3*2 is =A2*2 moved down, so only the numbers differ.
    expect(
      specialCells(sheet, 'colDiffs', [{ top: 1, left: 0, bottom: 2, right: 1 }], {
        row: 1,
        col: 1,
      }),
    ).toEqual([{ top: 2, left: 0, bottom: 2, right: 0 }]);
  });

  it('leaves hidden rows and columns out of visible cells', () => {
    const { sheet } = book();
    sheet.hiddenRows.add(1);
    sheet.hiddenCols.add(3);
    expect(visibleParts(sheet, [{ top: 0, left: 2, bottom: 2, right: 4 }])).toEqual([
      { top: 0, left: 2, bottom: 0, right: 2 },
      { top: 0, left: 4, bottom: 0, right: 4 },
      { top: 2, left: 2, bottom: 2, right: 2 },
      { top: 2, left: 4, bottom: 2, right: 4 },
    ]);
  });

  it('selects what it finds, or says there was none', () => {
    const { store } = book();
    expect(goToSpecial(store, 'formulas')).toBe(true);
    expect(store.getState().selection.ranges).toEqual([{ top: 1, left: 1, bottom: 2, right: 1 }]);
    expect(goToSpecial(store, 'array')).toBe(false);
  });
});

describe('Go To', () => {
  it('goes to a reference and remembers where it came from', () => {
    const { store } = book();
    expect(goToText(store, 'C4')).toBe(true);
    expect(store.getState().selection.active).toEqual({ row: 3, col: 2 });
    expect(recentReferences(store)).toEqual(['Sheet1!$A$1']);
    expect(goToText(store, 'nowhere')).toBe(false);
  });

  it('finds the cells with notes, conditional formats and validation', () => {
    const sheet = createSheet(1, 'Sheet1');
    const whole = [{ top: 0, left: 0, bottom: 99, right: 99 }];
    const at = { row: 0, col: 0 };
    sheet.notes = [{ row: 2, col: 3, author: 'A', text: 'B' }];
    const range = { top: 1, left: 1, bottom: 4, right: 1 };
    sheet.conditionalFormats = [
      { type: 'expression', formula: 'TRUE', ranges: [range], stopIfTrue: false },
      { type: 'expression', formula: 'FALSE', ranges: [range], stopIfTrue: false },
    ];
    sheet.validations = [{ ranges: [range] } as never];
    expect(specialCells(sheet, 'notes', whole, at)).toEqual([
      { top: 2, left: 3, bottom: 2, right: 3 },
    ]);
    expect(specialCells(sheet, 'conditionalFormats', whole, at)).toEqual([range]);
    expect(
      specialCells(sheet, 'validation', [{ top: 3, left: 0, bottom: 9, right: 9 }], at),
    ).toEqual([{ top: 3, left: 1, bottom: 4, right: 1 }]);
    expect(specialCells(createSheet(2, 'Empty'), 'notes', whole, at)).toEqual([]);
  });
});
