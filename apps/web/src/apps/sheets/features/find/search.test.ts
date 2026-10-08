import { describe, expect, it } from 'vitest';

import { insertSheet } from '../../shared/store/sheetOps';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  DEFAULT_FIND,
  findAll,
  matcher,
  nextMatch,
  replacedText,
  type FindOptions,
} from './search';

const options = (patch: Partial<FindOptions>): FindOptions => ({ ...DEFAULT_FIND, ...patch });

function book() {
  const store = createSheetsStore();
  const state = store.getState();
  const sheet = activeSheetOf(state);
  state.transact('x', (tx) => {
    tx.setCell(sheet.id, 0, 0, 'Apple pie');
    tx.setCell(sheet.id, 0, 2, 'apple');
    tx.setCell(sheet.id, 1, 0, 0.5);
    tx.enter(sheet.id, 2, 1, '=SUM(A2,1)');
  });
  return { store, sheet };
}

describe('Find', () => {
  it("reads Excel's wildcards, with ~ taking them literally", () => {
    expect(matcher(options({ what: 'a*e' })).test('Apple')).toBe(true);
    expect(matcher(options({ what: 'a?p' })).test('xapp')).toBe(true);
    expect(matcher(options({ what: '~*' })).test('abc')).toBe(false);
    expect(matcher(options({ what: '~*' })).test('a*c')).toBe(true);
    expect(matcher(options({ what: '(1+1)' })).test('=(1+1)')).toBe(true);
    expect(matcher(options({ what: 'apple', matchCase: true })).test('Apple')).toBe(false);
    expect(matcher(options({ what: 'apple', entireCell: true })).test('Apple pie')).toBe(false);
  });

  it('looks in formulas or in what cells show, by rows or by columns', () => {
    const { store, sheet } = book();
    const workbook = store.getState().engine.workbook;
    const cells = (patch: Partial<FindOptions>) =>
      findAll(workbook, sheet.id, options(patch)).map(({ row, col }) => [row, col]);
    expect(cells({ what: 'apple' })).toEqual([
      [0, 0],
      [0, 2],
    ]);
    expect(cells({ what: 'sum' })).toEqual([[2, 1]]);
    expect(cells({ what: 'sum', lookIn: 'values' })).toEqual([]);
    expect(cells({ what: '1.5', lookIn: 'values' })).toEqual([[2, 1]]);
    expect(cells({ what: '*', by: 'cols' })).toEqual([
      [0, 0],
      [1, 0],
      [2, 1],
      [0, 2],
    ]);
  });

  it('keeps to a selection, and goes round the workbook from the active sheet', () => {
    const { store, sheet } = book();
    const other = insertSheet(store)!;
    store.getState().transact('x', (tx) => tx.setCell(other, 3, 3, 'apple'));
    const workbook = store.getState().engine.workbook;
    const within = [{ top: 0, left: 1, bottom: 5, right: 5 }];
    expect(findAll(workbook, sheet.id, options({ what: 'apple' }), within)).toEqual([
      { sheetId: sheet.id, row: 0, col: 2 },
    ]);
    const all = findAll(workbook, other, options({ what: 'apple', within: 'workbook' }));
    expect(all.map((found) => found.sheetId)).toEqual([other, sheet.id, sheet.id]);
  });

  it('steps on from the active cell and round, forwards or back', () => {
    const found = [
      { sheetId: 1, row: 0, col: 0 },
      { sheetId: 1, row: 4, col: 1 },
      { sheetId: 2, row: 0, col: 0 },
    ];
    expect(nextMatch(found, { sheetId: 1, row: 0, col: 0 }, 'rows')).toBe(found[1]);
    expect(nextMatch(found, { sheetId: 1, row: 9, col: 0 }, 'rows')).toBe(found[2]);
    expect(nextMatch(found, { sheetId: 1, row: 4, col: 1 }, 'rows', true)).toBe(found[0]);
    expect(nextMatch(found, { sheetId: 1, row: 0, col: 0 }, 'rows', true)).toBe(found[2]);
    expect(nextMatch(found.slice(0, 2), { sheetId: 1, row: 9, col: 0 }, 'rows')).toBe(found[0]);
    expect(nextMatch([], { sheetId: 1, row: 0, col: 0 }, 'rows')).toBeUndefined();
  });

  it('replaces every match in a text, or the whole text', () => {
    expect(replacedText('a-a-b', options({ what: 'a' }), 'x')).toBe('x-x-b');
    expect(replacedText('Apple', options({ what: '*' }), 'x')).toBe('x');
    expect(replacedText('Apple', options({ what: 'p?' }), '$&')).toBe('A$&le');
    expect(replacedText('Apple', options({ what: 'q' }), 'x')).toBeUndefined();
  });
});
