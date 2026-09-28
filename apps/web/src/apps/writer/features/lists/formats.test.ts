import { describe, expect, it } from 'vitest';

import { numberLevels } from '../../shared/model/numbering';

import { numberFormatLevel, splitFormat } from './formats';
import { firstOf, markerText } from './library';

const decimal = firstOf(numberLevels());

describe('list formats', () => {
  it('splits a first level around its number', () => {
    expect(splitFormat('%1.')).toEqual({ before: '', after: '.' });
    expect(splitFormat('Step %1:')).toEqual({ before: 'Step ', after: ':' });
    expect(splitFormat('•')).toEqual({ before: '•', after: '' });
  });

  it('makes a first level from a number style and the text around it', () => {
    const level = numberFormatLevel(decimal, {
      format: 'upperRoman',
      before: 'Part ',
      after: ' —',
      align: 'right',
    });
    expect(level).toMatchObject({ format: 'upperRoman', text: 'Part %1 —', align: 'right' });
    expect(markerText(level, 4)).toBe('Part IV —');
    expect(level.indent).toBe(decimal.indent);
  });

  it('keeps a typed % from counting another level', () => {
    const level = numberFormatLevel(decimal, {
      format: 'decimal',
      before: '%2',
      after: '%',
      align: 'left',
    });
    expect(level.text).toBe('2%1%');
  });
});
