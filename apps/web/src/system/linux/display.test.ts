import { describe, expect, it } from 'vitest';

import { MAX_SIZE, MIN_SIZE, screenSizeFor } from './display';

const MiB = 1024 * 1024;

describe('screenSizeFor', () => {
  it('covers the page, with widths a multiple of 8 and even heights', () => {
    expect(screenSizeFor(1024, 700)).toEqual({ width: 1024, height: 700 });
    expect(screenSizeFor(1437.6, 801.4)).toEqual({ width: 1440, height: 802 });
  });

  it('keeps the screen within the sizes the video card offers', () => {
    expect(screenSizeFor(200, 100)).toEqual(MIN_SIZE);
    expect(screenSizeFor(3840, 2160)).toEqual(MAX_SIZE);
  });

  it('fits the screen twice into video memory', () => {
    expect(screenSizeFor(2560, 1600, 32 * MiB)).toEqual(MAX_SIZE);
    const size = screenSizeFor(2560, 1440, 16 * MiB);
    expect(size.width * size.height * 8).toBeLessThanOrEqual(16 * MiB);
    expect(size.width % 8).toBe(0);
    expect(size.width / size.height).toBeCloseTo(2560 / 1440, 1);
  });
});
