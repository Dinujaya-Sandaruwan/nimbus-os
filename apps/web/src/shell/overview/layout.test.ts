import { describe, expect, it } from 'vitest';

import { overviewLayout } from './layout';

const area = { x: 0, y: 150, width: 1440, height: 700 };

function overlaps(a: { x: number; y: number; width: number; height: number }, b: typeof a) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('overviewLayout', () => {
  it('never enlarges a single small window', () => {
    const layout = overviewLayout(
      [{ id: 'a', bounds: { x: 0, y: 0, width: 400, height: 300 } }],
      area,
    );
    expect(layout.get('a')).toMatchObject({ width: 400, height: 300 });
  });

  it('places many windows inside the area without overlap', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({
      id: String(i),
      bounds: { x: i * 30, y: i * 20, width: 900, height: 600 },
    }));
    const layout = overviewLayout(items, area);
    const rects = [...layout.values()];
    expect(rects).toHaveLength(7);
    for (const rect of rects) {
      expect(rect.x).toBeGreaterThanOrEqual(area.x);
      expect(rect.y).toBeGreaterThanOrEqual(area.y);
      expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.height);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
      }
    }
  });

  it('keeps aspect ratios', () => {
    const layout = overviewLayout(
      [
        { id: 'wide', bounds: { x: 0, y: 0, width: 1200, height: 400 } },
        { id: 'tall', bounds: { x: 0, y: 0, width: 400, height: 800 } },
      ],
      area,
    );
    const wide = layout.get('wide')!;
    expect(wide.width / wide.height).toBeCloseTo(3, 1);
  });
});
