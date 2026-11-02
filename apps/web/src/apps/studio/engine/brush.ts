/**
 * The brush engine. A stroke lays dabs along the pointer's path into a
 * coverage buffer; painting tools then turn coverage into pixels (see
 * paint.ts). Keeping coverage separate is what makes opacity cap a whole
 * stroke, as in Photoshop, while flow builds up where dabs overlap.
 */
import type { Mask } from './mask';
import { random, type Point, type Rect } from './pixels';

export interface BrushTip {
  /** Diameter in pixels. */
  size: number;
  /** 0–1: the fraction of the radius that is fully solid. */
  hardness: number;
  /** 0.01–1: the gap between dabs as a fraction of the size. */
  spacing: number;
  /** Degrees; turns a flattened tip. */
  angle: number;
  /** 0.05–1: 1 is a circle. */
  roundness: number;
}

export interface BrushDynamics {
  /** 0–1 per dab: how much each dab adds. */
  flow: number;
  /** Pen pressure scales size, flow, or both. */
  pressureSize: boolean;
  pressureFlow: boolean;
  /** 0–1: random variation per dab. */
  sizeJitter: number;
  flowJitter: number;
  /** Random offset across the stroke, in multiples of the size. */
  scatter: number;
  /** Aliased edges, as the pencil draws. */
  aliased: boolean;
}

export const DEFAULT_TIP: BrushTip = {
  size: 30,
  hardness: 0.8,
  spacing: 0.1,
  angle: 0,
  roundness: 1,
};

export const DEFAULT_DYNAMICS: BrushDynamics = {
  flow: 1,
  pressureSize: true,
  pressureFlow: false,
  sizeJitter: 0,
  flowJitter: 0,
  scatter: 0,
  aliased: false,
};

export interface StrokePoint extends Point {
  /** 0–1; 1 for a mouse. */
  pressure: number;
}

