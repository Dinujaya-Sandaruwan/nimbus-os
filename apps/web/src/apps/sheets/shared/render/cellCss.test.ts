import { describe, expect, it } from 'vitest';

import { borderLine, fillColor, lineCss } from './cellCss';

describe('cellCss', () => {
  it('gives each line style Excel’s thickness and dashes, growing with the zoom', () => {
    const line = (style: Parameters<typeof borderLine>[0]['style'], scale = 1) =>
      borderLine({ style, color: '#FF0000' }, scale);
    expect(line('thin')).toEqual({ width: 1, style: 'solid', dash: null, color: '#FF0000' });
    expect(line('hair').dash).toEqual([1, 1]);
    expect(line('mediumDashDot')).toMatchObject({ width: 2, dash: [9, 3, 3, 3] });
    expect(line('double')).toMatchObject({ width: 3, style: 'double' });
    expect(line('dashDotDot', 2)).toMatchObject({ width: 2, dash: [18, 6, 6, 6, 6, 6] });
  });

  it('draws dashed lines as repeating gradients and unbroken ones as borders', () => {
    expect(lineCss(borderLine({ style: 'thick', color: '#000000' }, 1), true)).toEqual({
      borderTop: '3px solid #000000',
    });
    expect(lineCss(borderLine({ style: 'dashed', color: '#000000' }, 1), false)).toEqual({
      background: 'repeating-linear-gradient(to bottom, #000000 0px 3px, transparent 3px 4px)',
      width: 1,
    });
  });

  it('averages patterns to one colour for the text drawn on them', () => {
    expect(fillColor({ pattern: 'mediumGray', color: '#FFFFFF', patternColor: '#000000' })).toBe(
      '#808080',
    );
  });
});
