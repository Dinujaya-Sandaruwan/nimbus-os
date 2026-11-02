import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createSheet } from '../../shared/model/sheet';
import { cellError, type CellValue } from '../../shared/model/values';

import { compareText, compareValues, valueComparer } from './compare';
import {
  BUILTIN_LISTS,
  isBuiltinList,
  listFromRange,
  listLabel,
  parseListEntries,
} from './customLists';

const sortText = (values: string[], caseSensitive = false): string[] =>
  [...values].sort((a, b) => compareText(a, b, caseSensitive));

describe('compareText', () => {
  it('puts digits, then spaces and symbols, then letters', () => {
    expect(sortText(['b', 'A', '!', ' ', '9', '1', '~', '+', '='])).toEqual([
      '1',
      '9',
      ' ',
      '!',
      '~',
      '+',
      '=',
      'A',
      'b',
    ]);
  });

  it('compares character by character, so "10" comes before "9"', () => {
    expect(sortText(['9', '10', '1'])).toEqual(['1', '10', '9']);
    expect(sortText(['ab', 'a', 'a b'])).toEqual(['a', 'a b', 'ab']);
  });

  it('ignores case unless asked, then puts small letters first', () => {
    expect(compareText('apple', 'APPLE')).toBe(0);
    expect(sortText(['B', 'a', 'A', 'b'], true)).toEqual(['a', 'A', 'b', 'B']);
    expect(sortText(['b', 'Apple', 'apple'], true)).toEqual(['apple', 'Apple', 'b']);
  });

  it('ignores apostrophes and hyphens, putting the text with them after its twin', () => {
    expect(sortText(['coop', 'co-op', 'cop', 'con'])).toEqual(['con', 'coop', 'co-op', 'cop']);
    expect(sortText(['cant', "can't", 'cans'])).toEqual(['cans', 'cant', "can't"]);
  });

  it('puts accented letters after their plain ones, but not after the next letter', () => {
    expect(sortText(['résumé', 'resumes', 'resume', 'rest'])).toEqual([
      'rest',
      'resume',
      'résumé',
      'resumes',
    ]);
    expect(sortText(['é', 'f', 'e'])).toEqual(['e', 'é', 'f']);
  });
});

describe('compareValues', () => {
  it('orders numbers, text, FALSE, TRUE, then errors', () => {
    const values: Exclude<CellValue, null>[] = [true, cellError('#N/A'), 'a', false, 10, -1, '1'];
    expect([...values].sort((a, b) => compareValues(a, b))).toEqual([
      -1,
      10,
      '1',
      'a',
      false,
      true,
      cellError('#N/A'),
    ]);
  });

  it('treats all errors as equal', () => {
    expect(compareValues(cellError('#DIV/0!'), cellError('#N/A'))).toBe(0);
  });
});

describe('valueComparer', () => {
  const values: CellValue[] = [null, 'b', 2, null, true, 'a', 1];

  it('sorts ascending with blanks last', () => {
    const compare = valueComparer({ descending: false, caseSensitive: false });
    expect([...values].sort(compare)).toEqual([1, 2, 'a', 'b', true, null, null]);
  });

  it('reverses for descending but still puts blanks last', () => {
    const compare = valueComparer({ descending: true, caseSensitive: false });
    expect([...values].sort(compare)).toEqual([true, 'b', 'a', 2, 1, null, null]);
  });

  it('puts a custom list first in its order, ignoring case, and the rest after', () => {
    const months = BUILTIN_LISTS[2] ?? [];
    const compare = valueComparer({ descending: false, caseSensitive: false, customList: months });
    expect(['Mar', 'zebra', 'jan', 5, 'Feb', null].sort(compare)).toEqual([
      'jan',
      'Feb',
      'Mar',
      5,
      'zebra',
      null,
    ]);
  });

  it('reverses a custom list for descending, leaving the rest after it', () => {
    const days = BUILTIN_LISTS[0] ?? [];
    const compare = valueComparer({ descending: true, caseSensitive: false, customList: days });
    expect(['Mon', 'b', 'Sun', 'a', 'Sat'].sort(compare)).toEqual(['Sat', 'Mon', 'Sun', 'a', 'b']);
  });
});

describe('custom lists', () => {
  it('ships the days and months, short and long', () => {
    expect(BUILTIN_LISTS.map((list) => list[0])).toEqual(['Sun', 'Sunday', 'Jan', 'January']);
    expect(BUILTIN_LISTS.map((list) => list.length)).toEqual([7, 7, 12, 12]);
    expect(isBuiltinList(['jan', ...(BUILTIN_LISTS[2] ?? []).slice(1)])).toBe(true);
    expect(isBuiltinList(['High', 'Medium', 'Low'])).toBe(false);
  });

  it('reads entries split by lines or commas', () => {
    expect(parseListEntries('High, Medium\n\n Low ,')).toEqual(['High', 'Medium', 'Low']);
    expect(listLabel(['High', 'Medium', 'Low'])).toBe('High, Medium, Low');
  });

  it('imports the non-blank cells of a range row by row', () => {
    const sheet = createSheet(1, 'Sheet1');
    putCell(sheet, 2, 0, { value: 'Low' });
    putCell(sheet, 0, 0, { value: 'High' });
    putCell(sheet, 1, 0, { value: 3 });
    putCell(sheet, 1, 1, { value: 'outside' });
    putCell(sheet, 3, 0, { value: cellError('#N/A') });
    expect(listFromRange(sheet, { top: 0, left: 0, bottom: 5, right: 0 })).toEqual([
      'High',
      '3',
      'Low',
    ]);
  });
});
