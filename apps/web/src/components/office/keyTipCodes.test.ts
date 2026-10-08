import { describe, expect, it } from 'vitest';

import { keyTipCodes, matchKeyTip } from './keyTipCodes';

describe('keyTipCodes', () => {
  it('gives a lone initial alone and shared ones a second letter', () => {
    expect(keyTipCodes(['Cut', 'Copy', 'Bold', 'Format Painter', 'Font', 'Font Size'])).toEqual([
      'CU',
      'CO',
      'B',
      'FP',
      'FO',
      'FS',
    ]);
  });

  it('never makes one tip the start of another, nor two the same', () => {
    const codes = keyTipCodes(['Size', 'Size', 'Size', 'S', 'Spacing', '1.0', 'Tabs']);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes)
      for (const other of codes) if (other !== code) expect(other.startsWith(code)).toBe(false);
  });
});

describe('matchKeyTip', () => {
  const codes = ['H', 'N', 'JH', 'JD'];

  it('runs a tip typed in full and narrows on the start of one', () => {
    expect(matchKeyTip(codes, 'N')).toEqual({ kind: 'run', index: 1 });
    expect(matchKeyTip(codes, 'J')).toEqual({ kind: 'narrow' });
    expect(matchKeyTip(codes, 'JD')).toEqual({ kind: 'run', index: 3 });
    expect(matchKeyTip(codes, 'Z')).toEqual({ kind: 'none' });
  });
});
