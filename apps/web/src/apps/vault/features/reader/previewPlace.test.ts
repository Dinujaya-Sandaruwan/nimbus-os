import { describe, expect, it } from 'vitest';

import { placePreview, PREVIEW_HEIGHT, PREVIEW_WIDTH } from './previewPlace';

const host = { width: 1000, height: 800 };
const at = (left: number, top: number, width = 60, height = 20) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('placePreview', () => {
  it('goes under a link with room', () => {
    expect(placePreview(at(100, 100), host, 'below')).toEqual({
      left: 100,
      width: PREVIEW_WIDTH,
      top: 126,
      maxHeight: PREVIEW_HEIGHT,
    });
  });

  it('goes over a link near the bottom, growing upwards', () => {
    const place = placePreview(at(100, 760), host, 'below');
    expect(place.top).toBeUndefined();
    expect(place.bottom).toBe(46);
    expect(place.maxHeight).toBe(PREVIEW_HEIGHT);
  });

  it('stays within the host at the right edge', () => {
    expect(placePreview(at(900, 100), host, 'below').left).toBe(1000 - PREVIEW_WIDTH - 8);
  });

  it('fits a window narrower than the popover', () => {
    const place = placePreview(at(20, 20), { width: 300, height: 800 }, 'below');
    expect(place.width).toBe(284);
    expect(place.left).toBe(8);
  });

  it('goes beside a row in a left panel', () => {
    const place = placePreview(at(0, 100, 220), host, 'beside');
    expect(place.left).toBe(226);
    expect(place.top).toBe(100);
  });

  it('goes to the left of a row in a right panel', () => {
    const place = placePreview(at(760, 100, 240), host, 'beside');
    expect(place.left).toBe(760 - 6 - PREVIEW_WIDTH);
  });

  it('is pushed up from the bottom beside a low row', () => {
    const place = placePreview(at(0, 780, 220), host, 'beside');
    expect(place.top).toBe(800 - PREVIEW_HEIGHT - 8);
  });
});
