import { describe, expect, it } from 'vitest';

import { parsePageRange } from './pageRange';

describe('parsePageRange', () => {
  it('reads pages and ranges between commas, from 0', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange('5,2;2', 10)).toEqual([1, 4]);
  });

  it('runs an open range to the end or from the start', () => {
    expect(parsePageRange('8-', 10)).toEqual([7, 8, 9]);
    expect(parsePageRange('-2', 10)).toEqual([0, 1]);
  });

  it('leaves out pages past the last', () => {
    expect(parsePageRange('2-9', 3)).toEqual([1, 2]);
    expect(parsePageRange('7', 3)).toBeNull();
  });

  it('refuses what isn’t a range', () => {
    expect(parsePageRange('', 3)).toBeNull();
    expect(parsePageRange('a', 3)).toBeNull();
    expect(parsePageRange('3-1', 3)).toBeNull();
    expect(parsePageRange('0', 3)).toBeNull();
    expect(parsePageRange('-', 3)).toBeNull();
  });
});
