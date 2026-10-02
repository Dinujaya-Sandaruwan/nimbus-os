import { describe, expect, it } from 'vitest';

import { firstFor, lineFor, lineKind, specialOf } from './dialog';

describe('paragraph dialog line spacing', () => {
  it('names the spacing a paragraph has', () => {
    expect(lineKind({ line: 1, lineRule: 'auto' })).toBe('single');
    expect(lineKind({ line: 1.5 })).toBe('oneHalf');
    expect(lineKind({ line: 2, lineRule: 'auto' })).toBe('double');
    expect(lineKind({ line: 1.08, lineRule: 'auto' })).toBe('multiple');
    expect(lineKind({ line: 2, lineRule: 'atLeast' })).toBe('atLeast');
    expect(lineKind({ line: 14, lineRule: 'exact' })).toBe('exactly');
    expect(lineKind({})).toBe('');
  });

  it('starts a new choice at Word’s sizes, keeping one in the same terms', () => {
    expect(lineFor('double', { line: 12, lineRule: 'exact' })).toEqual({
      line: 2,
      lineRule: 'auto',
    });
    expect(lineFor('multiple', { line: 1, lineRule: 'auto' })).toEqual({
      line: 3,
      lineRule: 'auto',
    });
    expect(lineFor('multiple', { line: 1.08, lineRule: 'auto' }).line).toBe(1.08);
    expect(lineFor('exactly', { line: 1.08, lineRule: 'auto' })).toEqual({
      line: 12,
      lineRule: 'exact',
    });
    expect(lineFor('exactly', { line: 15, lineRule: 'atLeast' })).toEqual({
      line: 15,
      lineRule: 'exact',
    });
  });
});

describe('paragraph dialog special indent', () => {
  it('reads a first-line indent as first line, hanging or none', () => {
    expect(specialOf(18)).toBe('firstLine');
    expect(specialOf(-36)).toBe('hanging');
    expect(specialOf(0)).toBe('none');
    expect(specialOf(undefined)).toBe('');
  });

  it('sets a hanging indent as a negative first line, half an inch unless sized', () => {
    expect(firstFor('hanging', 0)).toBe(-36);
    expect(firstFor('hanging', 18)).toBe(-18);
    expect(firstFor('firstLine', -18)).toBe(18);
    expect(firstFor('none', 18)).toBe(0);
  });
});
