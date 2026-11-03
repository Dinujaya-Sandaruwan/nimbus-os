import { describe, expect, it } from 'vitest';

import { pickWash } from './wash';

const fill = (count: number, pixel: number[]) => Array.from({ length: count }, () => pixel).flat();

describe('pickWash', () => {
  it('finds the main colour, ignoring greys', () => {
    const wash = pickWash([...fill(50, [128, 128, 128, 255]), ...fill(50, [200, 40, 40, 255])]);
    expect(wash).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    const hue = Number(/hsl\((\d+)/.exec(wash ?? '')?.[1]);
    expect(hue < 10 || hue > 350).toBe(true);
  });

  it('lets a large area beat a bright speck', () => {
    const wash = pickWash([...fill(2, [255, 0, 0, 255]), ...fill(90, [30, 60, 170, 255])]);
    const hue = Number(/hsl\((\d+)/.exec(wash ?? '')?.[1]);
    expect(hue).toBeGreaterThan(200);
    expect(hue).toBeLessThan(250);
  });

  it('keeps very dark colours readable', () => {
    const wash = pickWash(fill(10, [40, 5, 5, 255]));
    expect(wash).toMatch(/ 35%\)$/);
  });

  it('has nothing to say about black, white or see-through pictures', () => {
    expect(pickWash(fill(10, [0, 0, 0, 255]))).toBeNull();
    expect(pickWash(fill(10, [255, 255, 255, 255]))).toBeNull();
    expect(pickWash(fill(10, [200, 40, 40, 0]))).toBeNull();
  });
});