/** How much a dab covers a pixel at (dx, dy) from its centre. */
export function dabValue(
  dx: number,
  dy: number,
  radius: number,
  tip: BrushTip,
  aliased: boolean,
): number {
  const radians = (tip.angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  // Into the tip's frame, where it is a circle.
  const u = dx * cos + dy * sin;
  const v = (-dx * sin + dy * cos) / Math.max(0.05, tip.roundness);
  const distance = Math.hypot(u, v);
  if (aliased) return distance <= Math.max(0.5, radius) ? 1 : 0;
  // Coverage of the edge pixel, for antialiasing.
  const edge = Math.max(0, Math.min(1, radius - distance + 0.5));
  if (edge <= 0) return 0;
  const hardness = Math.max(0, Math.min(1, tip.hardness));
  const t = distance / Math.max(radius, 0.5);
  if (t <= hardness || hardness >= 1) return edge;
  const s = (t - hardness) / (1 - hardness);
  // Smoothstep falloff from the solid core to the rim.
  return edge * (1 - s * s * (3 - 2 * s));
}

/**
 * A stroke's coverage, 0–1 per pixel, over a buffer (usually the layer
 * being painted). Its origin is where the buffer sits in the document.
 */
export class StrokeMask {
  readonly data: Float32Array;
  private dirty: Rect | null = null;
  private distanceLeft = 0;
  private last: StrokePoint | null = null;
  private readonly rng: () => number;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly originX: number,
    readonly originY: number,
    private readonly tip: BrushTip,
    private readonly dynamics: BrushDynamics,
    /** Document selection that limits the stroke; null paints anywhere. */
    private readonly selection: Mask | null = null,
    seed = 1,
  ) {
    this.data = new Float32Array(width * height);
    this.rng = random(seed);
  }

  /** Stamps one dab, centred at a document position. */
  dab(point: StrokePoint): void {
    const { tip, dynamics } = this;
    const pressure = Math.max(0, Math.min(1, point.pressure));
    let size = tip.size * (dynamics.pressureSize ? pressure : 1);
    size *= 1 - dynamics.sizeJitter * this.rng();
    let flow = dynamics.flow * (dynamics.pressureFlow ? pressure : 1);
    flow *= 1 - dynamics.flowJitter * this.rng();
    let { x, y } = point;
    if (dynamics.scatter > 0) {
      const angle = this.rng() * Math.PI * 2;
      const reach = this.rng() * dynamics.scatter * tip.size;
      x += Math.cos(angle) * reach;
      y += Math.sin(angle) * reach;
    }
    const radius = Math.max(0.5, size / 2);
    if (flow <= 0) return;
    const cx = x - this.originX;
    const cy = y - this.originY;
    const reach = Math.ceil(radius + 1);
    const x0 = Math.max(0, Math.floor(cx - reach));
    const y0 = Math.max(0, Math.floor(cy - reach));
    const x1 = Math.min(this.width, Math.ceil(cx + reach));
    const y1 = Math.min(this.height, Math.ceil(cy + reach));
    if (x1 <= x0 || y1 <= y0) return;
    const { selection, data } = this;
    // dabValue, unrolled: a big brush asks this for 100,000 pixels a dab.
    const radians = (tip.angle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const squash = 1 / Math.max(0.05, tip.roundness);
    const hardness = Math.max(0, Math.min(1, tip.hardness));
    const solid = hardness >= 1;
    const span = 1 / Math.max(radius, 0.5);
    const soft = 1 / (1 - hardness);
    const aliasedRadius = Math.max(0.5, radius);
    const { aliased } = dynamics;
    for (let py = y0; py < y1; py++) {
      const dy = py + 0.5 - cy;
      for (let px = x0; px < x1; px++) {
        const dx = px + 0.5 - cx;
        const u = dx * cos + dy * sin;
        const v = (dy * cos - dx * sin) * squash;
        const distance = Math.sqrt(u * u + v * v);
        let value: number;
        if (aliased) {
          if (distance > aliasedRadius) continue;
          value = flow;
        } else {
          const edge = radius - distance + 0.5;
          if (edge <= 0) continue;
          value = edge < 1 ? edge : 1;
          const t = distance * span;
          if (!solid && t > hardness) {
            const k = (t - hardness) * soft;
            value *= 1 - k * k * (3 - 2 * k);
          }
          value *= flow;
          if (value <= 0) continue;
        }
        if (selection) {
          const sx = px + this.originX;
          const sy = py + this.originY;
          const inside = sx >= 0 && sy >= 0 && sx < selection.width && sy < selection.height;
          value *= inside ? (selection.data[sy * selection.width + sx] ?? 0) / 255 : 0;
          if (value <= 0) continue;
        }
        const i = py * this.width + px;
        const before = data[i] ?? 0;
        data[i] = before + value * (1 - before);
      }
    }
    const rect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    if (!this.dirty) this.dirty = rect;
    else {
      const left = Math.min(this.dirty.x, rect.x);
      const top = Math.min(this.dirty.y, rect.y);
      this.dirty = {
        x: left,
        y: top,
        width: Math.max(this.dirty.x + this.dirty.width, rect.x + rect.width) - left,
        height: Math.max(this.dirty.y + this.dirty.height, rect.y + rect.height) - top,
      };
    }
  }

  /**
   * Continues the stroke to a new point, laying dabs at the brush spacing.
   * Returns how many dabs were placed.
   */
  lineTo(point: StrokePoint): number {
    const last = this.last;
    this.last = point;
    if (!last) {
      this.dab(point);
      return 1;
    }
    const step = Math.max(1, this.tip.size * Math.max(0.01, this.tip.spacing));
    const length = Math.hypot(point.x - last.x, point.y - last.y);
    let travelled = step - this.distanceLeft;
    let count = 0;
    while (travelled <= length) {
      const t = length ? travelled / length : 1;
      this.dab({
        x: last.x + (point.x - last.x) * t,
        y: last.y + (point.y - last.y) * t,
        pressure: last.pressure + (point.pressure - last.pressure) * t,
      });
      count++;
      travelled += step;
    }
    this.distanceLeft = length - (travelled - step);
    return count;
  }

  /** Where coverage changed since the last call, in buffer coordinates. */
  takeDirty(): Rect | null {
    const dirty = this.dirty;
    this.dirty = null;
    return dirty;
  }

  /** The last point reached, for the next straight segment (shift-click). */
  get lastPoint(): StrokePoint | null {
    return this.last;
  }
}

/** Pulls a point part of the way toward the pointer, to steady a stroke. */
export function smoothPoint(
  previous: StrokePoint,
  target: StrokePoint,
  smoothing: number,
): StrokePoint {
  const k = 1 - Math.max(0, Math.min(0.95, smoothing));
  return {
    x: previous.x + (target.x - previous.x) * k,
    y: previous.y + (target.y - previous.y) * k,
    pressure: previous.pressure + (target.pressure - previous.pressure) * k,
  };
}
