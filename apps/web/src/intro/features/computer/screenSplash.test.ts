import { describe, expect, it } from 'vitest';

import { MONITOR } from '@/intro/shared/layout';

import { splashMarkOnPage } from './screenSplash';

describe('where the splash lands on the page', () => {
  it('sizes the mark to a share of the boot screen, in step with the panel', () => {
    const near = splashMarkOnPage(1000);
    const far = splashMarkOnPage(500);
    expect(near.scale).toBeCloseTo(far.scale * 2);
    // At 1024 pixels across, the panel draws its 56-pixel mark at 56 pixels.
    expect(splashMarkOnPage(1024 / MONITOR.screenWidth).scale).toBeCloseTo(56 / 92);
  });

  it('sits a little above the middle of the panel', () => {
    const { above } = splashMarkOnPage(1000);
    expect(above).toBeGreaterThan(0);
    expect(above).toBeLessThan(MONITOR.screenHeight * 1000 * 0.1);
  });
});
