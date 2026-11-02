/**
 * Editing a curve's points, kept flat and sorted by x as the Lumetri
 * effect stores them. Tone curves keep their two end points; hue curves
 * gain neutral anchors either side of their first point, as Premiere's
 * do, so one point bends only the hues around it.
 */
import { NEUTRAL, pairs, type CurvePoints } from '../../shared/effects/video/curves';

/** What a curve's points are measured in, which decides how they're edited. */
export type CurveMode = 'tone' | 'hue' | 'level';

/** The least room kept between neighbouring points. */
export const GAP = 0.01;

/** How far either side of a hue curve's first point its anchors go. */
const ANCHOR = 1 / 12;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const flat = (at: [number, number][]) => at.flat();

/** Adds a point at (x, y), giving the new points and where it landed. */
export function addPoint(
  points: CurvePoints,
  x: number,
  y: number,
  mode: CurveMode,
): { points: number[]; index: number } {
  const at = pairs(points);
  const px = clamp(x);
  if (at.some(([ax]) => Math.abs(ax - px) < GAP)) return { points: [...points], index: -1 };
  if (mode !== 'tone' && at.length === 0) {
    const anchors: [number, number][] = [
      [px - ANCHOR, NEUTRAL],
      [px + ANCHOR, NEUTRAL],
    ];
    // Hue anchors wrap round red; Luma vs Saturation's stop at its ends.
    const placed = anchors
      .map(([ax, ay]): [number, number] => [mode === 'hue' ? (ax + 1) % 1 : ax, ay])
      .filter(([ax]) => ax >= 0 && ax <= 1);
    at.push(...placed);
  }
  at.push([px, clamp(y)]);
  at.sort((a, b) => a[0] - b[0]);
  return { points: flat(at), index: at.findIndex(([ax]) => ax === px) };
}

/** Moves a point, keeping it between its neighbours. */
export function movePoint(points: CurvePoints, index: number, x: number, y: number): number[] {
  const at = pairs(points);
  if (!at[index]) return [...points];
  const before = at[index - 1]?.[0];
  const after = at[index + 1]?.[0];
  const low = before === undefined ? 0 : before + GAP;
  const high = after === undefined ? 1 : after - GAP;
  at[index] = [Math.min(high, Math.max(low, x)), clamp(y)];
  return flat(at);
}

/** Whether a point can go: a tone curve keeps its two ends. */
export function canRemove(points: CurvePoints, index: number, mode: CurveMode): boolean {
  const count = pairs(points).length;
  if (index < 0 || index >= count) return false;
  return mode !== 'tone' || (index !== 0 && index !== count - 1);
}

/** The points without one. */
export function removePoint(points: CurvePoints, index: number): number[] {
  return flat(pairs(points).filter((_, i) => i !== index));
}
