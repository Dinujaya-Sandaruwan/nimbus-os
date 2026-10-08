import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import { findName } from '../../shared/model/workbook';
import { insertInFormula, pastableNames } from '../../shared/store/formulaInsert';
import { useSheetsStore, type SheetsStore } from '../../shared/store/store';

import styles from './Names.module.css';

/**
 * Paste List: each name and what it refers to, written as text down two
 * columns from the active cell, the way Excel documents a workbook's names.
 */
function pasteList(store: SheetsStore, names: readonly string[]): void {
  const state = store.getState();
  const sheetId = state.activeSheet;
  const { row, col } = state.selection.active;
  const { workbook } = state.engine;
  state.transact('Paste Names', (tx) => {
    names.forEach((name, index) => {
      const entry = findName(workbook, name, sheetId);
      tx.setCell(sheetId, row + index, col, name);
      tx.setCell(sheetId, row + index, col + 1, `=${entry?.formula ?? ''}`);
    });
  });
}

/**
 * Paste Name (F3): picks a name to put in the formula being typed, or
 * starts one with it. Outside a formula, Paste List writes them all out.
 */
export function PasteName({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const state = store.getState();
  const editing = state.edit !== null;
  const [names] = useState(() =>
    pastableNames(state.engine.workbook, state.edit?.sheetId ?? state.activeSheet),
  );
  const [picked, setPicked] = useState(0);
  const name = names[picked];

  const ok = () => {
    onClose();
    if (name) insertInFormula(store, name);
  };

  return (
    <Dialog
      title="Paste Name"
      onOk={ok}
      onCancel={onClose}
      width={260}
      extra={
        editing ? undefined : (
          <DialogButton
            disabled={names.length === 0}
            onClick={() => {
              onClose();
              pasteList(store, names);
            }}
          >
            Paste List
          </DialogButton>
        )
      }
    >
      <div id="paste-name-label">Paste name</div>
      <div
        className={styles.list}
        role="listbox"
        aria-labelledby="paste-name-label"
        tabIndex={0}
        data-autofocus
        onKeyDown={(event) => {
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (!step) return;
          event.preventDefault();
          setPicked((index) => Math.max(0, Math.min(names.length - 1, index + step)));
        }}
      >
        {names.map((each, index) => (
          <div
            key={each}
            role="option"
            className={styles.option}
            aria-selected={index === picked}
            onClick={() => setPicked(index)}
            onDoubleClick={ok}
          >
            {each}
          </div>
        ))}
      </div>
    </Dialog>
  );
}
