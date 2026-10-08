import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from '../model/address';
import { createOutline } from '../model/outline';
import { cellError } from '../model/values';
import { sheetById } from '../model/workbook';

import { adjustFormulaText, shiftRange, type StructuralEdit } from './adjust';
import { setupEngine } from './engineTestUtils';

const REF = cellError('#REF!');

function setup() {
  const env = setupEngine();
  const formula = (a1: string) => {
    const { sheetId, row, col } = env.at(a1);
    return env.engine.getFormula(sheetId, row, col);
  };
  return { ...env, formula };
}

describe('shiftRange', () => {
  const area = { top: 2, left: 0, bottom: 9, right: 0 };
  const edit = (
    type: 'insert' | 'delete',
    at: number,
    count: number,
  ): StructuralEdit & {
    type: 'insert' | 'delete';
  } => ({ type, sheetId: 1, axis: 'rows', at, count });

  it('moves, grows and shrinks areas as rows come and go', () => {
    expect(shiftRange(area, edit('insert', 0, 2))).toEqual({ ...area, top: 4, bottom: 11 });
    expect(shiftRange(area, edit('insert', 5, 2))).toEqual({ ...area, bottom: 11 });
    expect(shiftRange(area, edit('insert', 10, 2))).toBe(area);
    expect(shiftRange(area, edit('delete', 0, 2))).toEqual({ ...area, top: 0, bottom: 7 });
    expect(shiftRange(area, edit('delete', 1, 3))).toEqual({ ...area, top: 1, bottom: 6 });
    expect(shiftRange(area, edit('delete', 8, 5))).toEqual({ ...area, bottom: 7 });
    expect(shiftRange(area, edit('delete', 2, 8))).toBeUndefined();
  });

  it('leaves whole columns alone, and pushes nothing past the last row', () => {
    const column = { top: 0, left: 0, bottom: MAX_ROWS - 1, right: 0 };
    expect(shiftRange(column, edit('insert', 3, 1))).toBe(column);
    const last = { top: MAX_ROWS - 1, left: 0, bottom: MAX_ROWS - 1, right: 0 };
    expect(shiftRange(last, edit('insert', 3, 1))).toBeUndefined();
  });
});

describe('adjustFormulaText', () => {
  const place = { sheetId: 1, sheetIdOf: (name: string) => (name === 'Sheet2' ? 2 : 1) };

  it('only rewrites references to the sheet edited', () => {
    const edit: StructuralEdit = { type: 'insert', sheetId: 2, axis: 'cols', at: 0, count: 1 };
    expect(adjustFormulaText('A1+Sheet2!A1+SUM(Sheet1:Sheet2!A1)', place, edit)).toBe(
      'A1+Sheet2!B1+SUM(Sheet1:Sheet2!A1)',
    );
  });

  it('keeps text it cannot read', () => {
    const edit: StructuralEdit = { type: 'insert', sheetId: 1, axis: 'rows', at: 0, count: 1 };
    expect(adjustFormulaText('SUM(A1', place, edit)).toBe('SUM(A1');
  });
});

