import type { BorderStyle } from '../../../shared/model/styles';

import type { EdgeKey } from './formatCells';

/** The Style list in Excel's two columns, top to bottom; null is None. */
export const LINE_STYLES: readonly (BorderStyle | null)[] = [
  null,
  'hair',
  'dotted',
  'dashDotDot',
  'dashDot',
  'dashed',
  'thin',
  'mediumDashDotDot',
  'slantDashDot',
  'mediumDashDot',
  'mediumDashed',
  'medium',
  'thick',
  'double',
];

/** The Border tab preview's size, and the margin round the cells drawn in it. */
export const W = 200;
export const H = 130;
export const PAD = 14;

/** Where each edge is drawn in the preview, for a selection `rows` tall and `cols` wide. */
export function edgeLines(
  rows: boolean,
  cols: boolean,
): Record<EdgeKey, [number, number, number, number][]> {
  const [l, t, r, b] = [PAD, PAD, W - PAD, H - PAD];
  const mx = (l + r) / 2;
  const my = (t + b) / 2;
  const xs = cols ? [l, mx, r] : [l, r];
  const ys = rows ? [t, my, b] : [t, b];
  const cells: [number, number, number, number][] = [];
  for (let i = 0; i + 1 < ys.length; i++)
    for (let j = 0; j + 1 < xs.length; j++)
      cells.push([xs[j] ?? l, ys[i] ?? t, xs[j + 1] ?? r, ys[i + 1] ?? b]);
  return {
    top: [[l, t, r, t]],
    bottom: [[l, b, r, b]],
    left: [[l, t, l, b]],
    right: [[r, t, r, b]],
    insideH: rows ? [[l, my, r, my]] : [],
    insideV: cols ? [[mx, t, mx, b]] : [],
    diagonalUp: cells.map(([x1, y1, x2, y2]) => [x1, y2, x2, y1]),
    diagonalDown: cells.map(([x1, y1, x2, y2]) => [x1, y1, x2, y2]),
  };
}

/** The edge a click at (x, y) in the preview toggles, or null between them. */
export function edgeAt(x: number, y: number, rows: boolean, cols: boolean): EdgeKey | null {
  const near = 8;
  const [l, t, r, b] = [PAD, PAD, W - PAD, H - PAD];
  const mx = (l + r) / 2;
  const my = (t + b) / 2;
  if (Math.abs(y - t) < near && x > l - near && x < r + near) return 'top';
  if (Math.abs(y - b) < near && x > l - near && x < r + near) return 'bottom';
  if (Math.abs(x - l) < near && y > t && y < b) return 'left';
  if (Math.abs(x - r) < near && y > t && y < b) return 'right';
  if (rows && Math.abs(y - my) < near / 2) return 'insideH';
  if (cols && Math.abs(x - mx) < near / 2) return 'insideV';
  if (x <= l || x >= r || y <= t || y >= b) return null;
  // Within a cell: the diagonal nearer the click.
  const cellLeft = cols && x > mx ? mx : l;
  const cellTop = rows && y > my ? my : t;
  const u = (x - cellLeft) / ((cols ? mx - l : r - l) || 1);
  const v = (y - cellTop) / ((rows ? my - t : b - t) || 1);
  return Math.abs(u - v) < Math.abs(u + v - 1) ? 'diagonalDown' : 'diagonalUp';
}

