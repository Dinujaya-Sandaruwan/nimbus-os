import {
  iconCount,
  type CfIcon,
  type DataBar,
  type IconSet,
} from '../../../shared/model/conditionalFormat';

import { blend } from './colors';

/**
 * Data bars, colour scales and icons for one value, once the rule's
 * thresholds are known.
 */

/** A data bar as the grid draws it. */
export interface CfBar {
  /** Where the bar runs, as fractions of the cell's width from its left edge. */
  start: number;
  end: number;
  /** `#RRGGBB`. */
  color: string;
  /** The border's colour, when the bar has one. */
  border?: string;
  /** Gradient Fill: the bar fades to white toward its far end. */
  gradient: boolean;
  /** The far end, the one the gradient fades toward, is on the left. */
  fadeLeft: boolean;
  /** The axis between negative and positive bars, as a fraction of the cell's width. */
  axis?: number;
  axisColor?: string;
}

const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/**
 * The bar a value gets. `low` and `high` are the bar's Minimum and
 * Maximum worked out; `rgb` turns its colours into `#RRGGBB`.
 *
 * With nothing below zero, bars grow from the left edge, from the
 * shortest length at `low` to the longest at `high`. With negative values
 * and an axis, the axis sits where zero falls (Automatic) or mid-cell
 * (Midpoint), negative bars growing left of it and positive ones right.
 */
export function dataBarFor(
  bar: DataBar,
  value: number,
  low: number,
  high: number,
  rgb: (color: DataBar['color']) => string,
): CfBar {
  const negative = value < 0;
  const color = rgb(negative && !bar.negativeSameAsPositive ? bar.negativeColor : bar.color);
  const border = !bar.border
    ? undefined
    : rgb(
        negative && !bar.negativeBorderSameAsPositive ? bar.negativeBorderColor : bar.borderColor,
      );
  let start = 0;
  let end: number;
  let axis: number | undefined;
  if (low < 0 && bar.axisPosition !== 'none') {
    if (bar.axisPosition === 'middle') {
      axis = 0.5;
      const scale = Math.max(-low, Math.abs(high));
      const length = scale > 0 ? clamp(Math.abs(value) / scale) * 0.5 : 0;
      [start, end] = negative ? [axis - length, axis] : [axis, axis + length];
    } else {
      const top = Math.max(high, 0);
      axis = -low / (top - low);
      [start, end] = negative
        ? [axis - clamp(value / low) * axis, axis]
        : [axis, axis + (top > 0 ? clamp(value / top) : 0) * (1 - axis)];
    }
  } else {
    const min = clamp(bar.minLength / 100);
    const max = clamp(bar.maxLength / 100);
    const t = high > low ? clamp((value - low) / (high - low)) : 1;
    end = min + (max - min) * t;
  }
  let fadeLeft = axis !== undefined && negative;
  if (bar.direction === 'rightToLeft') {
    [start, end] = [1 - end, 1 - start];
    if (axis !== undefined) axis = 1 - axis;
    fadeLeft = !fadeLeft;
  }
  return {
    start,
    end,
    color,
    border,
    gradient: bar.gradient,
    fadeLeft,
    axis,
    axisColor: axis === undefined ? undefined : rgb(bar.axisColor),
  };
}

/** A colour scale's colour for a value, stops lowest first with their values worked out. */
export function scaleColor(
  stops: readonly { value: number; color: string }[],
  value: number,
): string {
  const first = stops[0];
  if (!first) return '#FFFFFF';
  if (value <= first.value) return first.color;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1] as { value: number; color: string };
    const b = stops[i] as { value: number; color: string };
    if (value <= b.value)
      return b.value > a.value
        ? blend(a.color, b.color, (value - a.value) / (b.value - a.value))
        : b.color;
  }
  return (stops[stops.length - 1] as { color: string }).color;
}

/**
 * The icon a value gets: the highest threshold it reaches (`>=`, or `>`
 * where `gte` is off) picks it, the lowest icon taking the rest. Null is
 * No Cell Icon; undefined when no threshold could be worked out.
 */
export function iconFor(
  set: IconSet,
  value: number,
  thresholds: readonly (number | undefined)[],
): CfIcon | null | undefined {
  const count = set.icons?.length ?? iconCount(set.name);
  let index = 0;
  for (let i = Math.min(count, thresholds.length) - 1; i > 0; i--) {
    const at = thresholds[i];
    if (at === undefined) return undefined;
    if ((set.thresholds[i]?.gte ?? true) ? value >= at : value > at) {
      index = i;
      break;
    }
  }
  const slot = set.reverse ? count - 1 - index : index;
  if (set.icons) return set.icons[slot] ?? null;
  return { set: set.name, index: slot };
}
