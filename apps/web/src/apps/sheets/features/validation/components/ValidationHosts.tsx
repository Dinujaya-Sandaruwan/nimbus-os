import { useMemo } from 'react';

import { useSheets, useSheetsStore } from '../../../shared/store/store';
import type { ValidationAlert } from '../logic/alerts';
import {
  DATA_VALIDATION,
  QUESTIONS,
  saveValidation,
  questionTargetOf,
  validationTargetOf,
  type ValidationTarget,
} from '../validationCommands';

import { DataValidationDialog } from './DataValidationDialog';
import { ValidationAlertDialog } from './ValidationAlertDialog';

/** The Data Validation dialog, on the rule and cells its target names. */
export function DataValidationHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const target = useMemo(() => validationTargetOf(raw), [raw]);
  if (!target) return null;
  return (
    <DataValidationDialog
      rule={target.rule}
      canApplyToAll={target.before !== undefined}
      onOk={(rule, applyToAll) => {
        onClose();
        saveValidation(store, target, rule, applyToAll);
      }}
      onCancel={onClose}
    />
  );
}

/** Excel's question before the dialog, when the selection holds several rules or a partial one. */
export function ValidationQuestionHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const target = useMemo(() => questionTargetOf(raw), [raw]);
  if (!target) return null;
  const alert: ValidationAlert = {
    style: 'warning',
    title: 'Microsoft Excel',
    message: QUESTIONS[target.question],
    buttons: target.no ? ['yes', 'no', 'cancel'] : ['yes', 'no'],
  };
  const open = (next: ValidationTarget) =>
    store.getState().openDialog(DATA_VALIDATION, JSON.stringify(next));
  return (
    <ValidationAlertDialog
      alert={alert}
      onButton={(button) => {
        if (button === 'yes') open(target.yes);
        else if (button === 'no' && target.no) open(target.no);
        else onClose();
      }}
    />
  );
}
