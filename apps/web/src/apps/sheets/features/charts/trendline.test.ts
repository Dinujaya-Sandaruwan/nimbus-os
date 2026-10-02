import { describe, expect, it } from 'vitest';

import {
  equationText,
  fitTrendline,
  formatCoefficient,
  rSquaredText,
  trendlineName,
  type TrendFit,
} from './trendline';

const xs = [1, 2, 3, 4, 5];
const fit = (fitted: TrendFit | null) => {
  if (!fitted) throw new Error('no fit');
  return fitted;
};

describe('fitTrendline', () => {
  it('fits a straight line with its R²', () => {
    const line = fit(fitTrendline({ type: 'linear' }, [1, 2, 3, 4], [1, 3, 2, 4]));
    expect(line.coefficients[1]).toBeCloseTo(0.8);
    expect(line.coefficients[0]).toBeCloseTo(0.5);
    expect(line.rSquared).toBeCloseTo(0.64);
    expect(equationText(line.equation)).toBe('y = 0.8x + 0.5');
    expect(rSquaredText(line)).toBe('R² = 0.64');
    expect(line.at(10)).toBeCloseTo(8.5);
  });

  it('holds the intercept where Set Intercept puts it', () => {
    const line = fit(fitTrendline({ type: 'linear', intercept: 0 }, [1, 2, 3], [2, 4, 6]));
    expect(equationText(line.equation)).toBe('y = 2x');
    expect(line.rSquared).toBeCloseTo(1);
  });

  it('drops the rounding noise an exact fit leaves', () => {
    const line = fit(fitTrendline({ type: 'linear' }, [1, 2, 3], [2, 4, 6]));
    expect(equationText(line.equation)).toBe('y = 2x');
  });

  it('fits polynomials up to the sixth order', () => {
    const ys = xs.map((x) => x * x - 2 * x + 3);
    const curve = fit(fitTrendline({ type: 'polynomial', order: 2 }, xs, ys));
    expect(curve.coefficients.map((a) => Number(a.toFixed(6)))).toEqual([3, -2, 1]);
    expect(equationText(curve.equation)).toBe('y = x^2 - 2x + 3');
    expect(curve.equation[3]).toEqual({ text: '2', superscript: true });
    expect(fitTrendline({ type: 'polynomial', order: 3 }, [1, 2, 3], [1, 2, 3])).toBeNull();
  });

  it('fits exponential, logarithmic and power curves through logs', () => {
    const exp = fit(
      fitTrendline(
        { type: 'exponential' },
        xs,
        xs.map((x) => 3 * Math.exp(0.5 * x)),
      ),
    );
    expect(exp.coefficients[0]).toBeCloseTo(3);
    expect(exp.coefficients[1]).toBeCloseTo(0.5);
    expect(equationText(exp.equation)).toBe('y = 3e^0.5x');

    const log = fit(
      fitTrendline(
        { type: 'logarithmic' },
        xs,
        xs.map((x) => 2 * Math.log(x) + 1),
      ),
    );
    expect(equationText(log.equation)).toBe('y = 2ln(x) + 1');
    expect(log.rSquared).toBeCloseTo(1);

    const power = fit(
      fitTrendline(
        { type: 'power' },
        xs,
        xs.map((x) => 3 * x ** 1.5),
      ),
    );
    expect(equationText(power.equation)).toBe('y = 3x^1.5');
    expect(power.at(4)).toBeCloseTo(24);
  });

  it('draws no curve where the logs are undefined', () => {
    expect(fitTrendline({ type: 'exponential' }, xs, [1, 2, 0, 4, 5])).toBeNull();
    expect(fitTrendline({ type: 'logarithmic' }, [0, 1, 2], [1, 2, 3])).toBeNull();
    expect(fitTrendline({ type: 'power' }, [1, 2, 3], [1, -2, 3])).toBeNull();
  });

  it('averages over the period, skipping empty points', () => {
    const average = fit(
      fitTrendline({ type: 'movingAverage', period: 2 }, [1, 2, 3, 4], [1, 3, null, 5]),
    );
    expect(average.points).toEqual([
      { x: 2, y: 2 },
      { x: 4, y: 4 },
    ]);
    expect(fitTrendline({ type: 'movingAverage', period: 5 }, [1, 2], [1, 2])).toBeNull();
  });
});

describe('trendline labels', () => {
  it('show coefficients as Excel does', () => {
    expect(formatCoefficient(3.428571)).toBe('3.4286');
    expect(formatCoefficient(2)).toBe('2');
    expect(formatCoefficient(0.0000234)).toBe('2.34E-05');
    expect(formatCoefficient(-1.5e12)).toBe('-1.5E+12');
  });

  it('name trendlines after their series', () => {
    expect(trendlineName({ type: 'linear' }, 'Sales')).toBe('Linear (Sales)');
    expect(trendlineName({ type: 'movingAverage', period: 3 }, 'Sales')).toBe(
      '3 per. Mov. Avg. (Sales)',
    );
    expect(trendlineName({ type: 'power', name: 'Growth' }, 'Sales')).toBe('Growth');
  });
});
