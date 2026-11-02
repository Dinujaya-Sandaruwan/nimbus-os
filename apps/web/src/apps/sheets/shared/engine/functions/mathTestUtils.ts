import { expect } from 'vitest';

import { parseA1 } from '../../model/address';
import { isCellError, type CellValue } from '../../model/values';
import { ArrayValue } from '../calcValues';
import { setupEvaluator } from '../testHost';

import './index';

/**
 * For the Math & Trig and Statistical tests: an evaluator over Sheet1
 * holding `cells` (A1 names to values), with helpers that compare numbers
 * to Excel's to a relative tolerance.
 */
export function mathSheet(cells: Record<string, CellValue> = {}) {
  const setup = setupEvaluator();
  for (const [a1, value] of Object.entries(cells)) setup.host.set(a1, value);
  const { calc } = setup;
  /** Expects `formula` to give a number within `rel` of `expected` (relative, absolute near 0). */
  const near = (formula: string, expected: number, rel = 1e-9) => {
    const result = calc(formula);
    if (typeof result !== 'number') throw new Error(`${formula} gave ${JSON.stringify(result)}`);
    const tolerance = rel * Math.max(1, Math.abs(expected));
    if (Math.abs(result - expected) > tolerance)
      expect.fail(`${formula} gave ${String(result)}, expected ${String(expected)}`);
  };
  /** Expects `formula` to give rows of numbers each within `rel` of `expected`. */
  const nearRows = (formula: string, expected: (number | string)[][], rel = 1e-9) => {
    const result = calc(formula);
    if (!(result instanceof ArrayValue)) throw new Error(`${formula} gave no array`);
    const actual = Array.from({ length: result.rows }, (_, r) =>
      Array.from({ length: result.cols }, (_, c) => result.get(r, c)),
    );
    expect(actual.length).toBe(expected.length);
    expected.forEach((row, r) => {
      expect(actual[r]?.length).toBe(row.length);
      row.forEach((want, c) => {
        const got = actual[r]?.[c];
        if (typeof want === 'string') {
          expect(isCellError(got) ? got.error : got).toBe(want);
          return;
        }
        if (typeof got !== 'number' || Math.abs(got - want) > rel * Math.max(1, Math.abs(want)))
          expect.fail(
            `${formula}[${String(r)}][${String(c)}] gave ${JSON.stringify(got)}, expected ${String(want)}`,
          );
      });
    });
  };
  /** Puts a column of values down from `top` (as 'A1'). */
  const column = (top: string, values: CellValue[]) => {
    const start = parseA1(top);
    if (!start) throw new Error(top);
    values.forEach((value, i) => {
      setup.host.cells.set(`1:${String(start.top + i)}:${String(start.left)}`, value);
    });
  };
  return { ...setup, near, nearRows, column };
}
