import type { AutoFilter } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';

import { rowsShownByOthers } from './applyFilter';
import { cellFillColor, cellFontColor, type FilterContext } from './cellLook';

/** The colours and icons a column's shown cells carry, for Sort by Color and Filter by Color. */
export interface ColumnColors {
  /** Fill colours as `#rrggbb`, null for No Fill, in the order met. */
  cell: (string | null)[];
  /** Font colours as `#rrggbb`, null for Automatic, in the order met. */
  font: (string | null)[];
  /** Conditional-format icons, undefined `iconId` for No Cell Icon. */
  icons: { iconSet: string; iconId?: number }[];
}

/**
 * The colours of column `col` (from 0 in the filter range) among the rows
 * the other columns let through. A list with one colour only is emptied,
 * as Excel offers no colour to choose then.
 */
export function columnColors(
  sheet: Sheet,
  filter: AutoFilter,
  col: number,
  ctx: FilterContext,
): ColumnColors {
  const sheetCol = filter.range.left + col;
  const cell = new Set<string | null>();
  const font = new Set<string | null>();
  const icons = new Map<string, { iconSet: string; iconId?: number }>();
  let missingIcon = false;
  for (const row of rowsShownByOthers(sheet, filter, col, ctx)) {
    cell.add(cellFillColor(sheet, row, sheetCol, ctx));
    font.add(cellFontColor(sheet, row, sheetCol, ctx));
    const icon = ctx.iconAt?.(row, sheetCol);
    if (icon) icons.set(`${icon.iconSet}:${String(icon.iconId)}`, { ...icon });
    else missingIcon = true;
  }
  const iconList = [...icons.values()];
  if (iconList.length && missingIcon) iconList.push({ iconSet: iconList[0]?.iconSet ?? '' });
  const several = <T>(items: T[]) => (items.length > 1 ? items : []);
  return { cell: several([...cell]), font: several([...font]), icons: several(iconList) };
}
