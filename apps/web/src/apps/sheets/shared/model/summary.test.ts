import { describe, expect, it } from 'vitest';

import { Summary, summarize, summaryLabel } from './summary';
import { cellError } from './values';

describe('Summary', () => {
  const values = [2, 4, 4, 4, 5, 5, 7, 9, 'text', true, null];

  it('gives each function as Excel’s PivotTables do', () => {
    expect(summarize('sum', values)).toBe(40);
    expect(summarize('count', values)).toBe(10);
    expect(summarize('countNums', values)).toBe(8);
    expect(summarize('average', values)).toBe(5);
    expect(summarize('max', values)).toBe(9);
    expect(summarize('min', values)).toBe(2);
    expect(summarize('product', [2, 3, 'x'])).toBe(6);
    expect(summarize('varp', values)).toBe(4);
    expect(summarize('stdDevp', values)).toBe(2);
    expect(summarize('var', values)).toBeCloseTo(32 / 7, 12);
    expect(summarize('stdDev', values)).toBeCloseTo(Math.sqrt(32 / 7), 12);
  });

  it('handles having no numbers', () => {
    expect(summarize('sum', ['a'])).toBe(0);
    expect(summarize('max', ['a'])).toBe(0);
    expect(summarize('product', [])).toBe(0);
    expect(summarize('average', ['a'])).toEqual(cellError('#DIV/0!'));
    expect(summarize('stdDev', [3])).toEqual(cellError('#DIV/0!'));
    expect(summarize('stdDevp', [3])).toBe(0);
  });

  it('passes errors on, except to the counts', () => {
    const na = cellError('#N/A');
    expect(summarize('sum', [1, na, 2])).toBe(na);
    expect(summarize('count', [1, na, 2])).toBe(3);
    expect(summarize('countNums', [1, na, 2])).toBe(2);
  });

  it('merges summaries as if the values were added to one', () => {
    const a = new Summary();
    const b = new Summary();
    [1, 2, 3].forEach((v) => a.add(v));
    [10, 20].forEach((v) => b.add(v));
    a.merge(b);
    expect(a.result('sum')).toBe(36);
    expect(a.result('var')).toBeCloseTo(summarize('var', [1, 2, 3, 10, 20]) as number, 10);
    expect(a.result('min')).toBe(1);
    expect(a.result('max')).toBe(20);
  });

  it('names functions as Excel’s lists do', () => {
    expect(summaryLabel('countNums')).toBe('Count Numbers');
    expect(summaryLabel('stdDevp')).toBe('StdDevp');
  });
});
