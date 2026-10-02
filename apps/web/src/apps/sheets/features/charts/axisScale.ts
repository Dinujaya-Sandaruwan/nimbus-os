/**
 * Excel's automatic value-axis scale: the bounds and major unit a chart
 * picks for its data when Format Axis leaves them on Auto.
 *
 * Excel's rules, as its documentation describes them:
 * - The major unit is a "nice" step (1, 2 or 5 times a power of ten), the
 *   smallest that keeps the axis to as many intervals as its length has
 *   room for (ten at most).
 * - When the data is all on one side of zero, the axis starts at zero,
 *   unless the data's spread is under a sixth of its largest value; then
 *   it starts half the spread below the smallest value, so the
 *   differences show.
 * - The far end is the extreme value plus 5% of the spread, rounded out to
 *   a whole major unit.
 * - A logarithmic axis runs between whole powers of its base.
 */

export interface AxisScale {
  min: number;
  max: number;
  majorUnit: number;
  minorUnit: number;
  /** The base of a logarithmic axis; then units are factors, not steps. */
  logBase?: number;
}

export interface ScaleOptions {
  /** The axis' length in pixels, which caps how many intervals fit. */
  length?: number;
  /** Fixed bounds and unit from Format Axis; the rest are worked out around them. */
  min?: number;
  max?: number;
  majorUnit?: number;
  minorUnit?: number;
  logBase?: number;
  /** A 100% stacked chart: values are fractions, from 0 to 1. */
  percent?: boolean;
}

/** Excel shows no more than ten intervals, and each wants about 18 pixels. */
function maxIntervals(length: number | undefined): number {
  if (length === undefined) return 10;
  return Math.max(2, Math.min(10, Math.floor(length / 18)));
}

/** Rounds away binary noise, so 0.1 * 3 reads 0.3. */
export function clean(value: number): number {
  return Number(value.toPrecision(12));
}

/** The smallest nice step (1, 2 or 5 times a power of ten) at least `raw`. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const factor of [1, 2, 5, 10]) {
    const step = clean(factor * power);
    if (step >= raw * (1 - 1e-9)) return step;
  }
  return clean(10 * power);
}

const floorTo = (value: number, step: number) => clean(Math.floor(clean(value / step)) * step);
const ceilTo = (value: number, step: number) => clean(Math.ceil(clean(value / step)) * step);

function logScale(dataMin: number, dataMax: number, options: ScaleOptions): AxisScale {
  const base = options.logBase ?? 10;
  const log = (value: number) => Math.log(value) / Math.log(base);
  const low = dataMin > 0 ? dataMin : 1;
  const high = dataMax > 0 ? dataMax : low;
  const min = options.min ?? base ** Math.floor(clean(log(low)));
  let max = options.max ?? base ** Math.ceil(clean(log(high)));
  if (max <= min) max = min * base;
  return {
    min,
    max,
    majorUnit: options.majorUnit ?? base,
    minorUnit: options.minorUnit ?? base,
    logBase: base,
  };
}

/**
 * The scale of a value axis for data from `dataMin` to `dataMax` (which
 * includes every plotted value, stacked totals too).
 */
