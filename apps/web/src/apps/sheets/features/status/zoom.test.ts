import { describe, expect, it } from 'vitest';

import { sliderAt, zoomAt, zoomStep } from './zoom';

describe('the zoom slider', () => {
  it('puts 100% in the middle, 10% and 400% at the ends', () => {
    expect(sliderAt(100)).toBe(50);
    expect(sliderAt(10)).toBe(0);
    expect(sliderAt(400)).toBe(100);
    expect(zoomAt(sliderAt(250))).toBe(250);
    expect(zoomAt(49)).toBe(100);
  });

  it('steps to the next multiple of ten', () => {
    expect(zoomStep(100, 1)).toBe(110);
    expect(zoomStep(87, -1)).toBe(80);
    expect(zoomStep(87, 1)).toBe(90);
    expect(zoomStep(10, -1)).toBe(10);
    expect(zoomStep(400, 1)).toBe(400);
  });
});
