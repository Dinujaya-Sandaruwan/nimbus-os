import { describe, expect, it } from 'vitest';

import type { DiffFormat } from '../model/conditionalFormat';

import { dxfXml, readDxf } from './dxf';
import { parseXml } from './xml';

const parse = (markup: string) => parseXml(markup)?.documentElement ?? undefined;

describe('differential formats', () => {
  it('read what Excel writes for its presets', () => {
    expect(
      readDxf(
        parse(
          '<dxf><font><color rgb="FF9C0006"/></font><fill><patternFill><bgColor rgb="FFFFC7CE"/></patternFill></fill></dxf>',
        ),
      ),
    ).toEqual({ fontColor: '#9C0006', fill: { pattern: 'solid', color: '#FFC7CE' } });
    expect(readDxf(parse('<dxf><font><b/><i val="0"/><u/></font></dxf>'))).toEqual({
      bold: true,
      italic: false,
      underline: 'single',
    });
    expect(
      readDxf(
        parse(
          '<dxf><numFmt numFmtId="10" formatCode="0.00%"/><border><start style="thin"><color theme="5" tint="-0.25"/></start><bottom style="none"/></border></dxf>',
        ),
      ),
    ).toEqual({
      numFmt: '0.00%',
      borderLeft: { style: 'thin', color: { theme: 5, tint: -0.25 } },
    });
  });

  it('write formats that read back the same', () => {
    const formats: DiffFormat[] = [
      { fontColor: '#006100', fill: { pattern: 'solid', color: '#C6EFCE' } },
      { bold: false, strike: true, underline: 'double', numFmt: '0.0' },
      {
        fill: { pattern: 'lightUp', color: { theme: 4 }, patternColor: '#FF0000' },
        borderTop: { style: 'thin', color: '#FF0000' },
        borderRight: { style: 'dashed', color: '#000000' },
      },
      {},
    ];
    for (const format of formats) expect(readDxf(parse(dxfXml(format)))).toEqual(format);
    expect(dxfXml({ bold: true, fill: { pattern: 'solid', color: '#FFEB9C' } })).toBe(
      '<dxf><font><b/></font><fill><patternFill><bgColor rgb="FFFFEB9C"/></patternFill></fill></dxf>',
    );
  });
});
