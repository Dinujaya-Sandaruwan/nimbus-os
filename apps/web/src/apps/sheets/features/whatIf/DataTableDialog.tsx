import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Field } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import { useSheetsStore } from '../../shared/store/store';
import { useSelectionRef } from '../../shared/store/useSelectionRef';

import { cellRefOf } from './commands';
import { SELECTION_NOT_VALID } from './dataTable';
import { createDataTable } from './dataTableCommands';
import styles from './WhatIf.module.css';

type Box = 'row' | 'col';

/**
 * Data > What-If Analysis > Data Table: the input cells the table's top
 * row and left column of values go into, either or both, over the cells
 * selected when it opened. Selecting cells while a box has the keyboard
 * writes them in.
 */
export function DataTableHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const id = useId();
  const [{ sheetId, selection }] = useState(() => {
    const state = store.getState();
    return { sheetId: state.activeSheet, selection: state.selection };
  });
  const [rowText, setRowText] = useState('');
  const [colText, setColText] = useState('');
  const [box, setBox] = useState<Box>('row');
  const [problem, setProblem] = useState<string | null>(null);
  useSelectionRef(true, box === 'row' ? setRowText : setColText, (state) =>
    cellRefOf(state, sheetId),
  );

  const ok = () => {
    const [range] = selection.ranges;
    const state = store.getState();
    if (state.activeSheet !== sheetId) state.setActiveSheet(sheetId);
    const why =
      selection.ranges.length !== 1 || !range
        ? SELECTION_NOT_VALID
        : createDataTable(store, range, rowText, colText);
    if (why === undefined) {
      state.select(selection);
      onClose();
    } else if (why) setProblem(why);
  };
  const input = (which: Box, value: string, onChange: (text: string) => void) => (
    <input
      id={`${id}-${which}`}
      className={dialog.input}
      value={value}
      spellCheck={false}
      data-autofocus={which === 'row' || undefined}
      onFocus={(event) => {
        setBox(which);
        event.target.select();
      }}
      onChange={(event) => onChange(event.target.value)}
    />
  );

  return (
    <Dialog title="Data Table" width={300} onOk={ok} onCancel={onClose} modeless>
      <Field label="Row input cell:" htmlFor={`${id}-row`}>
        {input('row', rowText, setRowText)}
      </Field>
      <Field label="Column input cell:" htmlFor={`${id}-col`}>
        {input('col', colText, setColText)}
      </Field>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </Dialog>
  );
}
