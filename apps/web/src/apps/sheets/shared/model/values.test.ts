import { describe, expect, it } from 'vitest';

import { cellError, isCellError, parseError } from './values';

describe('cell values', () => {
  it('gives one error value per code', () => {
    expect(cellError('#DIV/0!')).toBe(cellError('#DIV/0!'));
    expect(cellError('#N/A')).toEqual({ error: '#N/A' });
    expect(Object.isFrozen(cellError('#REF!'))).toBe(true);
  });

  it('tells errors from other values', () => {
    expect(isCellError(cellError('#VALUE!'))).toBe(true);
    for (const value of [0, '', 'x', true, null, {}]) expect(isCellError(value)).toBe(false);
  });

  it('reads errors as typed, in any case', () => {
    expect(parseError('#div/0!')).toBe(cellError('#DIV/0!'));
    expect(parseError('#name?')).toBe(cellError('#NAME?'));
    expect(parseError('#OOPS!')).toBeUndefined();
  });
});
