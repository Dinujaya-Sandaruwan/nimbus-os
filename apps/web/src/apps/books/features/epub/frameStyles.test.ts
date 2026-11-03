import { describe, expect, it } from 'vitest';

import type { ReaderPrefs } from '../../shared/prefs';
import { THEMES } from '../../shared/themes';

import { buildUserCss, type FrameGeometry } from './frameStyles';

const prefs = {
  font: 'publisher',
  fontSize: 20,
  lineHeight: 1.5,
  justify: false,
} as ReaderPrefs;

const geometry: FrameGeometry = {
  mode: 'paged',
  width: 600,
  height: 700,
  columnWidth: 600,
  gap: 48,
  rtl: false,
};

describe('buildUserCss', () => {
  it('lays a chapter out in columns of the page size', () => {
    const css = buildUserCss(prefs, THEMES.light, geometry);
    expect(css).toContain('column-width:600px');
    expect(css).toContain('column-gap:48px');
    expect(css).toContain('max-height:700px');
  });

  it('leaves the publisher font alone unless another is chosen', () => {
    expect(buildUserCss(prefs, THEMES.light, geometry)).not.toContain('body *:not');
    expect(buildUserCss({ ...prefs, font: 'georgia' }, THEMES.light, geometry)).toContain(
      'font-family:Georgia',
    );
  });

  it('forces colours only on themes other than light', () => {
    expect(buildUserCss(prefs, THEMES.light, geometry)).not.toContain('body *{color:inherit');
    expect(buildUserCss(prefs, THEMES.dark, geometry)).toContain('color:inherit!important');
  });

  it('flows freely when scrolling', () => {
    const css = buildUserCss(prefs, THEMES.sepia, { ...geometry, mode: 'scroll' });
    expect(css).not.toContain('column-width');
    expect(css).toContain('height:auto');
  });

  it('applies justification without !important, so centred classes still win', () => {
    const css = buildUserCss({ ...prefs, justify: true }, THEMES.light, geometry);
    expect(css).toContain('text-align:justify;');
    expect(css).not.toContain('text-align:justify!');
  });
});
