import { rangeContains, type RangeRef } from './address';

/**
 * Insert > Link: cells that open somewhere when clicked. A link goes
 * outside the workbook (`address`: a web page, a file or a `mailto:`), or
 * to a place in it (`location`: `Sheet1!A1` or a defined name), or both
 * (a place in another file).
 */
export interface Hyperlink {
  /** The cells the link is on. */
  range: RangeRef;
  address?: string;
  location?: string;
  /** The ScreenTip shown on hovering the link. */
  tooltip?: string;
}

/** The link on a cell: the last one covering it, as Excel takes. */
export function hyperlinkAt(
  links: readonly Hyperlink[] | undefined,
  row: number,
  col: number,
): Hyperlink | undefined {
  if (!links) return undefined;
  for (let i = links.length - 1; i >= 0; i--) {
    const link = links[i];
    if (link && rangeContains(link.range, row, col)) return link;
  }
  return undefined;
}
