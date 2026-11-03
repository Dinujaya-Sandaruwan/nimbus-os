import { describe, expect, it } from 'vitest';

import { usableTitle } from './open';

describe('usableTitle', () => {
  it('keeps a real title', () => {
    expect(usableTitle('The Sea Around the Harbour')).toBe(true);
    expect(usableTitle('Input and Output in Practice')).toBe(true);
  });

  it('turns down what a tool wrote there', () => {
    for (const title of ['', 'report.pdf', 'chapter1.indd', 'Untitled-3', 'Microsoft Word - draft', 'Some Printer Output']) {
      expect(usableTitle(title)).toBe(false);
    }
  });
});
