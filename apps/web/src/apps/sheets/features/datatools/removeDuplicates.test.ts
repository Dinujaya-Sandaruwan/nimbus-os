import { describe, expect, it } from 'vitest';

import { parseA1, type RangeRef } from '../../shared/model/address';
import { putCell } from '../../shared/model/cells';
import { DEFAULT_STYLE, styleId } from '../../shared/model/styles';
import { createWorkbook } from '../../shared/model/workbook';

import { currentRegion, toolRange } from './region';
import {
  columnLabels,
  guessHeaders,
  removeDuplicates,
  removeDuplicatesMessage,
} from './removeDuplicates';

type Value = string | number | boolean | null;

/** A workbook whose first sheet holds `rows` from `at` (A1 by default). */
function setup(rows: Value[][], at = 'A1') {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('No sheet');
  const start = parseA1(at);
  if (!start) throw new Error(at);
  rows.forEach((values, r) =>
    values.forEach((value, c) => {
      if (value !== null) putCell(sheet, start.top + r, start.left + c, { value });
    }),
  );
  return { workbook, sheet };
}

function range(a1: string): RangeRef {
  const ref = parseA1(a1);
  if (!ref) throw new Error(a1);
  return { top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right };
}

describe('currentRegion', () => {
  it('grows from one cell to the block of data around it, diagonals included', () => {
    const { sheet } = setup([
      ['a', 'b', null, null],
      [1, 2, null, null],
      [null, null, 'x', null],
      [null, null, null, null],
      ['far', null, null, null],
    ]);
    expect(currentRegion(sheet, range('A1'))).toEqual(range('A1:C3'));
    expect(currentRegion(sheet, range('A5'))).toEqual(range('A5'));
  });

  it('asks before working on a selected range that has data beside it', () => {
    const { sheet } = setup([
      ['a', 'b'],
      [1, 2],
    ]);
    expect(toolRange(sheet, range('B2'))).toEqual({ range: range('A1:B2') });
    expect(toolRange(sheet, range('A1:A2'))).toEqual({
      range: range('A1:A2'),
      expandable: range('A1:B2'),
    });
    expect(toolRange(sheet, range('A1:B2'))).toEqual({ range: range('A1:B2') });
  });
});

describe('guessHeaders', () => {
  it('sees headings in text over numbers', () => {
    const { workbook, sheet } = setup([
      ['Name', 'Age'],
      ['Ann', 30],
    ]);
    expect(guessHeaders(workbook, sheet, range('A1:B2'))).toBe(true);
  });

  it('sees no headings in text over text of the same look', () => {
    const { workbook, sheet } = setup([['Name'], ['Ann'], ['Bob']]);
    expect(guessHeaders(workbook, sheet, range('A1:A3'))).toBe(false);
  });

  it('sees headings in bold text over plain text', () => {
    const { workbook, sheet } = setup([['Name'], ['Ann']]);
    putCell(sheet, 0, 0, {
      value: 'Name',
      style: styleId(workbook.styles, { ...DEFAULT_STYLE, bold: true }),
    });
    expect(guessHeaders(workbook, sheet, range('A1:A2'))).toBe(true);
  });

  it('names columns by heading, or by letter', () => {
    const { workbook, sheet } = setup(
      [
        ['Name', null],
        ['Ann', 1],
      ],
      'C1',
    );
    expect(columnLabels(workbook, sheet, range('C1:D2'), true)).toEqual(['Name', 'Column D']);
    expect(columnLabels(workbook, sheet, range('C1:D2'), false)).toEqual(['Column C', 'Column D']);
  });
});

