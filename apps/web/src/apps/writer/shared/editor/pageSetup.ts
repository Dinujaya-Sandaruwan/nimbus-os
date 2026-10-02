import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import type { PageSetup } from '../model/types';

/** Changing the page setup, as Layout's buttons, Page Setup and the rulers do. */

/** The least text the margins must leave room for, across and down. */
export const MIN_TEXT = 36;

export const pageOf = (state: EditorState): PageSetup => docAttrs(state.doc).page;

/** Whether the margins leave half an inch of text either way, as Word insists. */
export function fitsText(page: PageSetup): boolean {
  const { top, bottom, left, right, gutter } = page.margins;
  return page.width - left - right - gutter >= MIN_TEXT && page.height - top - bottom >= MIN_TEXT;
}

/** Changes the page setup, refusing margins that leave no room for text. */
export const setPageSetup =
  (patch: Partial<PageSetup>): Command =>
  (state, dispatch) => {
    const page = { ...pageOf(state), ...patch };
    if (!page.mirrorMargins) delete page.mirrorMargins;
    if (!fitsText(page)) return false;
    dispatch?.(state.tr.setDocAttribute('page', page));
    return true;
  };
