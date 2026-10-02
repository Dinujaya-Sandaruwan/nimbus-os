import type { RangeRef } from './address';

/**
 * Data > Data Validation: what may be typed into cells, the message shown
 * when one is selected, and the alert when a value breaks the rule. Kept
 * as `.xlsx` keeps it: formulas without `=`, a literal list as one quoted
 * string (`"Yes,No"`).
 */

/** Allow: Any value, Whole number, Decimal, List, Date, Time, Text length, Custom. */
export type ValidationType =
  'any' | 'whole' | 'decimal' | 'list' | 'date' | 'time' | 'textLength' | 'custom';

export type ValidationOperator =
  | 'between'
  | 'notBetween'
  | 'equal'
  | 'notEqual'
  | 'greaterThan'
  | 'lessThan'
  | 'greaterThanOrEqual'
  | 'lessThanOrEqual';

/** Error Alert's Style: Stop refuses the value, Warning and Information ask. */
export type ValidationErrorStyle = 'stop' | 'warning' | 'information';

export interface DataValidation {
  /** The cells the rule covers. */
  ranges: RangeRef[];
  type: ValidationType;
  /** Unused by any, list and custom. */
  operator: ValidationOperator;
  /** The Source, Minimum, Value or Formula, without `=`. */
  formula1: string;
  /** The Maximum, for between and not between. */
  formula2?: string;
  /** Ignore blank: an empty cell, or a list source's empty cell, is allowed. */
  allowBlank: boolean;
  /** In-cell dropdown, for lists. (`.xlsx`'s showDropDown means the opposite.) */
  inCellDropdown: boolean;
  /** Input Message: shown when one of the cells is selected. */
  showInputMessage: boolean;
  promptTitle?: string;
  prompt?: string;
  /** Error Alert: shown when an invalid value is entered. */
  showErrorMessage: boolean;
  errorStyle: ValidationErrorStyle;
  errorTitle?: string;
  error?: string;
}

/** A rule as a fresh Data Validation dialog has it: Any value, every box on. */
export function createValidation(ranges: RangeRef[]): DataValidation {
  return {
    ranges,
    type: 'any',
    operator: 'between',
    formula1: '',
    allowBlank: true,
    inCellDropdown: true,
    showInputMessage: true,
    showErrorMessage: true,
    errorStyle: 'stop',
  };
}
