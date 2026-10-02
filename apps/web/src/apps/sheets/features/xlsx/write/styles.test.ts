import { describe, expect, it } from 'vitest';

import { getCell, putCell } from '../../../shared/model/cells';
import { DEFAULT_STYLE, getStyle, styleId, type CellStyle } from '../../../shared/model/styles';
import { createWorkbook } from '../../../shared/model/workbook';
import { unzipParts } from '../testPackage';

import { readXlsx, writeXlsx } from '../index';

const STYLES: Partial<CellStyle>[] = [
  { bold: true, italic: true, fontColor: '#FF0000', fontSize: 14, fontName: 'Arial' },
  { underline: 'double', strike: true, vertAlign: 'superscript', fontColor: { theme: 4 } },
  { underline: 'single', fill: { pattern: 'solid', color: { theme: 5, tint: 0.3999 } } },
  { fill: { pattern: 'darkGrid', color: '#FFFF00', patternColor: '#0000FF' } },
  {
    fill: {
      pattern: 'solid',
      color: '#FFFFFF',
      gradient: {
        type: 'linear',
        degree: 45,
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        stops: [
          { position: 0, color: '#FFFFFF' },
          { position: 1, color: { theme: 4 } },
        ],
      },
    },
  },
  {
    fill: {
      pattern: 'solid',
      color: '#FF0000',
      gradient: {
        type: 'path',
        degree: 0,
        left: 0.5,
        right: 0.5,
        top: 0.5,
        bottom: 0.5,
        stops: [
          { position: 0, color: '#FF0000' },
          { position: 1, color: '#0000FF' },
        ],
      },
    },
  },
  {
    borderTop: { style: 'thin', color: '#000000' },
    borderBottom: { style: 'double', color: { theme: 1 } },
    borderLeft: { style: 'mediumDashDot', color: '#00FF00' },
    borderRight: { style: 'thick', color: '#123456' },
    borderDiagonalUp: { style: 'thin', color: '#FF0000' },
    borderDiagonalDown: { style: 'thin', color: '#FF0000' },
  },
  { hAlign: 'center', vAlign: 'top', wrap: true, rotation: 45 },
  { hAlign: 'right', indent: 2, rotation: -30, shrink: true },
  { rotation: 255, vAlign: 'center', readingOrder: 'rtl' },
  { numFmt: '0.00%', locked: false, hidden: true },
  { numFmt: '#,##0.000 "kg"' },
  { numFmt: 'yyyy-mm-dd hh:mm', bold: true },
];

describe('writeXlsx: styles', () => {
  it('saves cell, row and column styles that read back the same', async () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0]!;
    const wanted = STYLES.map((patch) => ({ ...DEFAULT_STYLE, ...patch }));
    wanted.forEach((style, row) => {
      putCell(sheet, row, 0, { value: row, style: styleId(workbook.styles, style) });
    });
    sheet.colStyles.set(3, styleId(workbook.styles, wanted[0]!));
    sheet.rowStyles.set(20, styleId(workbook.styles, wanted[3]!));

    const read = (await readXlsx(writeXlsx(workbook))).workbook;
    const back = read.sheets[0]!;
    wanted.forEach((style, row) => {
      expect(getStyle(read.styles, getCell(back, row, 0)?.style)).toEqual(style);
    });
    expect(getStyle(read.styles, back.colStyles.get(3))).toEqual(wanted[0]);
    expect(getStyle(read.styles, back.rowStyles.get(20))).toEqual(wanted[3]);
  });

  it('writes each font, fill, border and format once', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0]!;
    const bold = styleId(workbook.styles, { ...DEFAULT_STYLE, bold: true });
    const boldPercent = styleId(workbook.styles, { ...DEFAULT_STYLE, bold: true, numFmt: '0%' });
    const custom = styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: '0.0 "x"' });
    const customRed = styleId(workbook.styles, {
      ...DEFAULT_STYLE,
      numFmt: '0.0 "x"',
      fill: { pattern: 'solid', color: '#FF0000' },
    });
    for (const [row, style] of [bold, boldPercent, custom, customRed, bold].entries())
      putCell(sheet, row, 0, { value: 1, style });
    // A style no cell uses isn't written.
    styleId(workbook.styles, { ...DEFAULT_STYLE, italic: true });

    const xml = unzipParts(writeXlsx(workbook))['xl/styles.xml']!;
    expect(xml).toContain(
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0 &quot;x&quot;"/></numFmts>',
    );
    expect(xml).toContain(
      '<fonts count="2"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font><font><b/>',
    );
    expect(xml).toMatch(
      /<fills count="3"><fill><patternFill patternType="none"\/><\/fill><fill><patternFill patternType="gray125"\/>/,
    );
    expect(xml).toContain('<borders count="1">');
    expect(xml).toContain('<cellXfs count="5">');
    expect(xml).toContain('numFmtId="9" fontId="1"');
    expect(xml).not.toContain('<i/>');
    const sheetXml = unzipParts(writeXlsx(workbook))['xl/worksheets/sheet1.xml']!;
    expect(sheetXml).toContain('<c r="A1" s="1">');
    expect(sheetXml).toContain('<c r="A5" s="1">');
  });

  it('writes alignment and protection only when they differ from Normal', () => {
    const workbook = createWorkbook();
    const style = styleId(workbook.styles, {
      ...DEFAULT_STYLE,
      hAlign: 'general',
      indent: 1,
      rotation: -90,
      locked: false,
    });
    putCell(workbook.sheets[0]!, 0, 0, { value: 1, style });
    const xml = unzipParts(writeXlsx(workbook))['xl/styles.xml']!;
    expect(xml).toContain(
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1" applyProtection="1"><alignment horizontal="left" textRotation="180" indent="1"/><protection locked="0"/></xf>',
    );
  });
});
