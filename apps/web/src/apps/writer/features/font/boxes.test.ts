import { describe, expect, it } from 'vitest';

import { docAttrs, createDocument } from '../../shared/model/document';

import { completeFont, fontLabel, parseFont, parseSize, sizeLabel } from './boxes';

const { theme } = docAttrs(createDocument({ locale: 'en-US' }));

describe('font box', () => {
  it('names the theme fonts as Word does', () => {
    expect(fontLabel('+body', theme)).toBe('Calibri (Body)');
    expect(fontLabel('+heading', theme)).toBe('Calibri Light (Headings)');
    expect(fontLabel('Georgia', theme)).toBe('Georgia');
    expect(fontLabel(undefined, theme)).toBe('');
  });

  it('reads typed fonts', () => {
    expect(parseFont('calibri (body)', theme)).toBe('+body');
    expect(parseFont('Calibri Light (Headings)', theme)).toBe('+heading');
    expect(parseFont('  times new roman ', theme)).toBe('Times New Roman');
    expect(parseFont('Some Font', theme)).toBe('Some Font');
    expect(parseFont('  ', theme)).toBeNull();
  });

  it('completes a font name from its first letters, keeping what was typed', () => {
    expect(completeFont('geo')).toBe('georgia');
    expect(completeFont('Times')).toBe('Times New Roman');
    expect(completeFont('zzz')).toBeUndefined();
    expect(completeFont('')).toBeUndefined();
  });
});

describe('size box', () => {
  it('shows and reads sizes to the half point', () => {
    expect(sizeLabel(10.5)).toBe('10.5');
    expect(sizeLabel(undefined)).toBe('');
    expect(parseSize('13')).toBe(13);
    expect(parseSize('10.3')).toBe(10.5);
    expect(parseSize('0')).toBeNull();
    expect(parseSize('2000')).toBeNull();
    expect(parseSize('big')).toBeNull();
    expect(parseSize('')).toBeNull();
  });
});
