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
