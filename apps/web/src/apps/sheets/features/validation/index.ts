import type { XlsxExtension } from '../../shared/ooxml/extension';

import {
  readDataValidations,
  readX14DataValidations,
  writeDataValidations,
  X14_DV_URI,
} from './xlsx/dataValidations';

/**
 * Data > Data Validation. Rules live on `Sheet.validations`; a cell takes
 * the first rule covering it (`ruleAt`).
 *
 * - Before committing a typed value: `checkValidation(rule, value, at, ctx)`
 *   with `ctx.evaluate = (f, at, base) => engine.evaluate(sheet.id, f, at, base)`;
 *   when false, `alertFor(rule)` gives the alert to show (none: keep the
 *   value), and `alertOutcome(button)` what the pressed button does.
 * - `inputMessageFor(rule)` is the tooltip beside a selected cell;
 *   `listItems(rule, at, ctx)` the drop-down's entries when
 *   `rule.type === 'list' && rule.inCellDropdown`.
 * - Circle Invalid Data: `invalidCells(sheet, ctx)`.
 *
 * UI: before opening, `selectionValidation(rules, selection)`: 'mixed'
 * asks MIXED_QUESTION (Yes opens on `createValidation(selection)`), a
 * partial 'one' asks PARTIAL_QUESTION (Yes extends it, No opens on the
 * covered cells only). `DataValidationDialog` opens on that rule, and OK
 * stores `setValidation(rules, selection, rule, applyToAll ? { before } : undefined)`;
 * Clear All on the ribbon menu is `clearValidationIn(rules, selection)`.
 * `ValidationAlertDialog` shows `alertFor(rule)`; `InputMessageTip` renders
 * `inputMessageFor(rule)` beside the active cell; `ValidationDropdown` drops
 * from the List cell's arrow button.
 */
export {
  checkValidation,
  invalidCells,
  listItems,
  ruleAt,
  MAX_CIRCLES,
  type ValidationContext,
} from './logic/check';
export {
  alertFor,
  alertOutcome,
  inputMessageFor,
  type AlertButton,
  type AlertOutcome,
  type ValidationAlert,
} from './logic/alerts';

export { keepsRule, sameSettings } from './logic/dialog';
export {
  clearValidationIn,
  MIXED_QUESTION,
  PARTIAL_QUESTION,
  selectionValidation,
  setValidation,
  type SelectionValidation,
} from './logic/rules';
export { DataValidationDialog } from './components/DataValidationDialog';
export { ValidationAlertDialog } from './components/ValidationAlertDialog';
export {
  DATA_VALIDATION,
  VALIDATION_QUESTION,
  clearValidation,
  openDataValidation,
  saveValidation,
} from './validationCommands';
export {
  DataValidationHost,
  ValidationAlertHost,
  ValidationQuestionHost,
} from './components/ValidationHosts';
export { ValidationLayer } from './components/ValidationLayer';
export { listKeyDown } from './listKeys';
export { ValidationCircles } from './components/ValidationCircles';
export {
  TOO_MANY_CIRCLES_MESSAGE,
  circleInvalidData,
  circled,
  clearValidationCircles,
} from './circles';
export { VALIDATION_ALERT, entryCheck, useEntryCheck, validationContext } from './entryCheck';
export { DataValidationButton } from './components/ValidationButton';
export { InputMessageTip } from './components/InputMessageTip';
export { ValidationDropdown } from './components/ValidationDropdown';

/** Data validation in `.xlsx`; pass it in `extensions` to `readXlsx` and `writeXlsx`. */
export const validationXlsx: XlsxExtension = {
  name: 'validation',
  worksheet: {
    dataValidations: { read: readDataValidations, write: writeDataValidations },
  },
  worksheetExt: {
    [X14_DV_URI]: { read: readX14DataValidations },
  },
};
