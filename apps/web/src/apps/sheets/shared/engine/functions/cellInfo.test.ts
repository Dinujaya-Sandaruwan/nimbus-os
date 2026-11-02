import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEngine } from '../engineTestUtils';
import { setupEvaluator } from '../testHost';

import { formatCode } from './cellInfo';
import './index';

const err = cellError;

describe('CELL', () => {
  it('reports where a cell is and what it holds', () => {
    const { calc, rows, host } = setupEvaluator();
    host.set('A3', 'Text');
    host.set('B2', 75);
    expect(calc('=CELL("row",A20)')).toBe(20);
    expect(calc('=CELL("col",C1:D5)')).toBe(3);
    expect(calc('=CELL("address",B2)')).toBe('$B$2');
    expect(calc('=CELL("Address",Sheet2!AB10)')).toBe('Sheet2!$AB$10');
    expect(calc('=CELL("contents",A3)')).toBe('Text');
    expect(calc('=CELL("contents",B2:C3)')).toBe(75);
    expect(calc('=CELL("type",A3)')).toBe('l');
    expect(calc('=CELL("type",B2)')).toBe('v');
    expect(calc('=CELL("type",Z9)')).toBe('b');
    expect(calc('=CELL("row")', 'C7')).toBe(7);
    expect(calc('=CELL("filename",A1)')).toBe('');
    expect(rows('=CELL("width",A1)')).toEqual([[8, true]]);
    expect(calc('=CELL("nonsense",A1)')).toBe(err('#VALUE!'));
    expect(calc('=CELL("row",1)')).toBe(err('#VALUE!'));
  });

  it('reports formatting', () => {
    const { calc, rows, host } = setupEvaluator();
    host.set('B1', 'right');
    host.set('B2', 'centered');
    host.set('B3', 1);
    host.looks.set('1:0:1', { hAlign: 'right', numFmt: '$#,##0_);[Red]($#,##0)' });
    host.looks.set('1:1:1', { hAlign: 'center', locked: false, width: 20.5, defaultWidth: false });
    host.looks.set('1:2:1', { hAlign: 'center', numFmt: '(0.00)' });
    expect(calc('=CELL("prefix",A3)')).toBe('');
    expect(calc('=CELL("prefix",B1)')).toBe('"');
    expect(calc('=CELL("prefix",B2)')).toBe('^');
    expect(calc('=CELL("prefix",B3)')).toBe('');
    expect(calc('=CELL("format",B1)')).toBe('C0-');
    expect(calc('=CELL("color",B1)')).toBe(1);
    expect(calc('=CELL("parentheses",B1)')).toBe(0);
    expect(calc('=CELL("format",B3)')).toBe('F2()');
    expect(calc('=CELL("parentheses",B3)')).toBe(1);
    expect(calc('=CELL("protect",B1)')).toBe(1);
    expect(calc('=CELL("protect",B2)')).toBe(0);
    expect(rows('=CELL("width",B2)')).toEqual([[21, false]]);
  });

  it('codes number formats as Excel does', () => {
    const code = (format: string) => formatCode(format).code;
    expect(code('General')).toBe('G');
    expect(code('0')).toBe('F0');
    expect(code('#,##0')).toBe(',0');
    expect(code('0.00')).toBe('F2');
    expect(code('#,##0.00')).toBe(',2');
    expect(code('$#,##0_);($#,##0)')).toBe('C0');
    expect(code('$#,##0_);[Red]($#,##0)')).toBe('C0-');
    expect(code('$#,##0.00_);($#,##0.00)')).toBe('C2');
    expect(code('$#,##0.00_);[Red]($#,##0.00)')).toBe('C2-');
    expect(code('_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)')).toBe('C2');
    expect(code('0%')).toBe('P0');
    expect(code('0.00%')).toBe('P2');
    expect(code('0.00E+00')).toBe('S2');
    expect(code('# ?/?')).toBe('G');
    expect(code('# ??/??')).toBe('G');
    expect(code('@')).toBe('G');
    expect(code('m/d/yy')).toBe('D4');
    expect(code('m/d/yy h:mm')).toBe('D4');
    expect(code('mm/dd/yy')).toBe('D4');
    expect(code('d-mmm-yy')).toBe('D1');
    expect(code('dd-mmm-yy')).toBe('D1');
    expect(code('d-mmm')).toBe('D2');
    expect(code('dd-mmm')).toBe('D2');
    expect(code('mmm-yy')).toBe('D3');
    expect(code('mm/dd')).toBe('D5');
    expect(code('h:mm AM/PM')).toBe('D7');
    expect(code('h:mm:ss AM/PM')).toBe('D6');
    expect(code('h:mm')).toBe('D9');
    expect(code('h:mm:ss')).toBe('D8');
    expect(code('[$€-407] #,##0.00')).toBe('C2');
    expect(code('[$-409]#,##0')).toBe(',0');
  });
});

