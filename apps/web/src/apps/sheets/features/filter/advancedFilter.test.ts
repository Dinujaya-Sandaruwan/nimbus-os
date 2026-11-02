import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';

import {
  EXTRACT_NAME_MESSAGE,
  LIST_RANGE_MESSAGE,
  advancedFilter,
  parseCriterion,
  type AdvancedFilterRequest,
} from './advancedFilter';
import { testBook } from './filterTestUtils';

// The list in A1:C6; criteria go in E1 onwards.
function book() {
  const test = testBook([
    ['Name', 'Team', 'Score'],
    ['Ann', 'Red', 10],
    ['Bob', 'Blue', 4],
    ['Andy', 'Red', 7],
    ['Cy', 'Blue', 12],
    ['Ann', 'Red', 10],
  ]);
  const criteria = (rows: (string | number | null)[][]) =>
    rows.forEach((values, row) =>
      values.forEach((value, col) => {
        if (value !== null) putCell(test.sheet, row, 4 + col, { value });
      }),
    );
  return { ...test, criteria };
}

const list = { top: 0, left: 0, bottom: 5, right: 2 };
const shownRows = (result: ReturnType<typeof advancedFilter>) =>
  'kind' in result && result.kind === 'inPlace' ? [...result.shown] : result;

describe('parseCriterion', () => {
  it('reads operators, exact matches and plain text as begins-with', () => {
    expect(parseCriterion('>5')).toEqual({ operator: 'greaterThan', value: '5' });
    expect(parseCriterion('<>Done')).toEqual({ operator: 'notEqual', value: 'Done' });
    expect(parseCriterion('=Ann')).toEqual({ operator: 'equal', value: 'Ann' });
    expect(parseCriterion('An')).toEqual({ operator: 'equal', value: 'An*' });
    expect(parseCriterion(7)).toEqual({ operator: 'equal', value: '7' });
    expect(parseCriterion(null)).toBeUndefined();
  });
});

describe('advancedFilter', () => {
  it('ands conditions along a row and ors the rows', () => {
    const { sheet, ctx, criteria } = book();
    criteria([
      ['Team', 'Score'],
      ['Red', '>8'],
      ['Blue', '<5'],
    ]);
    const request: AdvancedFilterRequest = {
      list,
      criteria: { top: 0, left: 4, bottom: 2, right: 5 },
      unique: false,
    };
    const result = advancedFilter(sheet, request, ctx);
    expect(shownRows(result)).toEqual([1, 2, 5]);
    expect('hidden' in result && [...result.hidden]).toEqual([3, 4]);
  });

  it('matches text beginning with plain criteria and exactly with =', () => {
    const { sheet, ctx, criteria } = book();
    criteria([['Name'], ['An']]);
    const request = { list, criteria: { top: 0, left: 4, bottom: 1, right: 4 }, unique: false };
    expect(shownRows(advancedFilter(sheet, request, ctx))).toEqual([1, 3, 5]);
    criteria([['Name'], ['=Ann']]);
    expect(shownRows(advancedFilter(sheet, request, ctx))).toEqual([1, 5]);
  });

  it('lets everything through a blank criteria row, and leaves out repeats when unique', () => {
    const { sheet, ctx, criteria } = book();
    criteria([['Name'], [null]]);
    const request = { list, criteria: { top: 0, left: 4, bottom: 1, right: 4 }, unique: true };
    expect(shownRows(advancedFilter(sheet, request, ctx))).toEqual([1, 2, 3, 4]);
  });

  it('works computed criteria out for each record', () => {
    const { sheet, ctx } = book();
    putCell(sheet, 0, 4, { value: 'High' });
    putCell(sheet, 1, 4, { formula: 'C2>8', value: true });
    const evaluate = (formula: string) => {
      const row = Number(/C(\d+)/.exec(formula)?.[1]) - 1;
      const score = sheet.cells.get(row)?.get(2)?.value;
      return typeof score === 'number' && score > 8;
    };
    const request = {
      list,
      criteria: { top: 0, left: 4, bottom: 1, right: 4 },
      unique: false,
      evaluate,
    };
    expect(shownRows(advancedFilter(sheet, request, ctx))).toEqual([1, 4, 5]);
  });

  it('copies the chosen fields of passing records to another place', () => {
    const { sheet, ctx, criteria } = book();
    criteria([['Team'], ['Blue']]);
    putCell(sheet, 10, 0, { value: 'Score' });
    putCell(sheet, 10, 1, { value: 'name' });
    const result = advancedFilter(
      sheet,
      {
        list,
        criteria: { top: 0, left: 4, bottom: 1, right: 4 },
        copyTo: { top: 10, left: 0, bottom: 10, right: 1 },
        unique: false,
      },
      ctx,
    );
    if (!('kind' in result) || result.kind !== 'copy') throw new Error('no copy');
    expect(result.cells.map(({ row, col, value }) => [row, col, value])).toEqual([
      [10, 0, 'Score'],
      [10, 1, 'Name'],
      [11, 0, 4],
      [11, 1, 'Bob'],
      [12, 0, 12],
      [12, 1, 'Cy'],
    ]);
    expect(result.extract).toEqual({ top: 10, left: 0, bottom: 12, right: 1 });
  });

  it('copies every field to a single cell and refuses unknown field names', () => {
    const { sheet, ctx } = book();
    const at = { top: 20, left: 0, bottom: 20, right: 0 };
    const all = advancedFilter(sheet, { list, copyTo: at, unique: true }, ctx);
    expect('extract' in all && all.extract).toEqual({ top: 20, left: 0, bottom: 24, right: 2 });
    putCell(sheet, 20, 0, { value: 'Age' });
    expect(advancedFilter(sheet, { list, copyTo: at, unique: false }, ctx)).toEqual({
      error: EXTRACT_NAME_MESSAGE,
    });
    expect(advancedFilter(sheet, { list: { ...list, bottom: 0 }, unique: false }, ctx)).toEqual({
      error: LIST_RANGE_MESSAGE,
    });
  });
});