describe('Engine rows and columns', () => {
  it('keeps formulas on the cells they pointed at when rows are inserted', () => {
    const { engine, set, get, formula } = setup();
    set('A5', 10);
    set('B1', '=A5*2');
    set('B2', '=SUM(A1:A10)+$A$5+A3');
    set('B3', '=SUM(A:A)');
    engine.insertRows(1, 2, 2);
    expect(get('A7')).toBe(10);
    expect(formula('B1')).toBe('=A7*2');
    expect(formula('B2')).toBe('=SUM(A1:A12)+$A$7+A5');
    expect(formula('B5')).toBe('=SUM(A:A)');
    expect(get('B2')).toBe(20);
  });

  it('gives #REF! for deleted cells and shrinks ranges', () => {
    const { engine, set, get, formula } = setup();
    for (let row = 1; row <= 6; row++) set(`A${String(row)}`, row);
    set('C1', '=A3');
    set('C2', '=SUM(A1:A6)');
    set('C3', '=SUM(A3:A4)');
    set('C4', '=SUM(A4:A6)');
    const changes = engine.deleteRows(1, 2, 2);
    expect(formula('C1')).toBe('=#REF!');
    expect(get('C1')).toBe(REF);
    expect(formula('C2')).toBe('=SUM(A1:A4)');
    expect(get('C2')).toBe(1 + 2 + 5 + 6);
    // C3 and C4 were deleted with their rows; C4's neighbour moved up.
    expect(formula('C3')).toBeUndefined();
    expect(changes.cells.length).toBeGreaterThan(0);
  });

  it('adjusts columns, and references from other sheets', () => {
    const { engine, set, get, formula } = setup();
    set('B1', 4);
    set('Sheet2!A1', '=Sheet1!B1+Sheet1!$C$1');
    set('Sheet2!A2', '=B1');
    engine.insertCols(1, 0);
    expect(formula('Sheet2!A1')).toBe('=Sheet1!C1+Sheet1!$D$1');
    expect(formula('Sheet2!A2')).toBe('=B1');
    expect(get('Sheet2!A1')).toBe(4);
    engine.deleteCols(1, 1, 2);
    expect(formula('Sheet2!A1')).toBe('=#REF!+Sheet1!$B$1');
  });

  it('shifts only the cells of a span, as Insert Cells does', () => {
    const { engine, set, get, formula } = setup();
    set('A5', 1);
    set('B5', 2);
    set('D1', '=A5+B5');
    set('D2', '=SUM(A1:B10)');
    engine.insertRows(1, 0, 1, { start: 0, end: 0 });
    expect([get('A6'), get('B5')]).toEqual([1, 2]);
    expect(formula('D1')).toBe('=A6+B5');
    expect(formula('D2')).toBe('=SUM(A1:B10)');
  });

  it('moves sizes, hidden rows and merges with their rows', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    sheet.rowHeights.set(4, 40);
    sheet.hiddenRows.add(6);
    sheet.merges.push(
      { top: 4, left: 0, bottom: 5, right: 1 },
      { top: 8, left: 0, bottom: 9, right: 0 },
    );
    engine.insertRows(1, 0, 2);
    expect(sheet.rowHeights.get(6)).toBe(40);
    expect([...sheet.hiddenRows]).toEqual([8]);
    engine.deleteRows(1, 10, 1);
    expect(sheet.merges).toEqual([{ top: 6, left: 0, bottom: 7, right: 1 }]);
  });

  it('moves links with their cells, growing them and dropping those deleted', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    sheet.hyperlinks = [
      { range: { top: 4, left: 0, bottom: 5, right: 0 }, address: 'https://a.example/' },
      { range: { top: 8, left: 1, bottom: 8, right: 1 }, location: 'Sheet1!A1' },
    ];
    engine.insertRows(1, 5, 1);
    expect(sheet.hyperlinks.map((link) => link.range)).toEqual([
      { top: 4, left: 0, bottom: 6, right: 0 },
      { top: 9, left: 1, bottom: 9, right: 1 },
    ]);
    engine.deleteRows(1, 9, 1);
    expect(sheet.hyperlinks).toEqual([
      { range: { top: 4, left: 0, bottom: 6, right: 0 }, address: 'https://a.example/' },
    ]);
  });

  it('moves links cut and pasted, replacing those where they land', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    sheet.hyperlinks = [
      { range: { top: 0, left: 0, bottom: 0, right: 0 }, address: 'https://a.example/' },
      { range: { top: 5, left: 2, bottom: 5, right: 2 }, address: 'https://b.example/' },
    ];
    engine.moveRange(1, { top: 0, left: 0, bottom: 1, right: 0 }, 1, 5, 2);
    expect(sheet.hyperlinks).toEqual([
      { range: { top: 5, left: 2, bottom: 5, right: 2 }, address: 'https://a.example/' },
    ]);
  });

  it('moves notes with their cells, dropping those deleted or pasted over', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    const note = (row: number, col: number, text: string) => ({ row, col, author: 'Ada', text });
    sheet.notes = [note(2, 0, 'a'), note(6, 1, 'b'), note(9, 3, 'c')];
    engine.insertRows(1, 5, 2);
    engine.deleteCols(1, 3, 1);
    expect(sheet.notes).toEqual([note(2, 0, 'a'), note(8, 1, 'b')]);
    engine.moveRange(1, { top: 2, left: 0, bottom: 2, right: 0 }, 1, 8, 1);
    expect(sheet.notes).toEqual([note(8, 1, 'a')]);
  });

  it('moves comment threads with their cells', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    const thread = (row: number, col: number) => ({ row, col, posts: [] });
    sheet.comments = [thread(2, 0), thread(6, 1)];
    engine.insertRows(1, 5, 2);
    expect(sheet.comments).toEqual([thread(2, 0), thread(8, 1)]);
    engine.moveRange(1, { top: 2, left: 0, bottom: 2, right: 0 }, 1, 8, 1);
    expect(sheet.comments).toEqual([thread(8, 1)]);
  });

  it('moves outline groups with their rows, taking in rows inserted inside one', () => {
    const { engine, workbook } = setup();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    sheet.outline = {
      ...createOutline(),
      rows: new Map([
        [2, 1],
        [3, 1],
        [4, 1],
      ]),
      collapsedRows: new Set([5]),
    };
    engine.insertRows(1, 0, 1);
    engine.insertRows(1, 4, 2);
    expect([...sheet.outline.rows]).toEqual([
      [3, 1],
      [6, 1],
      [7, 1],
      [4, 1],
      [5, 1],
    ]);
    expect([...sheet.outline.collapsedRows]).toEqual([8]);
    engine.deleteRows(1, 3, 2);
    expect([...sheet.outline.rows].sort(([a], [b]) => a - b)).toEqual([
      [3, 1],
      [4, 1],
      [5, 1],
    ]);
  });

  it('refuses to push content off the sheet', () => {
    const { engine, set } = setup();
    set(`A${String(MAX_ROWS)}`, 'last');
    expect(() => engine.insertRows(1, 0)).toThrow();
  });

  it('adjusts defined names and spills again', () => {
    const { engine, set, get } = setup();
    engine.defineName({ name: 'Rate', formula: 'Sheet1!$B$2' });
    set('B2', 5);
    set('C1', '=Rate*2');
    set('A1', '=SEQUENCE(3)');
    engine.insertRows(1, 1);
    expect(engine.workbook.names[0]?.formula).toBe('Sheet1!$B$3');
    expect(get('C1')).toBe(10);
    expect([get('A1'), get('A2'), get('A3'), get('A4')]).toEqual([1, 2, 3, null]);
  });
});

