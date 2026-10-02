import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import type { Scalar } from '../calcValues';

import { hasWildcards, parseCriteria, wildcardRegExp } from './criteria';

const cells: Scalar[] = [
  null,
  0,
  1,
  5,
  '5',
  'apple',
  'Apple pie',
  '',
  true,
  false,
  cellError('#N/A'),
];

/** The cells of the sample that meet `criteria`. */
const matching = (criteria: Scalar) => cells.filter((value) => parseCriteria(criteria).test(value));

describe('criteria', () => {
  it('matches numbers, including text that reads as the number', () => {
    expect(matching(5)).toEqual([5, '5']);
    expect(matching('5')).toEqual([5, '5']);
    expect(matching('=5')).toEqual([5, '5']);
    expect(matching('>=1')).toEqual([1, 5]);
    expect(matching('<1')).toEqual([0]);
    expect(matching('<>5')).toEqual(cells.filter((value) => value !== 5 && value !== '5'));
  });

  it('matches text ignoring case, with wildcards', () => {
    expect(matching('APPLE')).toEqual(['apple']);
    expect(matching('app*')).toEqual(['apple', 'Apple pie']);
    expect(matching('?pple')).toEqual(['apple']);
    expect(matching('*')).toEqual(['5', 'apple', 'Apple pie', '']);
    expect(matching('>b')).toEqual([]);
    expect(matching('<b')).toEqual(['5', 'apple', 'Apple pie', '']);
    expect(matching('<>apple')).toHaveLength(cells.length - 1);
  });

  it('matches blanks, logicals and errors', () => {
    expect(matching('')).toEqual([null, '']);
    expect(matching('=')).toEqual([null]);
    expect(matching('<>')).toEqual(cells.filter((value) => value !== null));
    expect(matching(true)).toEqual([true]);
    expect(matching('false')).toEqual([false]);
    expect(matching('#N/A')).toEqual([cellError('#N/A')]);
    expect(matching(null)).toEqual([0]);
    expect(parseCriteria('<>').matchesBlank).toBe(false);
    expect(parseCriteria('<>5').matchesBlank).toBe(true);
  });

  it('escapes wildcards with ~', () => {
    expect(hasWildcards('a~*')).toBe(false);
    expect(hasWildcards('a~~*')).toBe(true);
    expect(wildcardRegExp('a~*b').test('a*b')).toBe(true);
    expect(wildcardRegExp('a~*b').test('axb')).toBe(false);
    expect(wildcardRegExp('(1.5)?').test('(1.5)x')).toBe(true);
    expect(parseCriteria('what~?').test('what?')).toBe(true);
    expect(parseCriteria('what~?').test('whatx')).toBe(false);
  });
});
