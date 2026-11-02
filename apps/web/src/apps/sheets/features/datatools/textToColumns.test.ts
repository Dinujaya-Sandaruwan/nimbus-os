import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createWorkbook } from '../../shared/model/workbook';

import {
  defaultTextToColumns,
  previewFields,
  sourceLines,
  textToColumns,
  type TextToColumnsOptions,
} from './textToColumns';

function setup(lines: (string | null)[]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('No sheet');
  lines.forEach((value, row) => {
    if (value !== null) putCell(sheet, row, 0, { value });
  });
  const source = { top: 0, left: 0, bottom: lines.length - 1, right: 0 };
  const options: TextToColumnsOptions = {
    ...defaultTextToColumns(source),
    delimiters: { ...defaultTextToColumns(source).delimiters, tab: false, comma: true },
  };
  return { workbook, sheet, source, options };
}

describe('textToColumns', () => {
  it('cuts each row across from the source cell, converting the fields', () => {
    const { workbook, sheet, source, options } = setup(['Ann,30', null, 'Bob,4,x']);
    const result = textToColumns(workbook, sheet, source, options);
    expect(result.replaces).toBe(false);
    expect(result.writes).toEqual([
      { row: 0, col: 0, input: 'Ann' },
      { row: 0, col: 1, input: 30 },
      { row: 2, col: 0, input: 'Bob' },
      { row: 2, col: 1, input: 4 },
      { row: 2, col: 2, input: 'x' },
    ]);
  });

  it('leaves skipped columns out and keeps Text as text', () => {
    const { workbook, sheet, source, options } = setup(['a,007,b']);
    const result = textToColumns(workbook, sheet, source, {
      ...options,
      formats: [{ kind: 'skip' }, { kind: 'text' }],
    });
    expect(result.writes).toEqual([
      { row: 0, col: 0, input: '007', format: '@' },
      { row: 0, col: 1, input: 'b' },
    ]);
  });

  it('writes to another destination and flags cells it would replace', () => {
    const { workbook, sheet, source, options } = setup(['a,b']);
    putCell(sheet, 5, 4, { value: 'here' });
    const result = textToColumns(workbook, sheet, source, {
      ...options,
      destination: { row: 5, col: 3 },
    });
    expect(result.writes.map(({ row, col }) => [row, col])).toEqual([
      [5, 3],
      [5, 4],
    ]);
    expect(result.replaces).toBe(true);
  });

  it('cuts fixed-width text at the break lines', () => {
    const { workbook, sheet, source, options } = setup(['Ann  30', 'Bob  4']);
    const result = textToColumns(workbook, sheet, source, {
      ...options,
      kind: 'fixed',
      breaks: [5],
    });
    expect(result.writes.map((write) => write.input)).toEqual(['Ann', 30, 'Bob', 4]);
  });

  it('previews the rows padded to the widest', () => {
    const { workbook, sheet, source, options } = setup(['a,b,c', 'd']);
    expect(previewFields(sourceLines(workbook, sheet, source), options)).toEqual([
      ['a', 'b', 'c'],
      ['d', '', ''],
    ]);
  });
});
