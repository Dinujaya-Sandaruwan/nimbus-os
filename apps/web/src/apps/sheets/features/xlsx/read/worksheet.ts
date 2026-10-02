import type { Sheet } from '../../../shared/model/sheet';
import { kid, kidAt } from '../../../shared/ooxml/xml';

import { readSheetData, type CellContext } from './cells';
import type { ReadColor } from './colors';
import {
  readCols,
  readMerges,
  readOutlinePr,
  readRows,
  readSheetFormat,
  readSheetView,
} from './layout';

/** What reading a worksheet needs beyond its cells. */
export interface WorksheetContext extends CellContext {
  readColor: ReadColor;
}

/** A worksheet part's root, `<worksheet>`, into `sheet`. */
export function readWorksheet(root: Element | undefined, sheet: Sheet, ctx: WorksheetContext) {
  const tab = ctx.readColor(kidAt(root, 'sheetPr', 'tabColor'));
  if (tab) sheet.tabColor = tab;
  readOutlinePr(kid(root, 'sheetPr'), sheet);
  readSheetView(kid(root, 'sheetViews'), sheet);
  readSheetFormat(kid(root, 'sheetFormatPr'), sheet);
  readCols(kid(root, 'cols'), sheet, ctx);
  const sheetData = kid(root, 'sheetData');
  readRows(sheetData, sheet, ctx);
  readSheetData(sheetData, sheet, ctx);
  readMerges(kid(root, 'mergeCells'), sheet);
}
