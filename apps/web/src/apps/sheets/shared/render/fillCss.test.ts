import { describe, expect, it } from 'vitest';

import { fillBackground, gradientCss, patternCoverage, patternTile } from './fillCss';

describe('fillCss', () => {
  it('shades each gray pattern by the share Excel names it after', () => {
    expect(patternCoverage('darkGray')).toBe(0.75);
    expect(patternCoverage('mediumGray')).toBe(0.5);
    expect(patternCoverage('lightGray')).toBe(0.25);
    expect(patternCoverage('gray125')).toBe(0.125);
    expect(patternCoverage('gray0625')).toBe(0.0625);
    expect(patternCoverage('solid')).toBe(0);
  });

  it('draws patterns as a pixel tile over the background colour', () => {
    expect(decodeURIComponent(patternTile('lightHorizontal', '#FF0000'))).toContain(
      'fill="#FF0000"',
    );
    const css = fillBackground({ pattern: 'darkUp', color: '#FFFF00', patternColor: '#0000FF' }, 2);
    expect(css).toMatch(/^url\("data:image\/svg\+xml,.+"\) 0 0 \/ 16px 16px, #FFFF00$/);
    expect(fillBackground({ pattern: 'solid', color: '#00FF00' })).toBe('#00FF00');
    expect(fillBackground(null)).toBeUndefined();
  });

  it('turns Excel gradients into CSS ones', () => {
    const stops = [
      { position: 0, color: '#FFFFFF' },
      { position: 1, color: '#000000' },
    ];
    const box = { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5 };
    expect(gradientCss({ type: 'linear', degree: 90, ...box, stops })).toBe(
      'linear-gradient(180deg, #FFFFFF 0%, #000000 100%)',
    );
    expect(gradientCss({ type: 'path', degree: 0, ...box, stops })).toBe(
      'radial-gradient(farthest-corner at 50% 50%, #FFFFFF 0%, #000000 100%)',
    );
  });
});
