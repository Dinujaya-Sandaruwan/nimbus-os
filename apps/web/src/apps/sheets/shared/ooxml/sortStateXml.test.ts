import { describe, expect, it } from 'vitest';

import type { SortState } from '../model/sort';

import { readRef, readSortState, refAttr, writeSortState } from './sortStateXml';
import { NS, parseXml } from './xml';

function parse(markup: string): Element {
  const doc = parseXml(markup.replace(/^<(\w+)/, `<$1 xmlns="${NS.main}"`));
  if (!doc) throw new Error(markup);
  return doc.documentElement;
}

/** Writes `state` and reads it back, with the dxfs it added. */
function roundTrip(state: SortState) {
  const dxfs: string[] = [];
  const markup = writeSortState(state, (dxf) => dxfs.push(dxf) - 1);
  return { markup, dxfs, read: readSortState(parse(markup), dxfs.map(parse)) };
}

describe('sortState', () => {
  it('writes ranges as ref attributes do', () => {
    expect(refAttr({ top: 1, left: 0, bottom: 9, right: 3 })).toBe('A2:D10');
    expect(refAttr({ top: 0, left: 2, bottom: 0, right: 2 })).toBe('C1');
    expect(readRef('$A$2:$D$10')).toEqual({ top: 1, left: 0, bottom: 9, right: 3 });
    expect(readRef('nonsense')).toBeUndefined();
  });

  it('reads a sort as Excel writes it', () => {
    const dxf = parse(
      '<dxf><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor rgb="FFFFFF00"/></patternFill></fill></dxf>',
    );
    const node = parse(
      '<sortState ref="A2:C20" caseSensitive="1">' +
        '<sortCondition descending="1" ref="B2:B20"/>' +
        '<sortCondition sortBy="cellColor" ref="A2:A20" dxfId="0"/>' +
        '<sortCondition ref="C2:C20" customList="Sun,Mon,Tue,Wed,Thu,Fri,Sat"/>' +
        '</sortState>',
    );
    expect(readSortState(node, [dxf])).toEqual({
      range: { top: 1, left: 0, bottom: 19, right: 2 },
      byColumns: false,
      caseSensitive: true,
      conditions: [
        { ref: { top: 1, left: 1, bottom: 19, right: 1 }, descending: true, sortBy: 'value' },
        {
          ref: { top: 1, left: 0, bottom: 19, right: 0 },
          descending: false,
          sortBy: 'cellColor',
          color: '#FFFF00',
        },
        {
          ref: { top: 1, left: 2, bottom: 19, right: 2 },
          descending: false,
          sortBy: 'value',
          customList: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        },
      ],
    });
  });

  it('round-trips every kind of level, colours through dxfs', () => {
    const state: SortState = {
      range: { top: 0, left: 1, bottom: 4, right: 9 },
      byColumns: true,
      caseSensitive: false,
      conditions: [
        { ref: { top: 0, left: 1, bottom: 0, right: 9 }, descending: false, sortBy: 'value' },
        {
          ref: { top: 1, left: 1, bottom: 1, right: 9 },
          descending: true,
          sortBy: 'fontColor',
          color: { theme: 5, tint: -0.25 },
        },
        {
          ref: { top: 2, left: 1, bottom: 2, right: 9 },
          descending: false,
          sortBy: 'cellColor',
          color: null,
        },
        {
          ref: { top: 3, left: 1, bottom: 3, right: 9 },
          descending: false,
          sortBy: 'icon',
          iconSet: '3TrafficLights1',
          iconId: 2,
        },
      ],
    };
    const { markup, dxfs, read } = roundTrip(state);
    expect(markup).toContain('<sortState columnSort="1" ref="B1:J5">');
    expect(dxfs).toEqual(['<dxf><font><color theme="5" tint="-0.25"/></font></dxf>']);
    expect(read).toEqual(state);
  });

  it('skips what it cannot read', () => {
    expect(readSortState(parse('<sortState/>'), [])).toBeUndefined();
    const node = parse(
      '<sortState ref="A1:A5"><sortCondition sortBy="bogus" ref="A1:A5"/><sortCondition/></sortState>',
    );
    expect(readSortState(node, [])?.conditions).toEqual([
      { ref: { top: 0, left: 0, bottom: 4, right: 0 }, descending: false, sortBy: 'value' },
    ]);
  });
});
