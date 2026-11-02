import { describe, expect, it } from 'vitest';

import { getCell } from '../../../shared/model/cells';
import { DEFAULT_STYLE, getStyle } from '../../../shared/model/styles';
import type { Workbook } from '../../../shared/model/workbook';
import { excelPackage, worksheet } from '../testPackage';

import { readXlsx } from '../index';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

/** styles.xml as Excel writes it: Calibri 11 in Text 1, then the styles cells use. */
const EXCEL_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${MAIN}">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="0.000%"/></numFmts>
  <fonts count="3">
    <font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font>
    <font><b/><i/><u/><strike/><sz val="14"/><color theme="4" tint="-0.249977111117893"/><name val="Cambria"/></font>
    <font><b val="0"/><u val="double"/><vertAlign val="superscript"/><sz val="9"/><color rgb="FFFF0000"/><name val="Arial"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor theme="5" tint="0.79998168889431442"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="lightUp"><fgColor indexed="10"/><bgColor rgb="FFFFFF00"/></patternFill></fill>
    <fill><gradientFill degree="90"><stop position="0"><color rgb="FF00FF00"/></stop><stop position="1"><color theme="0"/></stop></gradientFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border diagonalUp="1"><left style="thin"><color indexed="64"/></left><right style="medium"><color rgb="FF0000FF"/></right><top style="dashed"/><bottom style="double"><color theme="3"/></bottom><diagonal style="hair"><color auto="1"/></diagonal></border>
    <border><start style="thick"/><end style="dotted"/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="14" fontId="2" fillId="3" borderId="2" xfId="0"><alignment horizontal="center" vertical="top" wrapText="1" indent="2" textRotation="135"/><protection locked="0" hidden="1"/></xf>
    <xf numFmtId="4" fontId="0" fillId="4" borderId="0" xfId="0"><alignment horizontal="bogus" shrinkToFit="1" textRotation="255"/></xf>
    <xf numFmtId="999" fontId="9" fillId="9" borderId="9" xfId="0"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  <dxfs count="1"><dxf><font><b/></font></dxf></dxfs>
  <colors><indexedColors>${'<rgbColor rgb="FF000000"/>'.repeat(10)}<rgbColor rgb="FF123456"/></indexedColors></colors>
