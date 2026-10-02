import { describe, expect, it } from 'vitest';

import { symbolText } from './symbolFonts';

describe('symbolText', () => {
  it('shows Word’s Symbol and Wingdings bullets as Unicode, without the font', () => {
    expect(symbolText('', 'Symbol')).toEqual({ text: '•', font: false });
    expect(symbolText('', 'Wingdings')).toEqual({ text: '▪', font: false });
    expect(symbolText('', 'wingdings')).toEqual({ text: '➢', font: false });
  });

  it('leaves other fonts’ bullets and unknown codes as they are', () => {
    expect(symbolText('o', 'Courier New')).toEqual({ text: 'o', font: true });
    expect(symbolText('•', undefined)).toEqual({ text: '•', font: true });
    expect(symbolText('', 'Symbol')).toEqual({ text: '', font: true });
  });
});
