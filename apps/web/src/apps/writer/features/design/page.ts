import type { Command } from 'prosemirror-state';

/** Design ▸ Page Color: the colour every page is drawn on, or plain paper for null. */
export const setPageColor =
  (color: string | null): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setDocAttribute('background', color));
    return true;
  };
