import { describe, expect, it } from 'vitest';

import { hyperlinkAt, type Hyperlink } from './hyperlink';

describe('hyperlinkAt', () => {
  const under: Hyperlink = { range: { top: 0, left: 0, bottom: 4, right: 0 }, address: 'a' };
  const over: Hyperlink = { range: { top: 2, left: 0, bottom: 2, right: 0 }, address: 'b' };

  it('finds the last link covering a cell', () => {
    expect(hyperlinkAt([under, over], 2, 0)).toBe(over);
    expect(hyperlinkAt([under, over], 3, 0)).toBe(under);
  });

  it('finds none outside every link, or with none', () => {
    expect(hyperlinkAt([under], 0, 1)).toBeUndefined();
    expect(hyperlinkAt(undefined, 0, 0)).toBeUndefined();
  });
});
