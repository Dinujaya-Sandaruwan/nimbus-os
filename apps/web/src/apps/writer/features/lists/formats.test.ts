import { describe, expect, it } from 'vitest';

import { bulletLevels, numberLevels } from '../../shared/model/numbering';

import { bulletLevel, charCode, codeChar, numberFormatLevel, splitFormat } from './formats';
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

  it('reads and writes characters by their code', () => {
    expect(charCode('•')).toBe('2022');
    expect(charCode('A')).toBe('0041');
    expect(codeChar('2022')).toBe('•');
    expect(codeChar('U+27a2')).toBe('➢');
    expect(codeChar('1F600')).toBe('😀');
    expect(codeChar('9')).toBeNull();
    expect(codeChar('d800')).toBeNull();
    expect(codeChar('bullet')).toBeNull();
  });

  it("makes a bullet, dropping the old bullet's font", () => {
    const circle = bulletLevels()[1]!;
    expect(circle.run).toEqual({ font: 'Courier New' });
    expect(bulletLevel(circle, 'o', 'left').run).toEqual({ font: 'Courier New' });
    const star = bulletLevel(circle, '★', 'center');
    expect(star).toMatchObject({ format: 'bullet', text: '★', align: 'center', run: {} });
    expect(star.indent).toBe(circle.indent);
  });
});
