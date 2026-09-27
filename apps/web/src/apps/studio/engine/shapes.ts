/**
 * Shape layers: outlines built from a ShapeSpec and rasterised with
 * antialiased fill and a stroke centred on the edge.
 */
import type { ShapeSpec } from './document';
import { createMask, polygonMask, type Mask } from './mask';
import { contractMask, expandMask } from './mask-ops';
import { createPixels, type Pixels, type Point, type Rect } from './pixels';

function roundedRect(box: Rect, radius: number): Point[] {
  const r = Math.max(0, Math.min(radius, box.width / 2, box.height / 2));
  if (r < 0.5) {
    return [
      { x: box.x, y: box.y },
      { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height },
      { x: box.x, y: box.y + box.height },
    ];
  }
  const corners = [
    { x: box.x + box.width - r, y: box.y + r, start: -Math.PI / 2 },
    { x: box.x + box.width - r, y: box.y + box.height - r, start: 0 },
    { x: box.x + r, y: box.y + box.height - r, start: Math.PI / 2 },
    { x: box.x + r, y: box.y + r, start: Math.PI },
  ];
  const steps = Math.max(4, Math.ceil(r / 2));
  const points: Point[] = [];
  for (const corner of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = corner.start + (i / steps) * (Math.PI / 2);
      points.push({ x: corner.x + Math.cos(angle) * r, y: corner.y + Math.sin(angle) * r });
    }
  }
  return points;
}

function ellipse(box: Rect): Point[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const steps = Math.max(24, Math.ceil((box.width + box.height) / 3));
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return {
      x: cx + (Math.cos(angle) * box.width) / 2,
      y: cy + (Math.sin(angle) * box.height) / 2,
    };
  });
}

/** Regular polygon, or a star when `inset` is given, pointing up. */
function polygon(box: Rect, sides: number, inset: number | null): Point[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const count = Math.max(3, Math.round(sides));
  const vertices = inset === null ? count : count * 2;
  return Array.from({ length: vertices }, (_, i) => {
    const angle = -Math.PI / 2 + (i / vertices) * Math.PI * 2;
    const scale = inset !== null && i % 2 === 1 ? inset : 1;
    return {
      x: cx + ((Math.cos(angle) * box.width) / 2) * scale,
      y: cy + ((Math.sin(angle) * box.height) / 2) * scale,
    };
  });
}

/** A line from the box's top-left to its bottom-right, as a thin rectangle. */
function line(box: Rect, width: number): Point[] {
  const x1 = box.x + box.width;
  const y1 = box.y + box.height;
  const length = Math.hypot(box.width, box.height) || 1;
  const nx = (-box.height / length) * (width / 2);
  const ny = (box.width / length) * (width / 2);
  return [
    { x: box.x + nx, y: box.y + ny },
    { x: x1 + nx, y: y1 + ny },
    { x: x1 - nx, y: y1 - ny },
    { x: box.x - nx, y: box.y - ny },
  ];
}

function rotate(points: Point[], box: Rect, degrees: number): Point[] {
  if (!degrees) return points;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const cos = Math.cos((degrees * Math.PI) / 180);
  const sin = Math.sin((degrees * Math.PI) / 180);
  return points.map(({ x, y }) => ({
    x: cx + (x - cx) * cos - (y - cy) * sin,
    y: cy + (x - cx) * sin + (y - cy) * cos,
  }));
}

/** The shape's outline in document coordinates. */
export function shapeOutline(spec: ShapeSpec): Point[] {
  const { box } = spec;
  const points =
    spec.type === 'rectangle'
      ? roundedRect(box, spec.radius)
      : spec.type === 'ellipse'
        ? ellipse(box)
        : spec.type === 'polygon'
          ? polygon(box, spec.sides, null)
          : spec.type === 'star'
            ? polygon(box, spec.sides, Math.max(0.05, Math.min(1, spec.inset)))
            : line(box, Math.max(1, spec.strokeWidth));
  return rotate(points, box, spec.rotation);
}

function paint(pixels: Pixels, mask: Mask, color: { r: number; g: number; b: number }): void {
  const { data } = pixels;
  for (let i = 0; i < mask.data.length; i++) {
    const a = (mask.data[i] ?? 0) / 255;
    if (!a) continue;
    const o = i * 4;
    const below = (data[o + 3] ?? 0) / 255;
    const alpha = a + below * (1 - a);
    const mix = (source: number, backdrop: number): number =>
      (source * a + backdrop * below * (1 - a)) / alpha;
    data[o] = mix(color.r, data[o] ?? 0);
    data[o + 1] = mix(color.g, data[o + 1] ?? 0);
    data[o + 2] = mix(color.b, data[o + 2] ?? 0);
    data[o + 3] = alpha * 255;
  }
}

export interface RenderedShape {
  pixels: Pixels;
  x: number;
  y: number;
}

/** Rasterises a shape into a buffer just big enough to hold it. */
export function renderShape(spec: ShapeSpec): RenderedShape {
  const outline = shapeOutline(spec);
  const stroked = spec.type !== 'line' && spec.stroke !== null && spec.strokeWidth > 0;
  const margin = Math.ceil(stroked ? spec.strokeWidth / 2 : 0) + 2;
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const x = Math.floor(Math.min(...xs)) - margin;
  const y = Math.floor(Math.min(...ys)) - margin;
  const width = Math.max(1, Math.ceil(Math.max(...xs)) + margin - x);
  const height = Math.max(1, Math.ceil(Math.max(...ys)) + margin - y);
  const local = outline.map((p) => ({ x: p.x - x, y: p.y - y }));
  const pixels = createPixels(width, height);
  const fill = polygonMask(width, height, local);

  if (spec.type === 'line') {
    const color = spec.stroke ?? spec.fill;
    if (color) paint(pixels, fill, color);
    return { pixels, x, y };
  }
  if (spec.fill) paint(pixels, fill, spec.fill);
  if (stroked && spec.stroke) {
    const half = spec.strokeWidth / 2;
    const outer = expandMask(fill, half);
    const inner = contractMask(fill, half);
    const ring = createMask(width, height);
    for (let i = 0; i < ring.data.length; i++) {
      ring.data[i] = Math.max(0, (outer.data[i] ?? 0) - (inner.data[i] ?? 0));
    }
    paint(pixels, ring, spec.stroke);
  }
  return { pixels, x, y };
}

export function defaultShape(type: ShapeSpec['type'], box: Rect): ShapeSpec {
  return {
    type,
    box,
    radius: 0,
    sides: type === 'star' ? 5 : 6,
    inset: 0.45,
    rotation: 0,
    fill: type === 'line' ? null : { r: 80, g: 130, b: 230 },
    stroke: type === 'line' ? { r: 0, g: 0, b: 0 } : null,
    strokeWidth: type === 'line' ? 4 : 0,
  };
}
