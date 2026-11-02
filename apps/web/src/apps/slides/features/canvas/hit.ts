/** Which element a point on the slide lands on. */
import type { SlideElement } from '../../shared/model/types';
import { isLineGeometry } from '../../shared/render/geometry';

import type { Box } from './guides';

export interface Point {
  x: number;
  y: number;
}

/** A point in an element's own frame, undoing its turn. */
export function toLocal(element: Box & { rot?: number | undefined }, point: Point): Point {
  const cx = element.x + element.w / 2;
  const cy = element.y + element.h / 2;
  const angle = (-(element.rot ?? 0) * Math.PI) / 180;
  const dx = point.x - cx;
  const dy = point.y - cy;
  return {
    x: cx + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: cy + dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Where a line's two ends are, on the slide. */
export function lineEnds(
  element: Box & { flipH?: boolean; flipV?: boolean; rot?: number },
): [Point, Point] {
  const x1 = element.flipH ? element.x + element.w : element.x;
  const x2 = element.flipH ? element.x : element.x + element.w;
  const y1 = element.flipV ? element.y + element.h : element.y;
  const y2 = element.flipV ? element.y : element.y + element.h;
  const angle = element.rot ?? 0;
  if (!angle)
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
  const undo = { ...element, rot: -angle };
  return [toLocal(undo, { x: x1, y: y1 }), toLocal(undo, { x: x2, y: y2 })];
}

export function containsPoint(element: SlideElement, point: Point, tolerance: number): boolean {
  if (element.kind === 'group')
    return element.children.some((child) => containsPoint(child, point, tolerance));
  if (element.kind === 'shape' && element.geom.prst === 'line') {
    const [a, b] = lineEnds(element);
    return distanceToSegment(point, a, b) <= tolerance;
  }
  const local = toLocal(element, point);
  const pad = element.kind === 'shape' && isLineGeometry(element.geom.prst) ? tolerance : 0;
  return (
    local.x >= element.x - pad &&
    local.x <= element.x + element.w + pad &&
    local.y >= element.y - pad &&
    local.y <= element.y + element.h + pad
  );
}

/** The topmost element under a point. */
export function hitElement(
  elements: readonly SlideElement[],
  point: Point,
  tolerance: number,
): SlideElement | undefined {
  for (let i = elements.length - 1; i >= 0; i--) {
    const element = elements[i];
    if (element && containsPoint(element, point, tolerance)) return element;
  }
  return undefined;
}
