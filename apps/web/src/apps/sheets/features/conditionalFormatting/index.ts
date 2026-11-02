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
export { cellLookOf, cfDecorator } from './cfDecorator';
export { CF_MANAGE, CF_NEW_RULE, CF_QUICK_RULE, pickCfAction } from './cfCommands';
export { CfManagerHost, CfNewRuleHost, CfQuickRuleHost } from './CfDialogHosts';
export { ConditionalFormattingButton } from './ConditionalFormattingButton';
export { CfIconGlyph } from './components/CfIconGlyph';

/**
 * The Conditional Formatting menu and its dialogs. The app wires them:
 *
 * - `CfMenu` under the ribbon button; `onPick(action)`:
 *   - `quick` opens `QuickRuleDialog` with that kind;
 *   - `dataBar`, `colorScale`, `iconSet`: add `galleryRule(action, selection)`;
 *     `onPreview` takes the same rule for hover preview;
 *   - `moreRules` / `newRule` open `RuleDialog` (`startKind`: cellValue → 'contains',
 *     topBottom → 'topBottom', values or New Rule → 'values');
 *   - `clear` sets `clearRulesIn(rules, selection)` or `[]` for the sheet;
 *   - `manage` opens `RulesManager`.
 * - New rules go on with `addRule(rules, rule)`; the manager's `onApply`
 *   replaces the sheet's list.
 */
export { CfMenu } from './components/CfMenu';
export { QuickRuleDialog } from './components/QuickRuleDialog';
export { RuleDialog } from './components/rule/RuleDialog';
export { RulesManager } from './components/RulesManager';
export { galleryRule, type CfMenuAction } from './logic/menuActions';
export { addRule, clearRulesIn, describeRule } from './logic/rules';
export type { RuleKind } from './logic/ruleKinds';
export type { QuickKind } from './logic/quick';
