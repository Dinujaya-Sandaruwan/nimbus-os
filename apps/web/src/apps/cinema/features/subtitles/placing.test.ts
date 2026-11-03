import { describe, expect, it } from 'vitest';

import { plannedStack, subtitleBottom } from './placing';

const WIDE = { boxHeight: 680, pictureHeight: 300, clearance: 84, raise: 0 };

describe('subtitleBottom', () => {
  it('keeps lines wholly in the black bar when they fit above the controls', () => {
    expect(subtitleBottom({ ...WIDE, stack: 60 })).toBe(84);
  });

  it('keeps lines wholly inside the picture when they do not fit in the bar', () => {
    const bottom = subtitleBottom({ ...WIDE, stack: 120 });
    const bar = (680 - 300) / 2;
    expect(bottom).toBeGreaterThan(bar);
  });

  it('never leaves a stack across the edge of the picture, however tall', () => {
    const bar = (680 - 300) / 2;
    for (let stack = 10; stack < 280; stack += 10) {
      for (let raise = 0; raise <= 0.4; raise += 0.02) {
        const bottom = subtitleBottom({ ...WIDE, stack, raise });
        const crosses = bottom < bar && bottom + stack > bar;
        expect(crosses).toBe(false);
        if (bottom >= bar) expect(bottom + stack).toBeLessThanOrEqual(680 - bar);
      }
    }
  });

  it('stays clear of the controls on a picture that fills the window', () => {
    expect(subtitleBottom({ ...WIDE, pictureHeight: 680, stack: 60 })).toBe(84);
  });

  it('moves with every step of Height, from the first', () => {
    const bottoms = [0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12].map((raise) =>
      subtitleBottom({ ...WIDE, pictureHeight: 680, stack: 60, raise }),
    );
    expect(new Set(bottoms).size).toBe(bottoms.length);
  });
});

describe('plannedStack', () => {
  it('allows for a second language', () => {
    const one = plannedStack(680, 1, 'en', null);
    expect(plannedStack(680, 1, 'en', { language: 'si' })).toBeGreaterThan(one * 1.5);
  });

  it('grows with the text size', () => {
    expect(plannedStack(680, 2, 'en', null)).toBeCloseTo(plannedStack(680, 1, 'en', null) * 2);
  });
});
