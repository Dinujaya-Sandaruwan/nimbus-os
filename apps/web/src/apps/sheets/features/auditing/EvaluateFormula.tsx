import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import { rangeToA1 } from '../../shared/model/address';
import { evaluateSteps } from '../../shared/engine/evaluateSteps';
import { activeSheetOf, useSheetsStore } from '../../shared/store/store';

import styles from './Auditing.module.css';

/** The name DialogHost knows Evaluate Formula by. */
export const EVALUATE_FORMULA = 'evaluateFormula';

/**
 * Evaluate Formula: the active cell's formula worked out a part at a time,
 * the part to work out next underlined, until only its result is left.
 */
export function EvaluateFormula({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [{ steps, where }] = useState(() => {
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const { row, col } = state.selection.active;
    const formula = state.engine.getFormula(sheet.id, row, col);
    return {
      where: `${sheet.name}!${rangeToA1({ top: row, left: col, bottom: row, right: col })}`,
      steps:
        formula === undefined
          ? []
          : evaluateSteps(state.engine, formula, { sheetId: sheet.id, row, col }),
    };
  });
  const [shown, setShown] = useState(0);
  const step = steps[shown];
  const last = shown >= steps.length - 1;
  const text = step?.text ?? '';
  const mark = step?.underline;
  const advance = () => setShown(last ? 0 : shown + 1);
  return (
    <Dialog
      title="Evaluate Formula"
      width={520}
      onOk={advance}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary disabled={steps.length === 0} onClick={advance}>
            {last ? 'Restart' : 'Evaluate'}
          </DialogButton>
          <DialogButton onClick={onClose}>Close</DialogButton>
        </>
      }
    >
      <div className={styles.reference}>Reference: {where}</div>
      <div className={styles.label}>Evaluation:</div>
      <div className={styles.evaluation} data-testid="evaluation" aria-live="polite">
        {steps.length === 0 ? (
          <span className={styles.none}>The active cell doesn’t hold a formula.</span>
        ) : mark ? (
          <>
            ={text.slice(0, mark.start)}
            <u>{text.slice(mark.start, mark.end)}</u>
            {text.slice(mark.end)}
          </>
        ) : (
          <strong>{text}</strong>
        )}
      </div>
    </Dialog>
  );
}
