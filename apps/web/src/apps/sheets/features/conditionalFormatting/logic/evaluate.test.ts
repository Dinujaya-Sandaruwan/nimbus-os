import { describe, expect, it } from 'vitest';

import { setupEngine } from '../../../shared/engine/engineTestUtils';
import { dateToSerial } from '../../../shared/format/dates';
import type { CfRule, DiffFormat } from '../../../shared/model/conditionalFormat';
import { createDataBar, createIconSet } from '../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../shared/model/rangeList';
import type { CellValue } from '../../../shared/model/values';

import { createCfEvaluator } from './evaluate';

const RED: DiffFormat = { fontColor: '#9C0006', fill: { pattern: 'solid', color: '#FFC7CE' } };
const BOLD: DiffFormat = { bold: true };

/** A sheet with `values` down column A from A1, and the rules on it. */
function setup(values: CellValue[], rules: CfRule[], today = 0) {
  const { engine, workbook, set } = setupEngine();
  values.forEach((value, i) => {
    if (value !== null) set(`A${String(i + 1)}`, value);
  });
  const sheet = workbook.sheets[0]!;
  sheet.conditionalFormats = rules;
  const look = createCfEvaluator(sheet, {
    evaluate: (formula, at, base) => engine.evaluate(sheet.id, formula, at, base),
    today,
  });
  const hits = (fn: (row: number) => unknown) => values.map((_, row) => Boolean(fn(row)));
  return { look, set, hits, engine };
}

const ranges = parseSqref('A1:A10');

