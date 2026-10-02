import { describe, expect, it } from 'vitest';

import { cellError } from '../model/values';

import type { TableNode } from './ast';
import './functions/index';
import {
  parseTableSpec,
  printTableSpec,
  resolveTableSpec,
  tableNodeFromFile,
  tableNodeToFile,
  type TableInfo,
} from './structured';
import { setupEvaluator } from './testHost';

/** Sheet1!A1:C5: headers on row 1, data on rows 2 to 4, totals on row 5. */
const SALES: TableInfo = {
  sheetId: 1,
  name: 'Sales',
  area: { top: 0, left: 0, bottom: 4, right: 2 },
  headerRow: true,
  totalsRow: true,
  columns: ['Region', 'Amount', 'Unit Price'],
};

const REF = cellError('#REF!');
const VALUE = cellError('#VALUE!');

describe('parseTableSpec', () => {
  it('reads a column, the empty spec and the special items', () => {
    expect(parseTableSpec('[Amount]')).toEqual({ items: [], first: 'Amount' });
    expect(parseTableSpec('[]')).toEqual({ items: [] });
    expect(parseTableSpec('[#Headers]')).toEqual({ items: ['headers'] });
    expect(parseTableSpec('[#this row]')).toEqual({ items: ['thisRow'] });
    expect(parseTableSpec('[Unit Price]')).toEqual({ items: [], first: 'Unit Price' });
  });

  it('reads the @ forms', () => {
    expect(parseTableSpec('[@]')).toEqual({ items: ['thisRow'], at: true });
    expect(parseTableSpec('[@Amount]')).toEqual({ items: ['thisRow'], first: 'Amount', at: true });
    expect(parseTableSpec('[@[Unit Price]]')).toEqual({
      items: ['thisRow'],
      first: 'Unit Price',
      at: true,
    });
    expect(parseTableSpec('[@[Region]:[Amount]]')).toEqual({
      items: ['thisRow'],
      first: 'Region',
      last: 'Amount',
      at: true,
    });
  });

  it('reads lists of items and column ranges, with spaces between them', () => {
    expect(parseTableSpec('[[#Headers],[#Data],[Amount]]')).toEqual({
      items: ['headers', 'data'],
      first: 'Amount',
    });
    expect(parseTableSpec('[ [#This Row], [Amount] ]')).toEqual({
      items: ['thisRow'],
      first: 'Amount',
    });
    expect(parseTableSpec('[[Region]:[Amount]]')).toEqual({
      items: [],
      first: 'Region',
      last: 'Amount',
    });
  });

  it("undoes ' escapes in column names", () => {
    expect(parseTableSpec("[Q1 '[est']]")?.first).toBe('Q1 [est]');
    expect(parseTableSpec("[['#Sold]]")?.first).toBe('#Sold');
    expect(parseTableSpec("[It''s]")?.first).toBe("It's");
  });

  it('turns down what Excel would', () => {
    expect(parseTableSpec('[[Amount],[#Headers]]')).toBeUndefined();
    expect(parseTableSpec('[[A]:[B]:[C]]')).toBeUndefined();
    expect(parseTableSpec('[[A]x]')).toBeUndefined();
  });
});

describe('resolveTableSpec', () => {
  const at = (spec: string, row = 2) => resolveTableSpec(SALES, parseTableSpec(spec)!, row);
  const area = (top: number, left: number, bottom: number, right: number) => ({
    sheetId: 1,
    top,
    left,
    bottom,
    right,
  });

  it('covers the data rows by default', () => {
    expect(at('[]')).toEqual(area(1, 0, 3, 2));
    expect(at('[Amount]')).toEqual(area(1, 1, 3, 1));
    expect(at('[#Data]')).toEqual(area(1, 0, 3, 2));
  });

  it('covers headers, totals and everything', () => {
    expect(at('[#All]')).toEqual(area(0, 0, 4, 2));
    expect(at('[[#Headers],[Amount]]')).toEqual(area(0, 1, 0, 1));
    expect(at('[[#Totals],[Amount]]')).toEqual(area(4, 1, 4, 1));
    expect(at('[[#Headers],[#Data],[Amount]]')).toEqual(area(0, 1, 3, 1));
    expect(at('[[#Data],[#Totals]]')).toEqual(area(1, 0, 4, 2));
  });

  it('covers column ranges either way round, matching names in any case', () => {
    expect(at('[[Amount]:[Region]]')).toEqual(area(1, 0, 3, 1));
    expect(at('[UNIT PRICE]')).toEqual(area(1, 2, 3, 2));
  });

  it('covers the row of the formula for #This Row', () => {
    expect(at('[@Amount]', 3)).toEqual(area(3, 1, 3, 1));
    expect(at('[@]', 1)).toEqual(area(1, 0, 1, 2));
    expect(at('[[#This Row],[Amount]]', 2)).toEqual(area(2, 1, 2, 1));
  });

  it('gives #VALUE! for #This Row off the data rows', () => {
    expect(at('[@Amount]', 0)).toBe(VALUE);
    expect(at('[@Amount]', 4)).toBe(VALUE);
    expect(at('[@Amount]', 9)).toBe(VALUE);
  });

  it('gives #REF! for a missing column, header or total row', () => {
    expect(at('[Cost]')).toBe(REF);
    const bare = { ...SALES, headerRow: false, totalsRow: false };
    expect(resolveTableSpec(bare, parseTableSpec('[#Headers]')!, 0)).toBe(REF);
    expect(resolveTableSpec(bare, parseTableSpec('[#Totals]')!, 0)).toBe(REF);
    expect(at('[[#Headers],[#Totals]]')).toBe(REF);
  });
});