export function valueAxisScale(
  dataMin: number,
  dataMax: number,
  options: ScaleOptions = {},
): AxisScale {
  if (options.logBase) return logScale(dataMin, dataMax, options);
  if (!Number.isFinite(dataMin) || !Number.isFinite(dataMax)) {
    dataMin = 0;
    dataMax = 1;
  }
  if (options.percent) {
    dataMin = Math.min(0, dataMin);
    dataMax = Math.max(0, dataMax);
    if (dataMin === 0 && dataMax === 0) dataMax = 1;
  }

  // One value: scaled as if zero were in the data too, as Excel draws a single column.
  if (dataMin === dataMax) {
    if (dataMin > 0) dataMin = 0;
    else if (dataMax < 0) dataMax = 0;
    else dataMax = 1;
  }
  let low: number;
  let high: number;
  if (dataMin >= 0) {
    low = (dataMax - dataMin) / dataMax < 1 / 6 ? dataMin - (dataMax - dataMin) / 2 : 0;
    high = dataMax + 0.05 * (dataMax - dataMin);
  } else if (dataMax <= 0) {
    high = (dataMax - dataMin) / -dataMin < 1 / 6 ? dataMax + (dataMax - dataMin) / 2 : 0;
    low = dataMin - 0.05 * (dataMax - dataMin);
  } else {
    low = dataMin - 0.05 * (dataMax - dataMin);
    high = dataMax + 0.05 * (dataMax - dataMin);
  }
  if (options.percent) {
    low = dataMin < 0 ? -1 : 0;
    high = dataMax > 0 ? 1 : 0;
  }
  if (options.min !== undefined) low = options.min;
  if (options.max !== undefined) high = options.max;
  if (high <= low) high = low + (options.majorUnit ?? 1);

  const intervals = maxIntervals(options.length);
  let step = options.majorUnit ?? niceStep((high - low) / intervals);
  let min = options.min ?? floorTo(low, step);
  let max = options.max ?? ceilTo(high, step);
  // Snapping outwards can add an interval; go up a step until they fit.
  while (options.majorUnit === undefined && (max - min) / step > intervals + 1e-9) {
    step = niceStep(step * 1.01);
    min = options.min ?? floorTo(low, step);
    max = options.max ?? ceilTo(high, step);
  }
  // The data's own sign keeps the axis on its side of zero.
  if (options.min === undefined && dataMin >= 0 && min < 0) min = 0;
  if (options.max === undefined && dataMax <= 0 && max > 0) max = 0;
  return { min, max, majorUnit: step, minorUnit: options.minorUnit ?? clean(step / 5) };
}

/** The values the major tick marks (and gridlines and labels) fall on. */
export function scaleTicks(scale: AxisScale): number[] {
  const ticks: number[] = [];
  if (scale.logBase) {
    for (
      let value = scale.min;
      value <= scale.max * (1 + 1e-9) && ticks.length < 100;
      value *= scale.majorUnit
    )
      ticks.push(clean(value));
    return ticks;
  }
  const count = Math.round((scale.max - scale.min) / scale.majorUnit);
  for (let i = 0; i <= Math.min(count, 1000); i++)
    ticks.push(clean(scale.min + i * scale.majorUnit));
  return ticks;
}

/** The minor tick marks between the major ones. */
export function minorTicks(scale: AxisScale): number[] {
  if (scale.logBase) {
    const ticks: number[] = [];
    for (let decade = scale.min; decade < scale.max && ticks.length < 1000; decade *= scale.logBase)
      for (let k = 2; k < scale.logBase; k++) ticks.push(clean(decade * k));
    return ticks;
  }
  const ticks: number[] = [];
  const count = Math.round((scale.max - scale.min) / scale.minorUnit);
  for (let i = 1; i < Math.min(count, 2000); i++)
    ticks.push(clean(scale.min + i * scale.minorUnit));
  return ticks;
}

/** Where `value` falls along the axis, from 0 at `min` to 1 at `max`. */
export function scaleFraction(scale: AxisScale, value: number): number {
  if (scale.logBase) {
    if (value <= 0) return 0;
    return (Math.log(value) - Math.log(scale.min)) / (Math.log(scale.max) - Math.log(scale.min));
  }
  return (value - scale.min) / (scale.max - scale.min);
}

/** The value an axis' crossing point falls at: zero when it's inside the scale, else the nearer end. */
export function crossingValue(
  scale: AxisScale,
  crosses?: 'autoZero' | 'min' | 'max' | number,
): number {
  if (crosses === 'min') return scale.min;
  if (crosses === 'max') return scale.max;
  const at = typeof crosses === 'number' ? crosses : scale.logBase ? scale.min : 0;
  return Math.min(scale.max, Math.max(scale.min, at));
}