describe('INFO, SHEET and SHEETS', () => {
  it('INFO answers what a browser can', () => {
    const { calc } = setupEvaluator();
    expect(calc('=INFO("numfile")')).toBe(3);
    expect(calc('=INFO("RECALC")')).toBe('Automatic');
    expect(calc('=INFO("release")')).toBe('16.0');
    expect(calc('=INFO("system")')).toBe('pcdos');
    expect(calc('=INFO("directory")')).toBe(err('#N/A'));
    expect(calc('=INFO("bogus")')).toBe(err('#VALUE!'));
  });

  it('SHEET numbers a sheet in tab order', () => {
    const { calc } = setupEvaluator();
    expect(calc('=SHEET()')).toBe(1);
    expect(calc('=SHEET(Sheet3!A1)')).toBe(3);
    expect(calc('=SHEET("sheet2")')).toBe(2);
    expect(calc('=SHEET("Nope")')).toBe(err('#N/A'));
    expect(calc('=SHEET(#REF!)')).toBe(err('#REF!'));
  });

  it('SHEETS counts the sheets of a reference or the workbook', () => {
    const { calc } = setupEvaluator();
    expect(calc('=SHEETS()')).toBe(3);
    expect(calc('=SHEETS(B1:C4)')).toBe(1);
    expect(calc('=SHEETS(Sheet1:Sheet3!A1)')).toBe(3);
    expect(calc('=SHEETS(Sheet2:Sheet3!A1:B2)')).toBe(2);
  });
});

describe('ISFORMULA and FORMULATEXT', () => {
  it('read the formula behind a cell', () => {
    const { calc, host } = setupEvaluator();
    host.setFormula('B1', 'TODAY()', 45000);
    host.set('B2', 5);
    expect(calc('=ISFORMULA(B1)')).toBe(true);
    expect(calc('=ISFORMULA(B2)')).toBe(false);
    expect(calc('=ISFORMULA(B9)')).toBe(false);
    expect(calc('=ISFORMULA(B1:B2)')).toBe(true);
    expect(calc('=ISFORMULA(1)')).toBe(err('#VALUE!'));
    expect(calc('=FORMULATEXT(B1)')).toBe('=TODAY()');
    expect(calc('=FORMULATEXT(B2)')).toBe(err('#N/A'));
    expect(calc('=FORMULATEXT(B9)')).toBe(err('#N/A'));
    expect(calc('=FORMULATEXT(1)')).toBe(err('#N/A'));
    expect(calc('=FORMULATEXT(#REF!)')).toBe(err('#REF!'));
  });
});

describe('in a workbook', () => {
  it('read formulas, sheets and column widths from the engine', () => {
    const { set, get, engine } = setupEngine();
    set('A1', '=SUM(1,2)');
    set('B1', '=FORMULATEXT(A1)');
    set('B2', '=ISFORMULA(A1)');
    set('B3', '=SHEETS()');
    set('B4', '=SHEET(Sheet2!A1)');
    set('B5', '=CELL("width",C1)');
    set('B6', '=CELL("address",Sheet2!C1)');
    expect(get('B1')).toBe('=SUM(1,2)');
    expect(get('B2')).toBe(true);
    expect(get('B3')).toBe(2);
    expect(get('B4')).toBe(2);
    expect(get('B5')).toBe(8);
    expect(get('B6')).toBe('Sheet2!$C$1');
    expect(engine.workbook.sheets).toHaveLength(2);
  });
});