describe('printTableSpec', () => {
  it('writes specs back as Excel shows them', () => {
    for (const spec of [
      '[]',
      '[Amount]',
      '[#All]',
      '[@]',
      '[@Amount]',
      '[@[Unit Price]]',
      '[@[Region]:[Amount]]',
      '[[#Headers],[Amount]]',
      '[[Region]:[Amount]]',
      "[Q1 '[est']]",
    ])
      expect(printTableSpec(parseTableSpec(spec)!)).toBe(spec);
  });
});

describe('the saved form', () => {
  const node = (table: string, spec: string): TableNode => ({ type: 'table', table, spec });

  it('names the table and spells out #This Row', () => {
    expect(tableNodeToFile(node('', '[@Amount]'), 'Sales')).toEqual(
      node('Sales', '[[#This Row],[Amount]]'),
    );
    expect(tableNodeToFile(node('', '[@]'), 'Sales')).toEqual(node('Sales', '[#This Row]'));
    expect(tableNodeToFile(node('', '[Amount]'), 'Sales')).toEqual(node('Sales', '[Amount]'));
    expect(tableNodeToFile(node('Other', '[@[Unit Price]]'), 'Sales')).toEqual(
      node('Other', '[[#This Row],[Unit Price]]'),
    );
  });

  it('reads back to the short form, dropping its own table', () => {
    expect(tableNodeFromFile(node('Sales', '[[#This Row],[Amount]]'), 'Sales')).toEqual(
      node('', '[@Amount]'),
    );
    expect(tableNodeFromFile(node('Sales', '[[#This Row],[Unit Price]]'), undefined)).toEqual(
      node('Sales', '[@[Unit Price]]'),
    );
    expect(tableNodeFromFile(node('SALES', '[Amount]'), 'Sales')).toEqual(node('', '[Amount]'));
    expect(tableNodeFromFile(node('Sales', '[#This Row]'), 'Sales')).toEqual(node('', '[@]'));
  });
});

describe('structured references in formulas', () => {
  const setup = () => {
    const { host, calc } = setupEvaluator();
    host.tables.push(SALES);
    const rows = [
      ['Region', 'Amount', 'Unit Price'],
      ['North', 10, 2],
      ['South', 20, 3],
      ['East', 30, 4],
    ];
    rows.forEach((values, r) =>
      values.forEach((value, c) => host.set(String.fromCharCode(65 + c) + String(r + 1), value)),
    );
    return calc;
  };

  it('reads columns, items and the bare table name', () => {
    const calc = setup();
    expect(calc('SUM(Sales[Amount])', 'F1')).toBe(60);
    expect(calc('COUNTA(Sales[#All])', 'F1')).toBe(12);
    expect(calc('ROWS(Sales)', 'F1')).toBe(3);
    expect(calc('ROWS(sales[])', 'F1')).toBe(3);
    expect(calc('Sales[[#Headers],[Unit Price]]', 'F1')).toBe('Unit Price');
  });

  it('resolves unqualified references in the table holding the formula', () => {
    const calc = setup();
    expect(calc('[@Amount]*[@[Unit Price]]', 'C3')).toBe(60);
    expect(calc('SUM([Amount])', 'B5')).toBe(60);
    expect(calc('Sales[@Amount]', 'F4')).toBe(30);
  });

  it('gives #REF! and #VALUE! as Excel does', () => {
    const calc = setup();
    expect(calc('Sales[Cost]', 'F1')).toBe(REF);
    expect(calc('[Amount]', 'F1')).toBe(REF);
    expect(calc('Nope[Amount]', 'F1')).toBe(REF);
    expect(calc('Sales[@Amount]', 'F9')).toBe(VALUE);
  });
});
