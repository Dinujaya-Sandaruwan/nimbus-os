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
