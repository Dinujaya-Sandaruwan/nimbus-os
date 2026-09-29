import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import {
  MARGIN_PRESETS,
  withOrientation,
  type MarginPreset,
  type PaperSize,
} from '../../shared/model/page';
import type { PageSetup } from '../../shared/model/types';

export const PAGE_SETUP_DIALOG = 'pageSetup';

/** The smallest and largest a page's side can be, as Word's Paper boxes allow. */
export const MIN_PAGE = 12;
export const MAX_PAGE = 1584;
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

/** Layout ▸ Margins: one of Word's sets of margins. */
export const setMarginPreset =
  (preset: MarginPreset): Command =>
  (state, dispatch) => {
    const { margins } = pageOf(state);
    return setPageSetup({
      margins: { ...margins, ...preset.margins, gutter: 0 },
      mirrorMargins: preset.mirrored ?? false,
    })(state, dispatch);
  };

/** The margin set a page uses, if it's one of Word's. */
export function marginPresetOf(page: PageSetup): MarginPreset | undefined {
  return MARGIN_PRESETS.find(
    ({ margins, mirrored }) =>
      (['top', 'bottom', 'left', 'right'] as const).every(
        (side) => Math.abs(margins[side] - page.margins[side]) < 0.5,
      ) &&
      page.margins.gutter === 0 &&
      Boolean(mirrored) === Boolean(page.mirrorMargins),
  );
}

/** Layout ▸ Orientation: the page turned, its margins turned with it. */
export const setOrientation =
  (orientation: PageSetup['orientation']): Command =>
  (state, dispatch) => {
    const page = pageOf(state);
    if (page.orientation === orientation) return true;
    return setPageSetup(withOrientation(page, orientation))(state, dispatch);
  };

/** Layout ▸ Size: a paper size, kept the way round the page is. */
export const setPaperSize =
  (paper: Pick<PaperSize, 'width' | 'height'>): Command =>
  (state, dispatch) => {
    const landscape = pageOf(state).orientation === 'landscape';
    const [short, long] = [
      Math.min(paper.width, paper.height),
      Math.max(paper.width, paper.height),
    ];
    return setPageSetup(
      landscape ? { width: long, height: short } : { width: short, height: long },
    )(state, dispatch);
  };
