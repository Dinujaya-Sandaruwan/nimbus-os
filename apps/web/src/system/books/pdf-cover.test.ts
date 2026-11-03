import { describe, expect, it } from 'vitest';

import { looksBlank } from './pdf-cover';

function page(shade: (pixel: number) => number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(4 * 10_000);
  for (let pixel = 0; pixel < 10_000; pixel += 1) {
    pixels.fill(shade(pixel), pixel * 4, pixel * 4 + 3);
    pixels[pixel * 4 + 3] = 255;
  }
  return pixels;
}

describe('looksBlank', () => {
  it('sees an empty white page, or a slightly noisy scan of one', () => {
    expect(looksBlank(page(() => 255))).toBe(true);
    expect(looksBlank(page((pixel) => 250 + (pixel % 3)))).toBe(true);
  });

  it('sees a flat coloured page as blank too', () => {
    expect(looksBlank(page(() => 90))).toBe(true);
  });

  it('sees a picture', () => {
    expect(looksBlank(page((pixel) => (pixel < 3000 ? 40 : 230)))).toBe(false);
  });

  it('calls no pixels blank', () => {
    expect(looksBlank(new Uint8ClampedArray())).toBe(true);
  });
});
