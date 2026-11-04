import { describe, expect, it } from 'vitest';

import { drawMath, mathDrawn } from './math';

describe('drawMath', () => {
  it('draws a formula, in a line or as a block', async () => {
    const line = await drawMath('x^2', false);
    expect(line).toHaveProperty('html', expect.stringContaining('class="katex"'));
    const block = await drawMath('x^2', true);
    expect(block).toHaveProperty('html', expect.stringContaining('katex-display'));
  });

  it('has a formula ready at once the second time', async () => {
    expect(mathDrawn('y^2', false)).toBeNull();
    await drawMath('y^2', false);
    expect(mathDrawn('y^2', false)).toHaveProperty('html');
  });

  it('says what’s wrong in words', async () => {
    const drawing = await drawMath('x^{', false);
    expect(drawing).toHaveProperty('error');
    if ('error' in drawing) {
      expect(drawing.error).toMatch(/^Expected/);
      expect(drawing.error).not.toContain('KaTeX parse error');
    }
  });

  it('doesn’t quote the formula back in what it says is wrong', async () => {
    const drawing = await drawMath('\\frac{1}{ \\wrongcommand{2}', false);
    expect(drawing).toHaveProperty('error');
    if ('error' in drawing) {
      expect(drawing.error).not.toContain('wrongcommand');
      expect(drawing.error).toMatch(/at end of input\.$/);
    }
  });

  it('won’t make a link out of a note’s formula', async () => {
    const drawing = await drawMath('\\href{javascript:alert(1)}{x}', false);
    expect(JSON.stringify(drawing)).not.toContain('href="javascript');
  });
});
