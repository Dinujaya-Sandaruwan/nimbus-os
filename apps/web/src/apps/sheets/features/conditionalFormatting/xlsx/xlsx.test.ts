import { describe, expect, it } from 'vitest';

import {
  createColorScale,
  createDataBar,
  createIconSet,
  type CfRule,
  type DiffFormat,
} from '../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../shared/model/rangeList';
import { createWorkbook } from '../../../shared/model/workbook';
import type { SheetReadContext, SheetWriteContext } from '../../../shared/ooxml/extension';
import { join, kid, kids, NS, parseXml } from '../../../shared/ooxml/xml';

import { readConditionalFormats, readX14ConditionalFormats } from './read';
import { writeConditionalFormats, writeX14ConditionalFormats } from './write';

const RED: DiffFormat = { fontColor: '#9C0006', fill: { pattern: 'solid', color: '#FFC7CE' } };
const ranges = (sqref: string) => parseSqref(sqref);

/** Writes the rules as the worksheet would hold them, then reads them back. */
function roundTrip(rules: CfRule[]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.conditionalFormats = rules;
  const dxfs: string[] = [];
  const write = {
    workbook,
    sheet,
    index: 0,
    addDxf: (markup: string) => dxfs.push(markup) - 1,
  } as unknown as SheetWriteContext;
  const main = join([writeConditionalFormats(write)]);
  const ext = join([writeX14ConditionalFormats(write)]);
  const xml = `<worksheet xmlns="${NS.main}">${main}${ext ? `<extLst>${ext}</extLst>` : ''}</worksheet>`;
  const root = parseXml(xml)!.documentElement;
  const styles = parseXml(`<dxfs xmlns="${NS.main}">${dxfs.join('')}</dxfs>`)!.documentElement;
  const target = createWorkbook().sheets[0]!;
  const read = { sheet: target, dxfs: kids(styles, 'dxf') } as unknown as SheetReadContext;
  readConditionalFormats(kids(root, 'conditionalFormatting'), read);
  const exts = kids(kid(root, 'extLst'), 'ext');
  if (exts.length) readX14ConditionalFormats(exts, read);
  return { rules: target.conditionalFormats, xml, dxfs };
}

describe('conditional formats in .xlsx', () => {
  it('keeps format rules, their order and their formats', () => {
    const rules: CfRule[] = [
      {
        ranges: ranges('A1:A9'),
        stopIfTrue: true,
        format: RED,
        type: 'cellIs',
        operator: 'between',
        formula1: '1',
        formula2: '$B$1',
      },
      {
        ranges: ranges('A1:A9'),
        stopIfTrue: false,
        format: { bold: true },
        type: 'containsText',
        text: 'ab"c',
      },
      {
        ranges: ranges('B2:B5 D1'),
        stopIfTrue: false,
        format: { italic: false },
        type: 'beginsWith',
        text: '=$C$1',
      },
      {
        ranges: ranges('C1:C3'),
        stopIfTrue: false,
        format: RED,
        type: 'timePeriod',
        period: 'lastWeek',
      },
      {
        ranges: ranges('C1:C3'),
        stopIfTrue: false,
        format: RED,
        type: 'top10',
        rank: 15,
        percent: true,
        bottom: true,
      },
      {
        ranges: ranges('C1:C3'),
        stopIfTrue: false,
        format: RED,
        type: 'aboveAverage',
        below: true,
        equal: true,
        stdDev: 2,
      },
      { ranges: ranges('C1:C3'), stopIfTrue: false, format: RED, type: 'duplicateValues' },
      { ranges: ranges('C1:C3'), stopIfTrue: false, format: RED, type: 'containsBlanks' },
      {
        ranges: ranges('E1:E3'),
        stopIfTrue: false,
        format: RED,
        type: 'expression',
        formula: 'MOD(ROW(),2)=0',
      },
    ];
    const { rules: back, xml } = roundTrip(rules);
    expect(back).toEqual(rules);
    // Rules on the same cells share one element.
    expect(xml.match(/<conditionalFormatting /g)).toHaveLength(4);
    expect(xml).toContain(
      '<formula>NOT(ISERROR(SEARCH(&quot;ab&quot;&quot;c&quot;,A1)))</formula>',
    );
  });

  it('keeps Excel 2010 data bars through the extLst', () => {
    const dataBar = {
      ...createDataBar({ theme: 4, tint: -0.25 }, false),
      min: { type: 'num' as const, value: '-5' },
      negativeSameAsPositive: true,
      axisPosition: 'middle' as const,
      axisColor: '#FF00FF',
      direction: 'rightToLeft' as const,
      showValue: false,
    };
    const rules: CfRule[] = [
      { ranges: ranges('A1:A9'), stopIfTrue: false, type: 'dataBar', dataBar },
      {
        ranges: ranges('B1:B9'),
        stopIfTrue: false,
        type: 'dataBar',
        dataBar: createDataBar('#638EC6'),
      },
    ];
    const { rules: back, xml } = roundTrip(rules);
    expect(back).toEqual(rules);
    expect(xml).toContain('x14:id');
  });

  it('keeps colour scales and icon sets, the newer sets and picked icons in the extLst', () => {
    const custom = createIconSet('3Arrows');
    custom.icons = [{ set: '3Flags', index: 0 }, null, { set: '3Arrows', index: 2 }];
    custom.thresholds[2] = { type: 'num', value: '10', gte: false };
    const rules: CfRule[] = [
      {
        ranges: ranges('A1:A9'),
        stopIfTrue: false,
        type: 'colorScale',
        colorScale: createColorScale('#F8696B', '#63BE7B', '#FFEB84'),
      },
      {
        ranges: ranges('B1:B9'),
        stopIfTrue: false,
        type: 'iconSet',
        iconSet: { ...createIconSet('5Quarters'), reverse: true, showValue: false },
      },
      {
        ranges: ranges('C1:C9'),
        stopIfTrue: false,
        type: 'iconSet',
        iconSet: createIconSet('3Stars'),
      },
      { ranges: ranges('D1:D9'), stopIfTrue: false, type: 'iconSet', iconSet: custom },
      { ranges: ranges('E1:E9'), stopIfTrue: false, format: RED, type: 'uniqueValues' },
    ];
    const { rules: back, xml } = roundTrip(rules);
    expect(back).toEqual(rules);
    expect(xml).toContain('<x14:iconSet iconSet="3Stars"');
  });

  it('reads text rules Excel wrote without a text attribute', () => {
    const xml = `<worksheet xmlns="${NS.main}"><conditionalFormatting sqref="B2:B4"><cfRule type="endsWith" priority="1" operator="endsWith"><formula>RIGHT(B2,LEN("xy"))="xy"</formula></cfRule><cfRule type="unknownThing" priority="2"/></conditionalFormatting></worksheet>`;
    const root = parseXml(xml)!.documentElement;
    const sheet = createWorkbook().sheets[0]!;
    readConditionalFormats(kids(root, 'conditionalFormatting'), {
      sheet,
      dxfs: [],
    } as unknown as SheetReadContext);
    expect(sheet.conditionalFormats).toEqual([
      {
        ranges: ranges('B2:B4'),
        stopIfTrue: false,
        format: undefined,
        type: 'endsWith',
        text: 'xy',
      },
    ]);
  });
});
