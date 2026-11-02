import { describe, expect, it } from 'vitest';

import type { AutoFilter } from '../model/filter';

import { readAutoFilter, writeAutoFilter } from './autoFilterXml';
import { NS, parseXml } from './xml';

function parse(markup: string): Element {
  const doc = parseXml(markup.replace(/^<(\w+)/, `<$1 xmlns="${NS.main}"`));
  if (!doc) throw new Error(markup);
  return doc.documentElement;
}

function roundTrip(filter: AutoFilter) {
  const dxfs: string[] = [];
  const markup = writeAutoFilter(filter, (dxf) => dxfs.push(dxf) - 1);
  return { markup, dxfs, read: readAutoFilter(parse(markup), dxfs.map(parse)) };
}

describe('autoFilter', () => {
  it('reads filters as Excel writes them', () => {
    const node = parse(
      '<autoFilter ref="A1:F30">' +
        '<filterColumn colId="0"><filters blank="1"><filter val="East"/><filter val="West"/>' +
        '<dateGroupItem year="2024" month="3" dateTimeGrouping="month"/></filters></filterColumn>' +
        '<filterColumn colId="1"><customFilters and="1"><customFilter operator="greaterThanOrEqual" val="10"/>' +
        '<customFilter operator="lessThan" val="20"/></customFilters></filterColumn>' +
        '<filterColumn colId="2"><top10 top="0" percent="1" val="5" filterVal="3"/></filterColumn>' +
        '<filterColumn colId="3"><dynamicFilter type="aboveAverage" val="42.5"/></filterColumn>' +
        '<filterColumn colId="4" showButton="0"/>' +
        '<filterColumn colId="5"><colorFilter dxfId="0" cellColor="0"/></filterColumn>' +
        '<sortState ref="A2:F30"><sortCondition ref="B2:B30"/></sortState>' +
        '</autoFilter>',
    );
    const font = parse('<dxf><font><color rgb="FFC00000"/></font></dxf>');
    expect(readAutoFilter(node, [font])).toEqual({
      range: { top: 0, left: 0, bottom: 29, right: 5 },
      columns: [
        {
          col: 0,
          criteria: {
            kind: 'values',
            values: ['East', 'West'],
            blank: true,
            dates: [{ grouping: 'month', year: 2024, month: 3 }],
          },
        },
        {
          col: 1,
          criteria: {
            kind: 'custom',
            and: true,
            conditions: [
              { operator: 'greaterThanOrEqual', value: '10' },
              { operator: 'lessThan', value: '20' },
            ],
          },
        },
        {
          col: 2,
          criteria: { kind: 'top10', top: false, percent: true, value: 5, filterValue: 3 },
        },
        { col: 3, criteria: { kind: 'dynamic', type: 'aboveAverage', value: 42.5 } },
        { col: 4, hiddenButton: true },
        { col: 5, criteria: { kind: 'color', cellColor: false, color: '#C00000' } },
      ],
      sort: {
        range: { top: 1, left: 0, bottom: 29, right: 5 },
        byColumns: false,
        caseSensitive: false,
        conditions: [
          { ref: { top: 1, left: 1, bottom: 29, right: 1 }, descending: false, sortBy: 'value' },
        ],
      },
    });
  });

  it('round-trips every kind of criteria', () => {
    const filter: AutoFilter = {
      range: { top: 2, left: 1, bottom: 50, right: 8 },
      columns: [
        { col: 7, criteria: { kind: 'icon', iconSet: '3Arrows', iconId: 1 } },
        { col: 0, criteria: { kind: 'values', values: [], blank: true, dates: [] } },
        {
          col: 1,
          criteria: {
            kind: 'custom',
            and: false,
            conditions: [{ operator: 'equal', value: 'a*' }],
          },
        },
        { col: 2, criteria: { kind: 'top10', top: true, percent: false, value: 10 } },
        {
          col: 3,
          criteria: { kind: 'dynamic', type: 'thisMonth', value: 45566, maxValue: 45597 },
        },
        { col: 4, criteria: { kind: 'color', cellColor: true, color: { theme: 4 } } },
        { col: 5, criteria: { kind: 'color', cellColor: true, color: null } },
        { col: 6, hiddenButton: true },
      ],
    };
    const { markup, dxfs, read } = roundTrip(filter);
    expect(markup).toMatch(/^<autoFilter ref="B3:I51"><filterColumn colId="0">/);
    expect(dxfs).toHaveLength(2);
    expect(read).toEqual({ ...filter, columns: [...filter.columns].sort((a, b) => a.col - b.col) });
  });

  it('leaves out columns with nothing to keep', () => {
    const node = parse(
      '<autoFilter ref="A1:B9"><filterColumn colId="1"/><filterColumn colId="0"><dynamicFilter type="null"/></filterColumn></autoFilter>',
    );
    expect(readAutoFilter(node, [])).toEqual({
      range: { top: 0, left: 0, bottom: 8, right: 1 },
      columns: [],
    });
    expect(readAutoFilter(parse('<autoFilter/>'), [])).toBeUndefined();
  });
});
