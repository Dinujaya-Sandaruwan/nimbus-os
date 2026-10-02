import type { Command } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import type { Theme, ThemeColors } from '../../shared/model/types';

/** Gives the document a whole new theme: its colours and its fonts. */
export const applyTheme =
  (theme: Theme): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setDocAttribute('theme', theme));
    return true;
  };

/** Keeps the theme but swaps its colours, as Design ▸ Colors does. */
export const applyThemeColors =
  (colors: ThemeColors): Command =>
  (state, dispatch) =>
    applyTheme({ ...docAttrs(state.doc).theme, colors })(state, dispatch);

/** Keeps the theme but swaps its heading and body fonts, as Design ▸ Fonts does. */
export const applyThemeFonts =
  (major: string, minor: string): Command =>
  (state, dispatch) =>
    applyTheme({ ...docAttrs(state.doc).theme, fonts: { major, minor } })(state, dispatch);
