import { describe, expect, it } from 'vitest';

import type { ParaProps } from '../../shared/model/types';

import { nextStop, tabWidth } from './tabStops';

const none = { width: 0, before: 0 };

describe('tab stops', () => {
  it('goes to the next default stop when the paragraph sets none', () => {
    expect(nextStop(0, {}, 36).pos).toBe(36);
    expect(nextStop(40, {}, 36).pos).toBe(72);
    // Text already at a stop goes on to the next one.
    expect(nextStop(36, {}, 36).pos).toBe(72);
  });

  it('goes to the paragraph’s own stops, and default stops only after the last', () => {
    const para = {
      tabs: [
        { pos: 100, align: 'right', leader: 'dot' },
        { pos: 150, align: 'bar', leader: 'none' },
        { pos: 200, align: 'center', leader: 'none', clear: true },
      ],
    } satisfies ParaProps;
    expect(nextStop(10, para, 36)).toEqual({ pos: 100, align: 'right', leader: 'dot' });
    // Bar and cleared stops don't stop text; the defaults carry on past 100.
    expect(nextStop(110, para, 36).pos).toBe(144);
  });

  it('stops at a hanging indent', () => {
    const para = { indentLeft: 18, indentFirst: -18 };
    expect(nextStop(6, para, 36).pos).toBe(18);
    expect(nextStop(20, para, 36).pos).toBe(36);
  });

  it('makes room for the text after right, centred and decimal stops', () => {
    const at = (align: 'left' | 'right' | 'center' | 'decimal') =>
      ({ pos: 100, align, leader: 'none' }) as const;
    const after = { width: 40, before: 30 };
    expect(tabWidth(20, at('left'), after)).toBe(80);
    expect(tabWidth(20, at('right'), after)).toBe(40);
    expect(tabWidth(20, at('center'), after)).toBe(60);
    expect(tabWidth(20, at('decimal'), after)).toBe(50);
    // Text too wide for the room left pushes past the stop, never back.
    expect(tabWidth(90, at('right'), after)).toBe(0);
    expect(tabWidth(20, at('left'), none)).toBe(80);
  });
});
