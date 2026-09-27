import { describe, expect, it } from 'vitest';

import { defaultShape, renderShape, shapeOutline } from './shapes';

const box = { x: 10, y: 20, width: 40, height: 30 };

function alphaAt(shape: ReturnType<typeof renderShape>, x: number, y: number): number {
  const { pixels } = shape;
  const lx = x - shape.x;
  const ly = y - shape.y;
  if (lx < 0 || ly < 0 || lx >= pixels.width || ly >= pixels.height) return 0;
  return pixels.data[(ly * pixels.width + lx) * 4 + 3] ?? 0;
}

describe('shapes', () => {
  it('fills a rectangle in document coordinates', () => {
    const shape = renderShape(defaultShape('rectangle', box));
    expect(shape.x).toBeLessThanOrEqual(10);
    expect(alphaAt(shape, 11, 21)).toBe(255);
    expect(alphaAt(shape, 48, 48)).toBe(255);
    expect(alphaAt(shape, 8, 21)).toBe(0);
    expect(shape.pixels.data[((21 - shape.y) * shape.pixels.width + 11 - shape.x) * 4 + 2]).toBe(
      230,
    );
  });

  it('rounds corners', () => {
    const shape = renderShape({ ...defaultShape('rectangle', box), radius: 10 });
    expect(alphaAt(shape, 10, 20)).toBe(0);
    expect(alphaAt(shape, 30, 21)).toBe(255);
  });

  it('draws ellipses, polygons and stars inside their box', () => {
    for (const type of ['ellipse', 'polygon', 'star'] as const) {
      const outline = shapeOutline(defaultShape(type, box));
      for (const p of outline) {
        expect(p.x).toBeGreaterThanOrEqual(10 - 1e-9);
        expect(p.x).toBeLessThanOrEqual(50 + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(20 - 1e-9);
        expect(p.y).toBeLessThanOrEqual(50 + 1e-9);
      }
    }
    expect(shapeOutline(defaultShape('star', box))).toHaveLength(10);
    const ellipse = renderShape(defaultShape('ellipse', box));
    expect(alphaAt(ellipse, 30, 35)).toBe(255);
    expect(alphaAt(ellipse, 11, 21)).toBe(0);
  });

  it('strokes across the edge', () => {
    const spec = {
      ...defaultShape('rectangle', box),
      fill: null,
      stroke: { r: 0, g: 0, b: 0 },
      strokeWidth: 4,
    };
    const shape = renderShape(spec);
    expect(alphaAt(shape, 9, 35)).toBeGreaterThan(200);
    expect(alphaAt(shape, 11, 35)).toBeGreaterThan(200);
    expect(alphaAt(shape, 30, 35)).toBe(0);
    expect(alphaAt(shape, 5, 35)).toBe(0);
  });

  it('draws a line corner to corner and rotates shapes', () => {
    const lineShape = renderShape(defaultShape('line', { x: 0, y: 0, width: 20, height: 0 }));
    expect(alphaAt(lineShape, 10, 0)).toBeGreaterThan(200);
    expect(alphaAt(lineShape, 10, 5)).toBe(0);
    const turned = shapeOutline({
      ...defaultShape('rectangle', { x: 0, y: 0, width: 20, height: 20 }),
      rotation: 45,
    });
    const top = Math.min(...turned.map((p) => p.y));
    expect(top).toBeCloseTo(10 - Math.SQRT2 * 10, 5);
  });
});
