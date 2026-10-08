import { rangeContains, rangesOverlap, type RangeRef } from './address';
import { subtractRanges } from './rangeList';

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

/**
 * `links` with the cells of `ranges` taken out: links wholly there go, and
 * links partly there keep the rest of their cells. The same list when no
 * link is touched.
 */
export function withoutLinks(links: Hyperlink[], ranges: readonly RangeRef[]): Hyperlink[] {
  if (!links.some((link) => ranges.some((range) => rangesOverlap(link.range, range)))) return links;
  return links.flatMap((link) =>
    subtractRanges([link.range], ranges).map((range) => ({ ...link, range })),
  );
}
