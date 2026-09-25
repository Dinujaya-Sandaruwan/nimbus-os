import { describe, expect, it } from 'vitest';

import { MAX_SIZE, MIN_SIZE, screenSizeFor } from './session';

describe('screenSizeFor', () => {
  it('uses the window size, with widths a multiple of 8 and even heights', () => {
    expect(screenSizeFor(1024, 700)).toEqual({ width: 1024, height: 700 });
    expect(screenSizeFor(1037.6, 701.4)).toEqual({ width: 1032, height: 700 });
  });

  it('keeps the screen within the sizes the video card offers', () => {
    expect(screenSizeFor(200, 100)).toEqual(MIN_SIZE);
    expect(screenSizeFor(3840, 2160)).toEqual(MAX_SIZE);
  });
});
