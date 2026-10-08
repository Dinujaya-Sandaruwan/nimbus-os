import { intersect, type RangeRef } from '../../shared/model/address';
import { createValidation, type DataValidation } from '../../shared/model/validation';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import type { AlertTarget } from './entryCheck';
import {
  MIXED_QUESTION,
  PARTIAL_QUESTION,
  clearValidationIn,
  selectionValidation,
  setValidation,
} from './logic/rules';

/** The dialog names of Data Validation; each target is JSON. */
export const DATA_VALIDATION = 'dataValidation';
export const VALIDATION_QUESTION = 'validationQuestion';

/** What the Data Validation dialog opens on, and the cells its OK applies to. */
export interface ValidationTarget {
  ranges: RangeRef[];
  rule: DataValidation;
  /** The rule the cells had, which "Apply these changes to all other cells" looks for. */
  before?: DataValidation;
}

/** Which of Excel's questions comes before the dialog, and what each answer opens. */
export interface QuestionTarget {
  question: 'mixed' | 'partial';
  /** Yes: the whole selection; for a partial selection, with its rule. */
  yes: ValidationTarget;
  /** No, for a partial selection: only the cells that have the rule. */
  no?: ValidationTarget;
}

export const QUESTIONS: Record<QuestionTarget['question'], string> = {
  mixed: MIXED_QUESTION,
  partial: PARTIAL_QUESTION,
};

/** Parses a JSON dialog target, or null when it holds none. */
function parseTarget(target: string | null): object | null {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    return typeof value === 'object' && value !== null ? value : null;
  } catch {
    return null;
  }
}

export const validationTargetOf = (target: string | null) =>
  parseTarget(target) as ValidationTarget | null;

export const questionTargetOf = (target: string | null) =>
  parseTarget(target) as QuestionTarget | null;

export const alertTargetOf = (target: string | null) => parseTarget(target) as AlertTarget | null;

/**
 * Data > Data Validation: opens the dialog on the selection's rule, asking
 * first, as Excel does, when the selection holds several rules or a rule
 * on only some of its cells.
 */
export function openDataValidation(store: SheetsStore): void {
  const state = store.getState();
  const ranges = state.selection.ranges.map((range) => ({ ...range }));
  const found = selectionValidation(activeSheetOf(state).validations, ranges);
  const open = (name: string, target: object) => state.openDialog(name, JSON.stringify(target));
  if (found.state === 'none') {
    open(DATA_VALIDATION, { ranges, rule: createValidation(ranges) } satisfies ValidationTarget);
    return;
  }
  if (found.state === 'mixed') {
    const yes = { ranges, rule: createValidation(ranges) };
    open(VALIDATION_QUESTION, { question: 'mixed', yes } satisfies QuestionTarget);
    return;
  }
  const { rule } = found;
  const yes = { ranges, rule: { ...rule, ranges }, before: rule };
  if (!found.partial) {
    open(DATA_VALIDATION, yes satisfies ValidationTarget);
    return;
  }
  const covered = ranges.flatMap((range) =>
    rule.ranges.flatMap((each) => intersect(range, each) ?? []),
  );
  const no = { ranges: covered, rule: { ...rule, ranges: covered }, before: rule };
  open(VALIDATION_QUESTION, { question: 'partial', yes, no } satisfies QuestionTarget);
}

/** Stores the dialog's rule on its cells, and on the cells sharing the old one when asked. */
export function saveValidation(
  store: SheetsStore,
  target: ValidationTarget,
  rule: DataValidation,
  applyToAll: boolean,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { before } = target;
  const validations = setValidation(
    sheet.validations,
    target.ranges,
    rule,
    applyToAll && before ? { before } : undefined,
  );
  state.transact('Data Validation', (tx) => tx.updateSheet(sheet.id, { validations }));
}

/** Takes every rule off the selected cells. */
export function clearValidation(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const validations = clearValidationIn(sheet.validations, state.selection.ranges);
  state.transact('Clear Validation', (tx) => tx.updateSheet(sheet.id, { validations }));
}