</styleSheet>`;

const THEME = `<?xml version="1.0"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Custom">
<a:themeElements><a:clrScheme name="Custom">
<a:dk1><a:sysClr val="windowText" lastClr="111111"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FEFEFE"/></a:lt1>
<a:dk2><a:srgbClr val="222222"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2>
<a:accent1><a:srgbClr val="AA0000"/></a:accent1>
</a:clrScheme><a:fontScheme name="Custom"><a:majorFont><a:latin typeface="Georgia"/></a:majorFont><a:minorFont><a:latin typeface="Verdana"/></a:minorFont></a:fontScheme>
</a:themeElements></a:theme>`;

const styleAt = (workbook: Workbook, row: number, col: number) =>
  getStyle(workbook.styles, getCell(workbook.sheets[0]!, row, col)?.style);

describe('readXlsx: styles and themes', () => {
  const cells = worksheet(
    `<sheetPr><tabColor theme="4" tint="0.4"/></sheetPr><sheetData><row r="1">
      <c r="A1" s="0"><v>1</v></c><c r="B1" s="1"><v>2</v></c><c r="C1" s="2"><v>3</v></c>
      <c r="D1" s="3"><v>4</v></c><c r="E1" s="4"><v>5</v></c><c r="F1" s="5"/><c r="G1" s="77"><v>7</v></c>
    </row></sheetData>`,
  );
  const open = () =>
    readXlsx(
      excelPackage(
        { Styled: cells },
        { parts: { 'xl/styles.xml': EXCEL_STYLES, 'xl/theme/theme1.xml': THEME } },
      ),
    );

  it('reads fonts, solid fills, borders and custom number formats', async () => {
    const { workbook } = await open();
    expect(getCell(workbook.sheets[0]!, 0, 0)?.style).toBeUndefined();
    expect(styleAt(workbook, 0, 1)).toEqual({
      ...DEFAULT_STYLE,
      fontName: 'Cambria',
      fontSize: 14,
      bold: true,
      italic: true,
      underline: 'single',
      strike: true,
      fontColor: { theme: 4, tint: -0.249977111117893 },
      fill: { pattern: 'solid', color: { theme: 5, tint: 0.79998168889431442 } },
      borderLeft: { style: 'thin', color: '#000000' },
      borderRight: { style: 'medium', color: '#0000FF' },
      borderTop: { style: 'dashed', color: '#000000' },
      borderBottom: { style: 'double', color: { theme: 3 } },
      borderDiagonalUp: { style: 'hair', color: '#000000' },
      numFmt: '0.000%',
    });
  });

  it('reads patterns, indexed colours, alignment and protection', async () => {
    const { workbook } = await open();
    expect(styleAt(workbook, 0, 2)).toEqual({
      ...DEFAULT_STYLE,
      fontName: 'Arial',
      fontSize: 9,
      underline: 'double',
      vertAlign: 'superscript',
      fontColor: '#FF0000',
      // indexedColors in the file replace Excel's palette.
      fill: { pattern: 'lightUp', color: '#FFFF00', patternColor: '#123456' },
      borderLeft: { style: 'thick', color: '#000000' },
      borderRight: { style: 'dotted', color: '#000000' },
      numFmt: 'm/d/yyyy',
      hAlign: 'center',
      vAlign: 'top',
      wrap: true,
      indent: 2,
      rotation: -45,
      locked: false,
      hidden: true,
    });
    const odd = styleAt(workbook, 0, 3);
    expect(odd.fill).toEqual({
      pattern: 'solid',
      color: '#00FF00',
      gradient: {
        type: 'linear',
        degree: 90,
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        stops: [
          { position: 0, color: '#00FF00' },
          { position: 1, color: { theme: 0 } },
        ],
      },
    });
    expect([odd.hAlign, odd.shrink, odd.rotation, odd.numFmt]).toEqual([
      'general',
      true,
      255,
      '#,##0.00',
    ]);
  });

  it('falls back to Normal for parts and styles the file doesn’t have', async () => {
    const { workbook } = await open();
    expect(styleAt(workbook, 0, 4)).toEqual(DEFAULT_STYLE);
    expect(getCell(workbook.sheets[0]!, 0, 5)).toBeUndefined();
    expect(styleAt(workbook, 0, 6)).toEqual(DEFAULT_STYLE);
  });

  it('reads the theme and the tab colour', async () => {
    const { workbook } = await open();
    expect(workbook.theme.name).toBe('Custom');
    expect(workbook.theme.fonts).toEqual({ major: 'Georgia', minor: 'Verdana' });
    expect(workbook.theme.colors).toMatchObject({
      dk1: '#111111',
      lt1: '#fefefe',
      dk2: '#222222',
      accent1: '#aa0000',
      accent2: '#ed7d31',
    });
    expect(workbook.sheets[0]!.tabColor).toEqual({ theme: 4, tint: 0.4 });
  });

  it('gives cells LibreOffice’s default style when it isn’t Calibri 11', async () => {
    const styles = `<?xml version="1.0"?><styleSheet xmlns="${MAIN}">
      <fonts count="2"><font><sz val="10"/><name val="Arial"/><family val="2"/></font><font><b val="true"/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font></fonts>
      <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
      <borders count="1"><border diagonalUp="false" diagonalDown="false"><left/><right/><top/><bottom/><diagonal/></border></borders>
      <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="true"/></cellXfs>
    </styleSheet>`;
    const xml = worksheet(
      '<sheetPr filterMode="false"><tabColor rgb="FF00B050"/></sheetPr><sheetData><row r="1"><c r="A1"><v>1</v></c><c r="B1" s="1"><v>2</v></c></row></sheetData>',
    );
    const { workbook } = await readXlsx(
      excelPackage({ Sheet1: xml }, { parts: { 'xl/styles.xml': styles } }),
    );
    expect(styleAt(workbook, 0, 0)).toEqual({ ...DEFAULT_STYLE, fontName: 'Arial', fontSize: 10 });
    expect(styleAt(workbook, 0, 1)).toEqual({
      ...DEFAULT_STYLE,
      fontName: 'Arial',
      fontSize: 10,
      bold: true,
      fontColor: '#000000',
    });
    expect(workbook.sheets[0]!.tabColor).toBe('#00B050');
    expect(workbook.theme.name).toBe('Office Theme');
  });
});
