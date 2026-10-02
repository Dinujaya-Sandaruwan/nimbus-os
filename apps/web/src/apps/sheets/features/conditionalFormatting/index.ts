import type { XlsxExtension } from '../../shared/ooxml/extension';

import { readConditionalFormats, readX14ConditionalFormats } from './xlsx/read';
import { writeConditionalFormats, writeX14ConditionalFormats, X14_CF_URI } from './xlsx/write';

/**
 * Home > Conditional Formatting: rules that format cells by their values.
 * Rules live on `Sheet.conditionalFormats`, in priority order.
 *
 * - `createCfEvaluator(sheet, ctx)` returns `look(row, col)`: the merged
 *   format, data bar and icon for a cell, or undefined. `ctx.evaluate` is
 *   `(formula, at, base) => engine.evaluate(sheet.id, formula, at, base)`.
 *   Make a new one after every recalculation or rule change.
 */
export { createCfEvaluator, type CfContext, type CfLook, type CfLookup } from './logic/evaluate';
export type { CfBar } from './logic/visuals';
export { resolveColor } from './logic/colors';

/**
 * Conditional formats in `.xlsx`: `<conditionalFormatting>`, with Excel
 * 2010's data bar settings and icons in the worksheet's extLst. Pass it in
 * `extensions` to `readXlsx` and `writeXlsx`.
 */
export const conditionalFormattingXlsx: XlsxExtension = {
  name: 'conditionalFormatting',
  worksheet: {
    conditionalFormatting: { read: readConditionalFormats, write: writeConditionalFormats },
  },
  worksheetExt: {
    [X14_CF_URI]: { read: readX14ConditionalFormats, write: writeX14ConditionalFormats },
  },
};

/** Draws a cell's icon (`CfLook.icon`) as SVG, 16px unless `size` says otherwise. */
export { CfIconGlyph } from './components/CfIconGlyph';
