import { useMemo } from 'react';

import { useSheets, useSheetsStore } from '../../../shared/store/store';
import { cancelEdit, updateEdit } from '../../../shared/store/editing';
import { finishEdit } from '../../../shared/store/editKeys';
import { alertOutcome, type ValidationAlert } from '../logic/alerts';
import {
  DATA_VALIDATION,
  QUESTIONS,
  saveValidation,
  alertTargetOf,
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

/** The Error Alert for a value typed against its cell's rule: keeps it, edits it again or drops it. */
export function ValidationAlertHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const target = useMemo(() => alertTargetOf(raw), [raw]);
  if (!target) return null;
  return (
    <ValidationAlertDialog
      alert={target.alert}
      onButton={(button) => {
        onClose();
        const outcome = alertOutcome(button);
        if (outcome === 'accept')
          finishEdit(store, target.move, { fill: target.fill, unchecked: true });
        else if (outcome === 'discard') cancelEdit(store);
        else {
          // Retry and No go back to the value with all of it selected, as Excel does.
          const length = store.getState().edit?.text.length ?? 0;
          updateEdit(store, { selStart: 0, selEnd: length });
        }
        store.getState().focus();
      }}
    />
  );
}
