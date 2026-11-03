/**
 * Page rectangles, stored as fractions of the page as it comes (so rotating
 * the view doesn't change what's saved) and turned for showing.
 */
export type Rect = [x: number, y: number, width: number, height: number];

/** A rectangle after turning the page clockwise by `rotation` degrees. */
export function rotateRect([x, y, w, h]: Rect, rotation: number): Rect {
  switch (((rotation % 360) + 360) % 360) {
    case 90:
      return [1 - y - h, x, h, w];
    case 180:
      return [1 - x - w, 1 - y - h, w, h];
    case 270:
      return [y, 1 - x - w, h, w];
    default:
      return [x, y, w, h];
  }
}

/** Joins rectangles that sit on one line into one, as a text layer gives one per run of text. */
export function mergeLines(rects: Rect[]): Rect[] {
  const sorted = [...rects].sort((a, b) => a[1] + a[3] / 2 - (b[1] + b[3] / 2) || a[0] - b[0]);
  const lines: Rect[] = [];
  for (const rect of sorted) {
    const last = lines.at(-1);
    if (last) {
      const middle = rect[1] + rect[3] / 2;
      const sameLine = middle > last[1] && middle < last[1] + last[3];
      const close = rect[0] <= last[0] + last[2] + 0.03;
      if (sameLine && close) {
        const right = Math.max(last[0] + last[2], rect[0] + rect[2]);
        const top = Math.min(last[1], rect[1]);
        const bottom = Math.max(last[1] + last[3], rect[1] + rect[3]);
        last[0] = Math.min(last[0], rect[0]);
        last[1] = top;
        last[2] = right - last[0];
        last[3] = bottom - top;
        continue;
      }
    }
    lines.push([...rect]);
  }
  return lines;
}

export const containsPoint = ([x, y, w, h]: Rect, px: number, py: number): boolean =>
  px >= x && px <= x + w && py >= y && py <= y + h;