describe('removeDuplicates', () => {
  it('keeps the first of each row, ignoring case, and moves the rest up', () => {
    const { workbook, sheet } = setup([
      ['Name', 'City'],
      ['Ann', 'Rome'],
      ['ann', 'ROME'],
      ['Bob', 'Oslo'],
      ['Ann', 'Rome'],
      ['Cy', 'Oslo'],
    ]);
    const result = removeDuplicates(workbook, sheet, range('A1:B6'), {
      headers: true,
      columns: [0, 1],
    });
    expect(result.duplicates).toBe(2);
    expect(result.unique).toBe(3);
    expect(result.message).toBe('2 duplicate values found and removed; 3 unique values remain.');
    expect(result.writes).toEqual([
      { row: 2, col: 0, input: 'Bob', style: 0 },
      { row: 2, col: 1, input: 'Oslo', style: 0 },
      { row: 3, col: 0, input: 'Cy', style: 0 },
      { row: 3, col: 1, input: 'Oslo', style: 0 },
    ]);
    expect(result.clears).toEqual([range('A5:B6')]);
  });

  it('compares only the columns chosen', () => {
    const { workbook, sheet } = setup([
      ['Ann', 'Rome'],
      ['Bob', 'Rome'],
      ['Cy', 'Oslo'],
    ]);
    const result = removeDuplicates(workbook, sheet, range('A1:B3'), {
      headers: false,
      columns: [1],
    });
    expect(result.duplicates).toBe(1);
    expect(result.writes).toEqual([
      { row: 1, col: 0, input: 'Cy', style: 0 },
      { row: 1, col: 1, input: 'Oslo', style: 0 },
    ]);
  });

  it('counts the header row in when the data has none', () => {
    const { workbook, sheet } = setup([['x'], ['x'], ['y']]);
    expect(
      removeDuplicates(workbook, sheet, range('A1:A3'), { headers: true, columns: [0] }),
    ).toMatchObject({ duplicates: 0, unique: 2, message: 'No duplicate values found.' });
    expect(
      removeDuplicates(workbook, sheet, range('A1:A3'), { headers: false, columns: [0] }),
    ).toMatchObject({ duplicates: 1, unique: 2 });
  });

  it('compares what cells show, so 1 and 1.0 match and blanks match blanks', () => {
    const { workbook, sheet } = setup([[1], [1.0], [null], [null], ['1']]);
    const result = removeDuplicates(workbook, sheet, range('A1:A5'), {
      headers: false,
      columns: [0],
    });
    expect(result).toMatchObject({ duplicates: 3, unique: 2 });
    expect(result.writes).toEqual([{ row: 1, col: 0, input: null, style: 0 }]);
    expect(result.clears).toEqual([range('A3:A5')]);
  });

  it('tells apart numbers formatted differently', () => {
    const { workbook, sheet } = setup([[0.5], [0.5]]);
    putCell(sheet, 1, 0, {
      value: 0.5,
      style: styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: '0%' }),
    });
    expect(
      removeDuplicates(workbook, sheet, range('A1:A2'), { headers: false, columns: [0] })
        .duplicates,
    ).toBe(0);
  });

  it('moves formulas with their relative references and styles with their cells', () => {
    const { workbook, sheet } = setup([['a'], ['a'], ['b']]);
    const bold = styleId(workbook.styles, { ...DEFAULT_STYLE, bold: true });
    putCell(sheet, 2, 1, { formula: 'A3&$A$1', value: 'ba', style: bold });
    const result = removeDuplicates(workbook, sheet, range('A1:B3'), {
      headers: false,
      columns: [0],
    });
    expect(result.writes).toEqual([
      { row: 1, col: 0, input: 'b', style: 0 },
      { row: 1, col: 1, input: { formula: '=A2&$A$1' }, style: bold },
    ]);
  });

  it('leaves cells outside the range alone', () => {
    const { workbook, sheet } = setup([
      ['a', 'keep'],
      ['a', 'keep'],
      ['b', 'keep'],
    ]);
    const result = removeDuplicates(workbook, sheet, range('A1:A3'), {
      headers: false,
      columns: [0],
    });
    expect(result.writes.every((write) => write.col === 0)).toBe(true);
    expect(result.clears).toEqual([range('A3')]);
  });

  it('words its message as Excel does', () => {
    expect(removeDuplicatesMessage(1, 1)).toBe(
      '1 duplicate values found and removed; 1 unique values remain.',
    );
  });
});
