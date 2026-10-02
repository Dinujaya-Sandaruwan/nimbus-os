import { describe, expect, it } from 'vitest';

import { dateToSerial } from '../../shared/format/dates';
import { createPivotTable, type PivotCache, type PivotFieldGroup } from '../../shared/model/pivot';
import {
  defaultGroupSpec,
  groupField,
  groupLabels,
  groupValue,
  type GroupSpec,
  refreshGroups,
  ungroupField,
} from './group';

const day = (y: number, m: number, d: number) => dateToSerial(y, m, d)!;

function dateGroup(by: PivotFieldGroup['by'], interval = 1): PivotFieldGroup {
  return {
    base: 0,
    by,
    start: day(2024, 1, 1),
    end: day(2025, 1, 1),
    autoStart: true,
    autoEnd: true,
    interval,
  };
}

function cache(): PivotCache {
  return {
    id: 1,
    source: { type: 'range', sheet: 'Sheet1', range: { top: 0, left: 0, bottom: 3, right: 1 } },
    fields: [{ name: 'Date', numFmt: 'm/d/yyyy' }, { name: 'Sales' }],
    records: [
      [day(2024, 2, 5), 10],
      [day(2024, 11, 20), 25],
      [day(2025, 3, 1), 7],
    ],
    refreshOnLoad: false,
  };
}

describe('pivot grouping', () => {
  it('labels number ranges as Excel does', () => {
    const group: PivotFieldGroup = { ...dateGroup('range', 10), start: 0, end: 100 };
    expect(groupValue(group, 5)).toEqual({ label: '0-9', order: 0 });
    expect(groupValue(group, 19.5)).toEqual({ label: '10-19', order: 1 });
    expect(groupValue(group, -1)?.label).toBe('<0');
    expect(groupValue(group, 101)?.label).toBe('>100');
    expect(groupValue({ ...group, interval: 0.5, start: 1, end: 3 }, 1.7)?.label).toBe('1.5-2');
    expect(groupValue(group, 'x')).toBeUndefined();
  });

  it('labels date units as Excel does', () => {
    const date = day(2024, 2, 5) + 0.75;
    expect(groupValue(dateGroup('years'), date)?.label).toBe('2024');
    expect(groupValue(dateGroup('quarters'), date)?.label).toBe('Qtr1');
    expect(groupValue(dateGroup('months'), date)?.label).toBe('Feb');
    expect(groupValue(dateGroup('days'), date)?.label).toBe('5-Feb');
    expect(groupValue(dateGroup('hours'), date)?.label).toBe('6 PM');
    expect(groupValue(dateGroup('minutes'), date)?.label).toBe(':00');
    expect(groupValue(dateGroup('days', 7), day(2024, 1, 9))?.label).toBe('1/8/2024 - 1/14/2024');
    expect(groupValue(dateGroup('months'), day(2023, 12, 31))?.label).toBe('<1/1/2024');
    expect(groupValue(dateGroup('months'), day(2025, 1, 1))?.label).toBe('>1/1/2025');
  });

  it('lists every item a group has, outer ranges included', () => {
    expect(groupLabels(dateGroup('quarters'))).toEqual([
      '<1/1/2024',
      'Qtr1',
      'Qtr2',
      'Qtr3',
      'Qtr4',
      '>1/1/2025',
    ]);
    expect(groupLabels(dateGroup('days'))).toHaveLength(368);
    expect(groupLabels({ ...dateGroup('range', 10), start: 0, end: 25 })).toEqual([
      '<0',
      '0-9',
      '10-19',
      '20-29',
      '>25',
    ]);
  });

  it('proposes the data’s span, dates up to the day after the last', () => {
    expect(defaultGroupSpec(cache(), 1, false)).toMatchObject({ start: 7, end: 25, interval: 10 });
    expect(defaultGroupSpec(cache(), 0, true)).toMatchObject({
      start: day(2024, 2, 5),
      end: day(2025, 3, 2),
      units: ['months'],
    });
  });

  it('adds coarser date units as fields before the date wherever it is used', () => {
    const table = { ...createPivotTable('PivotTable1', 1, { row: 2, col: 0 }, 2), rows: [0] };
    const spec = defaultGroupSpec(cache(), 0, true) as Extract<GroupSpec, { type: 'date' }>;
    const grouped = groupField(cache(), [table], 0, {
      ...spec,
      units: ['years', 'months', 'quarters'],
    });
    expect(grouped.cache.fields.map((f) => [f.name, f.group?.by])).toEqual([
      ['Date', 'months'],
      ['Sales', undefined],
      ['Years', 'years'],
      ['Quarters', 'quarters'],
    ]);
    expect(grouped.tables[0]!.rows).toEqual([2, 3, 0]);
    expect(grouped.tables[0]!.fields).toHaveLength(4);

    const ungrouped = ungroupField(grouped.cache, grouped.tables, 2);
    expect(ungrouped.cache.fields).toEqual(cache().fields);
    expect(ungrouped.tables[0]!.rows).toEqual([0]);
    expect(ungrouped.tables[0]!.fields).toHaveLength(2);
  });

  it('refuses to group text, and follows the data on refresh where Auto is on', () => {
    const withText = cache();
    withText.records[0]![1] = 'n/a';
    expect(() => groupField(withText, [], 1, defaultGroupSpec(cache(), 1, false)!)).toThrow(
      'Cannot group that selection.',
    );
    const grouped = groupField(cache(), [], 1, defaultGroupSpec(cache(), 1, false)!).cache;
    grouped.records.push([day(2024, 1, 1), 90]);
    expect(refreshGroups(grouped).fields[1]!.group).toMatchObject({ start: 7, end: 90 });
  });
});
