import { describe, expect, it } from 'vitest';

import { insetFor } from './motion';

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

describe('insetFor', () => {
  it('clips the window down to the cover', () => {
    expect(insetFor(rect(100, 50, 800, 600), rect(200, 150, 100, 150))).toBe(
      'inset(100px 600px 350px 100px round 6px)',
    );
  });

  it('never insets by a negative amount when the cover is partly out of view', () => {
    expect(insetFor(rect(0, 0, 800, 600), rect(10, -40, 100, 150))).toBe(
      'inset(0px 690px 490px 10px round 6px)',
    );
  });
});
