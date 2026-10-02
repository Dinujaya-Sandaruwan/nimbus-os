import type { Sheet } from '../../../shared/model/sheet';
import { kid, kidAt } from '../../../shared/ooxml/xml';

import { readSheetData, type CellContext } from './cells';
import type { ReadColor } from './colors';

/** What reading a worksheet needs beyond its cells. */
export interface WorksheetContext extends CellContext {
  readColor: ReadColor;
}

/** A worksheet part's root, `<worksheet>`, into `sheet`. */
export function readWorksheet(root: Element | undefined, sheet: Sheet, ctx: WorksheetContext) {
  const tab = ctx.readColor(kidAt(root, 'sheetPr', 'tabColor'));
  if (tab) sheet.tabColor = tab;
  readSheetData(kid(root, 'sheetData'), sheet, ctx);
}