describe('conditional formatting', () => {
  it('compares cell values as Excel does, blanks counting as 0', () => {
    const { look, hits } = setup(
      [3, 7, null, 'abc', 5],
      [
        {
          type: 'cellIs',
          operator: 'lessThan',
          formula1: '5',
          ranges,
          stopIfTrue: false,
          format: RED,
        },
      ],
    );
    expect(hits((row) => look(row, 0)?.format)).toEqual([true, false, true, false, false]);
    expect(look(0, 0)).toEqual({ format: RED });
  });

  it('reads Between either way round and formulas relative to the first cell', () => {
    const { look, hits, set } = setup(
      [1, 5, 9, 12],
      [
        {
          type: 'cellIs',
          operator: 'between',
          formula1: '10',
          formula2: '4',
          ranges,
          stopIfTrue: false,
          format: RED,
        },
      ],
    );
    expect(hits((row) => look(row, 0))).toEqual([false, true, true, false]);
    set('B1', 1);
    set('B2', 6);
    const relative = setup(
      [1, 5],
      [
        {
          type: 'cellIs',
          operator: 'greaterThan',
          formula1: 'B1',
          ranges,
          stopIfTrue: false,
          format: RED,
        },
      ],
    );
    relative.set('B1', 0);
    relative.set('B2', 6);
    expect(relative.hits((row) => relative.look(row, 0))).toEqual([true, false]);
  });

  it('works out formula rules at each cell', () => {
    const { look, hits } = setup(
      [1, 2, 3, 4],
      [{ type: 'expression', formula: 'MOD($A1,2)=0', ranges, stopIfTrue: false, format: BOLD }],
    );
    expect(hits((row) => look(row, 0))).toEqual([false, true, false, true]);
  });

  it('finds text as SEARCH does, wildcards and all, and blanks and errors', () => {
    const rule = (type: CfRule['type'], text = 'a?c'): CfRule =>
      ({ type, text, ranges, stopIfTrue: false, format: BOLD }) as CfRule;
    const values: CellValue[] = ['xABCx', 'abd', null, '  ', '=1/0'];
    const test = (r: CfRule) => {
      const { look, hits } = setup(values, [r]);
      return hits((row) => look(row, 0));
    };
    expect(test(rule('containsText'))).toEqual([true, false, false, false, false]);
    expect(test(rule('notContainsText'))).toEqual([false, true, true, true, true]);
    expect(test(rule('beginsWith', 'AB'))).toEqual([false, true, false, false, false]);
    expect(test(rule('endsWith', 'X'))).toEqual([true, false, false, false, false]);
    expect(test(rule('containsBlanks'))).toEqual([false, false, true, true, false]);
    expect(test(rule('containsErrors'))).toEqual([false, false, false, false, true]);
  });

  it('marks dates in A Date Occurring’s periods, weeks from Sunday', () => {
    // Wednesday 14 October 2026.
    const today = dateToSerial(2026, 10, 14)!;
    const days = [-1, 0, 1, -6, -7, -3, 3, -4, 4, 11].map((d) => today + d + 0.5);
    const test = (period: string) => {
      const { look, hits } = setup(
        days,
        [{ type: 'timePeriod', period, ranges, stopIfTrue: false, format: BOLD } as CfRule],
        today,
      );
      return hits((row) => look(row, 0));
    };
    expect(test('yesterday')).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(test('last7Days')).toEqual([
      true,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      false,
    ]);
    expect(test('thisWeek')).toEqual([
      true,
      true,
      true,
      false,
      false,
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(test('lastWeek')).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(test('nextWeek')).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(test('thisMonth')).toEqual([true, true, true, true, true, true, true, true, true, true]);
  });

  it('finds duplicates ignoring case, with text that reads as a number', () => {
    const { look, hits } = setup(
      ['Apple', 'apple', 1, '1', 'pear', null],
      [{ type: 'duplicateValues', ranges, stopIfTrue: false, format: BOLD }],
    );
    expect(hits((row) => look(row, 0))).toEqual([true, true, true, true, false, false]);
  });

  it('ranks the top and bottom, ties included', () => {
    const values = [10, 50, 50, 20, 30, 'x'];
    const top = (rank: number, percent = false, bottom = false) => {
      const { look, hits } = setup(values, [
        { type: 'top10', rank, percent, bottom, ranges, stopIfTrue: false, format: BOLD },
      ]);
      return hits((row) => look(row, 0));
    };
    expect(top(1)).toEqual([false, true, true, false, false, false]);
    expect(top(2, false, true)).toEqual([true, false, false, true, false, false]);
    // 10% of 5 numbers rounds down to none, and at least one is marked.
    expect(top(10, true)).toEqual([false, true, true, false, false, false]);
  });

  it('marks values above and below the average and its deviations', () => {
    const values = [2, 4, 4, 4, 5, 5, 7, 9];
    const avg = (below: boolean, stdDev = 0, equal = false) => {
      const { look, hits } = setup(values, [
        { type: 'aboveAverage', below, stdDev, equal, ranges, stopIfTrue: false, format: BOLD },
      ]);
      return hits((row) => look(row, 0));
    };
    expect(avg(false)).toEqual([false, false, false, false, false, false, true, true]);
    expect(avg(true, 0, true)).toEqual([true, true, true, true, true, true, false, false]);
    // Mean 5, population deviation 2.
    expect(avg(false, 1)).toEqual([false, false, false, false, false, false, false, true]);
  });

  it('combines rules by priority and stops at Stop If True', () => {
    const rules: CfRule[] = [
      {
        type: 'cellIs',
        operator: 'greaterThan',
        formula1: '5',
        ranges,
        stopIfTrue: false,
        format: RED,
      },
      {
        type: 'cellIs',
        operator: 'greaterThan',
        formula1: '1',
        ranges,
        stopIfTrue: true,
        format: { ...BOLD, fontColor: '#000000' },
      },
      { type: 'dataBar', dataBar: createDataBar('#638EC6'), ranges, stopIfTrue: false },
    ];
    const { look } = setup([9, 3, 0], rules);
    expect(look(0, 0)).toEqual({ format: { ...RED, bold: true } });
    expect(look(1, 0)?.format).toEqual({ bold: true, fontColor: '#000000' });
    expect(look(1, 0)?.bar).toBeUndefined();
    expect(look(2, 0)?.bar).toMatchObject({ start: 0, end: 0 });
    expect(look(5, 3)).toBeUndefined();
  });

  it('draws data bars from zero, and either side of an axis', () => {
    const bar = createDataBar('#638EC6');
    const { look } = setup(
      [10, 5, 0],
      [{ type: 'dataBar', dataBar: bar, ranges, stopIfTrue: false }],
    );
    expect(look(1, 0)?.bar).toMatchObject({
      start: 0,
      end: 0.5,
      color: '#638EC6',
      border: '#638EC6',
    });
    const negative = setup(
      [-10, 30, -5],
      [{ type: 'dataBar', dataBar: bar, ranges, stopIfTrue: false }],
    );
    expect(negative.look(0, 0)?.bar).toMatchObject({
      start: 0,
      end: 0.25,
      axis: 0.25,
      color: '#FF0000',
      fadeLeft: true,
    });
    expect(negative.look(1, 0)?.bar).toMatchObject({ start: 0.25, end: 1 });
    expect(negative.look(2, 0)?.bar).toMatchObject({ start: 0.125, end: 0.25 });
    const rtl = setup(
      [10, 5],
      [
        {
          type: 'dataBar',
          dataBar: { ...bar, direction: 'rightToLeft', showValue: false },
          ranges,
          stopIfTrue: false,
        },
      ],
    );
    expect(rtl.look(1, 0)).toMatchObject({
      bar: { start: 0.5, end: 1, fadeLeft: true },
      hideValue: true,
    });
  });

  it('blends colour scales between their stops', () => {
    const { look } = setup(
      [0, 50, 100, 25],
      [
        {
          type: 'colorScale',
          colorScale: {
            stops: [
              { cfvo: { type: 'min' }, color: '#000000' },
              { cfvo: { type: 'percentile', value: '50' }, color: '#FF0000' },
              { cfvo: { type: 'max' }, color: '#FFFFFF' },
            ],
          },
          ranges,
          stopIfTrue: false,
        },
      ],
    );
    const fill = (row: number) => look(row, 0)?.format?.fill?.color;
    // The 50th percentile of 0, 25, 50 and 100 is 37.5.
    expect([fill(0), fill(2), fill(3)]).toEqual(['#000000', '#FFFFFF', '#AA0000']);
  });

  it('picks icons by threshold, reversed or one by one', () => {
    const set = createIconSet('3Arrows');
    const values = [0, 33, 34, 67, 100, 'x'];
    const icons = (iconSet = set) => {
      const { look } = setup(values, [{ type: 'iconSet', iconSet, ranges, stopIfTrue: false }]);
      return values.map((_, row) => look(row, 0)?.icon?.index);
    };
    expect(icons()).toEqual([0, 1, 1, 2, 2, undefined]);
    expect(icons({ ...set, reverse: true })).toEqual([2, 1, 1, 0, 0, undefined]);
    expect(
      icons({ ...set, icons: [null, { set: '3Flags', index: 1 }, { set: '3Flags', index: 2 }] }),
    ).toEqual([undefined, 1, 1, 2, 2, undefined]);
  });
});
