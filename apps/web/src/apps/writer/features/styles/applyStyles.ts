import type { Command } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { displayName } from '../../shared/model/resolve';
import type { StyleDef, Styles } from '../../shared/model/types';

import { applyStyle } from './apply';
import { newDraft, saveStyle } from './define';
import { isHalf } from './pane';

/** The Apply Styles pane's name in the store, which Ctrl+Shift+S shows. */
export const APPLY_STYLES_PANE = 'apply-styles';

/** Every style Apply Styles can name, by name: each paragraph and character style but linked halves. */
export function nameableStyles(styles: Styles): StyleDef[] {
  return Object.values(styles.byId)
    .filter(
      (style) =>
        (style.type === 'paragraph' || style.type === 'character') && !isHalf(styles, style),
    )
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

/** The style a typed name names, ignoring case as Word does. */
export function styleNamed(styles: Styles, name: string): StyleDef | undefined {
  const wanted = name.trim().toLowerCase();
  return nameableStyles(styles).find((style) => displayName(style).toLowerCase() === wanted);
}

/** AutoComplete: the first style name the typed text begins, or null when none does. */
export function completeName(styles: Styles, typed: string): string | null {
  const start = typed.toLowerCase();
  if (!start) return null;
  const found = nameableStyles(styles).find((style) =>
    displayName(style).toLowerCase().startsWith(start),
  );
  return found ? displayName(found) : null;
}

/**
 * Apply Styles' Apply: puts the named style on the selection, or, for a
 * name no style has, makes a new style of the selection's formatting.
 */
export function applyByName(name: string): Command {
  return (state, dispatch) => {
    const style = styleNamed(docAttrs(state.doc).styles, name);
    if (style) return applyStyle(style.id)(state, dispatch);
    return saveStyle({ ...newDraft(state), name: name.trim() }, null)(state, dispatch);
  };
}
