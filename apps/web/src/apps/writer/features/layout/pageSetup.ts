import type { Command } from 'prosemirror-state';

import { pageOf, setPageSetup } from '../../shared/editor/pageSetup';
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
