import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';

export const hyphenationOn = (state: EditorState): boolean =>
  docAttrs(state.doc).settings.hyphenation;

/** Layout ▸ Hyphenation: breaks words at line ends the language allows, or none. */
export const setHyphenation =
  (hyphenation: boolean): Command =>
  (state, dispatch) => {
    const { settings } = docAttrs(state.doc);
    if (settings.hyphenation === hyphenation) return false;
    dispatch?.(state.tr.setDocAttribute('settings', { ...settings, hyphenation }));
    return true;
  };
