import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createAutoFilter } from '../../shared/model/filter';
import { createSheet, type Sheet } from '../../shared/model/sheet';
import { createStyleTable, patchStyle } from '../../shared/model/styles';
import { DEFAULT_TABLE_STYLE } from '../../shared/model/table';
import type { CellValue } from '../../shared/model/values';

import {
  MULTIPLE_SELECTIONS_MESSAGE,
  NO_RANGE_MESSAGE,
  currentRegion,
  guessHeader,
  sortTarget,
} from './region';

function sheetOf(rows: CellValue[][], top = 0, left = 0): Sheet {
  const sheet = createSheet(1, 'Sheet1');
  rows.forEach((values, r) =>
    values.forEach((value, c) => {
      if (value !== null) putCell(sheet, top + r, left + c, { value });
    }),
  );
  return sheet;
}

const cell = (row: number, col: number) => ({ top: row, left: col, bottom: row, right: col });

describe('currentRegion', () => {
  it('grows to the block bounded by blank rows and columns', () => {
    const sheet = sheetOf(
      [
        ['Name', 'Score', null, 'x'],
        ['Ann', 1, null, null],
        ['Bob', null, null, null],
        [null, null, null, null],
        ['far', null, null, null],
      ],
      1,
      1,
    );
    expect(currentRegion(sheet, cell(2, 2))).toEqual({ top: 1, left: 1, bottom: 3, right: 2 });
  });

  it('joins cells touching only at a corner', () => {
    const sheet = sheetOf([
      [1, null],
      [null, 2],
    ]);
    expect(currentRegion(sheet, cell(0, 0))).toEqual({ top: 0, left: 0, bottom: 1, right: 1 });
  });

  it('starts from an empty cell beside data', () => {
    const sheet = sheetOf([[1, 2]]);
    expect(currentRegion(sheet, cell(1, 2))).toEqual({ top: 0, left: 0, bottom: 1, right: 2 });
  });
});

describe('sortTarget', () => {
  const styles = createStyleTable();
  const data = (): Sheet =>
    sheetOf([
      ['Name', 'Score', 'Team'],
      ['Ann', 3, 'Red'],
      ['Bob', 1, 'Blue'],
    ]);

  it('takes the current region around one cell, guessing the header', () => {
    expect(sortTarget(data(), [cell(1, 1)], styles)).toEqual({
      range: { top: 0, left: 0, bottom: 2, right: 2 },
      header: true,
    });
  });

  it('refuses an empty cell away from data and several ranges', () => {
    expect(sortTarget(data(), [cell(10, 10)], styles)).toEqual({ error: NO_RANGE_MESSAGE });
    expect(sortTarget(data(), [cell(0, 0), cell(2, 2)], styles)).toEqual({
      error: MULTIPLE_SELECTIONS_MESSAGE,
    });
  });

  it('warns when a selected column has data beside it', () => {
    const target = sortTarget(data(), [{ top: 0, left: 1, bottom: 2, right: 1 }], styles);
    expect(target).toMatchObject({
      range: { top: 0, left: 1, bottom: 2, right: 1 },
      expanded: { top: 0, left: 0, bottom: 2, right: 2 },
    });
  });

  it('trims a whole-column selection to the used cells', () => {
    const target = sortTarget(data(), [{ top: 0, left: 0, bottom: 1048575, right: 2 }], styles);
    expect(target).toEqual({ range: { top: 0, left: 0, bottom: 2, right: 2 }, header: true });
  });

  it('sorts a table without its total row, and an AutoFilter range', () => {
    const sheet = data();
    sheet.tables = [
      {
        id: 1,
        name: 'Table1',
        range: { top: 0, left: 0, bottom: 3, right: 2 },
        headerRow: true,
        totalsRow: true,
        columns: [],
        style: { ...DEFAULT_TABLE_STYLE },
      },
    ];
    expect(sortTarget(sheet, [cell(1, 1)], styles)).toMatchObject({
      range: { top: 0, left: 0, bottom: 2, right: 2 },
      header: true,
      owner: { kind: 'table' },
    });
    sheet.tables = [];
    sheet.autoFilter = createAutoFilter({ top: 0, left: 0, bottom: 2, right: 2 });
    expect(sortTarget(sheet, [cell(2, 0)], styles)).toEqual({
      range: { top: 0, left: 0, bottom: 2, right: 2 },
      header: true,
      owner: { kind: 'autoFilter' },
    });
  });
});

describe('guessHeader', () => {
  it('sees text over numbers as a header', () => {
    const sheet = sheetOf([
      ['Score', 'Name'],
      [1, 'Ann'],
    ]);
    expect(guessHeader(sheet, { top: 0, left: 0, bottom: 1, right: 1 }, createStyleTable())).toBe(
      true,
    );
  });

  it('sees text over text as data unless it is formatted apart', () => {
    const styles = createStyleTable();
    const sheet = sheetOf([['Name'], ['Ann'], ['Bob']]);
    const range = { top: 0, left: 0, bottom: 2, right: 0 };
    expect(guessHeader(sheet, range, styles)).toBe(false);
    putCell(sheet, 0, 0, { value: 'Name', style: patchStyle(styles, 0, { bold: true }) });
    expect(guessHeader(sheet, range, styles)).toBe(true);
  });

  it('reads the first column when sorting left to right', () => {
    const sheet = sheetOf([
      ['Q1', 4, 5],
      ['Q2', 6, 7],
    ]);
    const range = { top: 0, left: 0, bottom: 1, right: 2 };
    expect(guessHeader(sheet, range, createStyleTable(), true)).toBe(true);
    expect(guessHeader(sheet, range, createStyleTable())).toBe(false);
  });
});
