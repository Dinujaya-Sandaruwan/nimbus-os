import { describe, expect, it } from 'vitest';

import { plainLine } from './plainLine';

describe('plainLine', () => {
  it.each([
    ['### A heading', 'A heading'],
    ['> quoted **bold** words', 'quoted bold words'],
    ['> [!note] A callout', 'A callout'],
    ['- [x] done `code` here', 'done code here'],
    ['1. *first* and _second_ and ***both***', 'first and second and both'],
    ['==marked== and ~~struck~~', 'marked and struck'],
    ['see [[Other note]] and [[Other|that one]]', 'see Other note and that one'],
    ['a [site](https://example.com/a_b) and ![pic](p.png)', 'a site and pic'],
  ])('reads %s', (line, plain) => {
    expect(plainLine(line)).toBe(plain);
  });

  it('leaves alone what only looks like marks', () => {
    expect(plainLine('2 * 3 * 4 and snake_case_name')).toBe('2 * 3 * 4 and snake_case_name');
  });
});
