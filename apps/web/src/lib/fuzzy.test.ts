import { describe, expect, it } from 'vitest';

import { fuzzyScore } from './fuzzy';

describe('fuzzyScore', () => {
  it('ranks exact, prefix, word and substring matches in that order', () => {
    const exact = fuzzyScore('terminal', 'Terminal');
    const prefix = fuzzyScore('term', 'Terminal');
    const word = fuzzyScore('mon', 'System Monitor');
    const inner = fuzzyScore('min', 'Terminal');
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(inner);
  });

  it('matches subsequences and rejects missing characters', () => {
    expect(fuzzyScore('tml', 'Terminal')).toBeGreaterThan(0);
    expect(fuzzyScore('xyz', 'Terminal')).toBe(0);
  });
});
