import { describe, expect, it } from 'vitest';

import { stackExtent, stackSeries } from './stacking';

const ends = (points: { from: number; to: number }[][]) =>
  points.map((series) => series.map((p) => [p.from, p.to]));

describe('stackSeries', () => {
  it('draws clustered points from zero', () => {
    expect(ends(stackSeries([[3, -2, null]], 'clustered', true))).toEqual([
      [
        [0, 3],
        [0, -2],
        [0, 0],
      ],
    ]);
  });

  it('piles positive and negative columns on their own sides of zero', () => {
    const stacked = stackSeries(
      [
        [3, -2],
        [4, 5],
        [-1, -3],
      ],
      'stacked',
      true,
    );
    expect(ends(stacked)).toEqual([
      [
        [0, 3],
        [0, -2],
      ],
      [
        [3, 7],
        [0, 5],
      ],
      [
        [0, -1],
        [-2, -5],
      ],
    ]);
    expect(stackExtent(stacked)).toEqual([-5, 7]);
  });

  it('keeps one running total for stacked lines', () => {
    expect(
      ends(
        stackSeries(
          [
            [3, 1],
            [-1, null],
          ],
          'stacked',
          false,
        ),
      ),
    ).toEqual([
      [
        [0, 3],
        [0, 1],
      ],
      [
        [3, 2],
        [1, 1],
      ],
    ]);
  });

  it('turns 100% stacks into fractions of the category total', () => {
    const stacked = stackSeries(
      [
        [1, 0],
        [3, 0],
      ],
      'percentStacked',
      true,
    );
    expect(ends(stacked)).toEqual([
      [
        [0, 0.25],
        [0, 0],
      ],
      [
        [0.25, 1],
        [0, 0],
      ],
    ]);
  });

  it('measures nothing for empty series', () => {
    expect(stackExtent(stackSeries([[null]], 'standard', false))).toEqual([0, 0]);
  });
});
