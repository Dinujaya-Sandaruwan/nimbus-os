import { useEffect } from 'react';

import { parseInput } from '../../shared/format/parseInput';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';
import { sheetById } from '../../shared/model/workbook';
import type { Entry, EntryCheck } from '../../shared/store/edit';
import type { NavKeys } from '../../shared/store/navigate';
import { useSheetsStore, type SheetsStore } from '../../shared/store/store';

import { alertFor, type ValidationAlert } from './logic/alerts';
import { checkValidation, ruleAt, type ValidationContext } from './logic/check';

/** The Error Alert a value breaking its cell's rule raises; its target is JSON (AlertTarget). */
export const VALIDATION_ALERT = 'validationAlert';

/** The alert, and how to finish the edit if its answer keeps the value. */
export interface AlertTarget {
  alert: ValidationAlert;
  move: NavKeys | null;
  fill: boolean;
}

/** How rule formulas are worked out on a sheet. */
export function validationContext(store: SheetsStore, sheetId: number): ValidationContext {
  return {
    evaluate: (formula, at, base) => store.getState().engine.evaluate(sheetId, formula, at, base),
  };
}

/** What an entry would put in its cell: a typed value as parsed, or a formula's result. */
function enteredValue(store: SheetsStore, entry: Entry): CellValue {
  const { engine } = store.getState();
  const book = engine.workbook;
  const sheet = sheetById(book, entry.sheetId);
  const style = sheet && getStyle(book.styles, styleIdAt(sheet, entry.row, entry.col));
  const parsed = parseInput(entry.text, {
    ...(style ? { format: style.numFmt } : {}),
    dateSystem: book.date1904 ? 1904 : 1900,
  });
  if (!('formula' in parsed)) return parsed.value;
  const result = engine.evaluate(entry.sheetId, parsed.formula, entry);
  return Array.isArray(result) ? (result[0]?.[0] ?? null) : result;
}

/**
 * Checks an entry against its cell's Data Validation rule, as Excel does
 * on Enter: a value breaking it raises the rule's Error Alert and stays in
 * the editor until it's answered.
 */
export function entryCheck(store: SheetsStore): EntryCheck {
  return (entry) => {
    const sheet = sheetById(store.getState().engine.workbook, entry.sheetId);
    const rule = ruleAt(sheet?.validations, entry.row, entry.col);
    if (!rule) return true;
    const value = enteredValue(store, entry);
    const ctx = validationContext(store, entry.sheetId);
    if (checkValidation(rule, value, entry, ctx)) return true;
    const alert = alertFor(rule);
    if (!alert) return true;
    const target: AlertTarget = { alert, move: entry.move, fill: entry.fill };
    store.getState().openDialog(VALIDATION_ALERT, JSON.stringify(target));
    return false;
  };
}

/** Checks what's typed in the sheet against Data Validation while mounted. */
export function useEntryCheck(): void {
  const store = useSheetsStore();
  useEffect(() => {
    store.getState().set({ checkEntry: entryCheck(store) });
    return () => store.getState().set({ checkEntry: null });
  }, [store]);
}