describe('Engine moveRange', () => {
  it('moves cells and the references to them', () => {
    const { engine, set, get, formula, range } = setup();
    set('A1', 1);
    set('A2', '=A1+B1');
    set('B1', 5);
    set('E1', '=SUM(A1:A2)+C5');
    set('C5', 100);
    engine.moveRange(1, range('A1:A2'), 1, 4, 2);
    expect(formula('C6')).toBe('=C5+B1');
    expect(formula('E1')).toBe('=SUM(C5:C6)+#REF!');
    expect([get('A1'), get('C5'), get('C6')]).toEqual([null, 1, 6]);
  });

  it('keeps a moved formula reading the sheet it came from', () => {
    const { engine, set, get, formula, range } = setup();
    set('B1', 5);
    set('A1', '=B1*2');
    engine.moveRange(1, range('A1'), 2, 0, 0);
    expect(formula('Sheet2!A1')).toBe('=Sheet1!B1*2');
    expect(get('Sheet2!A1')).toBe(10);
  });
});

describe('Engine sheets', () => {
  it('renames sheets in formulas, quoting where needed', () => {
    const { engine, set, formula } = setup();
    set('A1', '=Sheet2!A1+SUM(Sheet1:Sheet2!B1)');
    engine.renameSheet(2, 'My Data');
    expect(formula('A1')).toBe("='My Data'!A1+SUM('Sheet1:My Data'!B1)");
    expect(() => engine.renameSheet(2, 'sheet1')).toThrow();
  });

  it('gives #REF! for a deleted sheet, and shortens 3D references', () => {
    const { engine, set, get, formula } = setup();
    engine.addSheet('Sheet3');
    set('Sheet2!A1', 2);
    set('A1', '=Sheet2!A1');
    set('A2', '=SUM(Sheet1:Sheet3!A1)');
    engine.deleteSheet(3);
    expect(formula('A2')).toBe('=SUM(Sheet1:Sheet2!A1)');
    engine.deleteSheet(2);
    expect(formula('A1')).toBe('=#REF!');
    expect(get('A1')).toBe(REF);
    expect(formula('A2')).toBe('=SUM(Sheet1!A1)');
  });

  it('widens 3D references to sheets added or moved between their ends', () => {
    const { engine, set, get } = setup();
    set('Sheet2!A1', 2);
    set('B1', '=SUM(Sheet1:Sheet2!A1)');
    const { sheetId } = engine.addSheet('Mid', 1);
    engine.setCell(sheetId, 0, 0, 40);
    expect(get('B1')).toBe(42);
    engine.moveSheet(sheetId, 2);
    expect(get('B1')).toBe(2);
  });
});
