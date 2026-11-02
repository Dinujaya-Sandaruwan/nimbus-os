import type { PixelRect } from '../../shared/model/anchor';

/** Moving and sizing a floating chart's box. */

/** Which of the eight handles: the edges it moves. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN_SIZE = 20;
/** Pixels the pointer travels before a press becomes a drag. */
export const SLOP = 3;

/**
 * The box a drag from `start` by (dx, dy) gives: moved, or sized from
 * `handle`, keeping the proportions when `keepRatio` (Shift), never smaller
 * than MIN_SIZE.
 */
export function dragRect(
  start: PixelRect,
  handle: Handle | 'move',
  dx: number,
  dy: number,
  keepRatio = false,
): PixelRect {
  if (handle === 'move') return { ...start, x: start.x + dx, y: start.y + dy };
  let { x, y, width, height } = start;
  if (handle.includes('e')) width = start.width + dx;
  if (handle.includes('w')) width = start.width - dx;
  if (handle.includes('s')) height = start.height + dy;
  if (handle.includes('n')) height = start.height - dy;
  if (keepRatio && handle.length === 2) {
    const ratio = start.width / start.height;
    if (width / ratio > height) height = width / ratio;
    else width = height * ratio;
  }
  width = Math.max(MIN_SIZE, width);
  height = Math.max(MIN_SIZE, height);
  if (handle.includes('w')) x = start.x + start.width - width;
  if (handle.includes('n')) y = start.y + start.height - height;
  return { x, y, width, height };
}
