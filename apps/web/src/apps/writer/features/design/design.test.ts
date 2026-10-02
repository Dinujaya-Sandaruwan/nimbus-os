import { EditorState, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { createDocument, docAttrs } from '../../shared/model/document';

import { setPageColor } from './page';
import { currentSpacing, setParagraphSpacing, SPACING_PRESETS } from './spacing';
import { COLOR_SCHEMES, colorSchemeOf, FONT_SCHEMES, fontSchemeOf, THEMES } from './schemes';
import { applyTheme, applyThemeColors, applyThemeFonts } from './theme';

function apply(state: EditorState, command: Command) {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const blank = () => EditorState.create({ doc: createDocument({ locale: 'en-US' }) });

describe('design', () => {
  it('starts on the Office theme, its colours and fonts', () => {
    const { theme } = docAttrs(blank().doc);
    expect(theme).toEqual(OFFICE_THEME);
    expect(colorSchemeOf(theme)?.name).toBe('Office');
    expect(fontSchemeOf(theme)?.name).toBe('Office');
  });

  it('has a full palette in every scheme and theme', () => {
    for (const { colors } of [...COLOR_SCHEMES, ...THEMES]) {
      for (const value of Object.values(colors)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(COLOR_SCHEMES.map(({ name }) => name)).size).toBe(COLOR_SCHEMES.length);
    expect(new Set(FONT_SCHEMES.map(({ name }) => name)).size).toBe(FONT_SCHEMES.length);
  });

  it('mixes a theme with other colours and fonts', () => {
    const facet = THEMES.find(({ name }) => name === 'Facet');
    const grey = COLOR_SCHEMES.find(({ name }) => name === 'Grayscale');
    if (!facet || !grey) throw new Error('missing');
    let state = apply(blank(), applyTheme(facet));
    expect(docAttrs(state.doc).theme.fonts.major).toBe('Trebuchet MS');

    state = apply(state, applyThemeColors(grey.colors));
    state = apply(state, applyThemeFonts('Georgia', 'Georgia'));
    const { theme } = docAttrs(state.doc);
    expect(theme.name).toBe('Facet');
    expect(colorSchemeOf(theme)?.name).toBe('Grayscale');
    expect(fontSchemeOf(theme)?.name).toBe('Georgia');
  });

  it('spaces every paragraph by a preset, from the document defaults', () => {
    const state = blank();
    expect(currentSpacing(state)?.name).toBe('Default');
    const double = SPACING_PRESETS.find(({ name }) => name === 'Double');
    if (!double) throw new Error('missing');
    const next = apply(state, setParagraphSpacing(double));
    expect(docAttrs(next.doc).styles.defaults.para).toMatchObject({
      spaceAfter: 8,
      line: 2,
      lineRule: 'auto',
      widowControl: true,
    });
    expect(currentSpacing(next)?.name).toBe('Double');
  });

  it('colours the pages, and takes the colour off again', () => {
    const coloured = apply(blank(), setPageColor('accent1+80'));
    expect(docAttrs(coloured.doc).background).toBe('accent1+80');
    expect(docAttrs(apply(coloured, setPageColor(null)).doc).background).toBeNull();
  });
});
