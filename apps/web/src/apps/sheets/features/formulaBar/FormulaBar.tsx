import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';

import { formulaHidden } from '../../shared/model/protection';
import { dataTableAt, tableFormula } from '../../shared/model/whatIf';
import { editorKeyDown, finishEdit } from '../../shared/store/editKeys';
import { cancelEdit, editText, startEdit, updateEdit } from '../../shared/store/editing';
import { openInsertFunction } from '../../shared/store/formulaInsert';
import { activeSheetOf, useSheets, useSheetsStore, type Sheets } from '../../shared/store/store';

import styles from './FormulaBar.module.css';
import { NameBox } from './NameBox';

/**
 * What the active cell holds, as the formula bar shows it while nothing is
 * being typed: nothing for a Hidden cell on a protected sheet.
 */
function activeText(state: Sheets): string {
  const { row, col } = state.selection.active;
  const { workbook } = state.engine;
  const sheet = activeSheetOf(state);
  if (formulaHidden(sheet, workbook.styles, row, col)) return '';
  const table = dataTableAt(sheet.dataTables, row, col);
  if (table) return tableFormula(table);
  return editText(sheet, workbook.styles, row, col, workbook.date1904);
}

/** Keeps a press on a button from taking the keyboard from what's being typed in. */
const keepFocus = (event: PointerEvent) => event.preventDefault();

/**
 * The formula bar: the Name Box, Cancel, Enter and Insert Function, and
 * the box showing the active cell's contents, a formula as written. Typing
 * in it edits the cell, as typing in the cell does; it expands for long
 * formulas.
 */
export function FormulaBar() {
  const store = useSheetsStore();
  const editing = useSheets((state) => state.edit !== null);
  const text = useSheets((state) => state.edit?.text ?? activeText(state));
  const [expanded, setExpanded] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  // An edit ended from here hands the keyboard back to the sheet, as Excel's does.
  useLayoutEffect(() => {
    if (!editing && document.activeElement === box.current) store.getState().focus();
  }, [editing, store]);

  // Puts the caret where the edit says, after a key changed the text from outside.
  const selStart = useSheets((state) => (state.edit?.where === 'bar' ? state.edit.selStart : -1));
  const selEnd = useSheets((state) => (state.edit?.where === 'bar' ? state.edit.selEnd : -1));
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || selStart < 0 || document.activeElement !== element) return;
    if (element.selectionStart !== selStart || element.selectionEnd !== selEnd)
      element.setSelectionRange(selStart, selEnd);
  }, [selStart, selEnd, text]);

  const insertFunction = () => {
    openInsertFunction(store, 'bar');
    box.current?.focus();
  };

  return (
    <div className={styles.bar} data-expanded={expanded || undefined}>
      <div className={styles.name}>
        <NameBox />
      </div>
      <span className={styles.grip} aria-hidden>
        ⋮
      </span>
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          aria-label="Cancel"
          title="Cancel"
          disabled={!editing}
          onPointerDown={keepFocus}
          onClick={() => cancelEdit(store)}
        >
          <X size={15} />
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label="Enter"
          title="Enter"
          disabled={!editing}
          onPointerDown={keepFocus}
          onClick={() => finishEdit(store, null)}
        >
          <Check size={15} />
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label="Insert Function"
          title="Insert Function"
          onPointerDown={keepFocus}
          onClick={insertFunction}
        >
          <span className={styles.fx}>fx</span>
        </button>
      </div>
      <textarea
        ref={box}
        className={styles.formula}
        aria-label="Formula Bar"
        spellCheck={false}
        rows={expanded ? 4 : 1}
        value={text}
        onFocus={(event) => {
          const { edit } = store.getState();
          const caret = event.currentTarget.selectionStart;
          if (!edit) startEdit(store, { mode: 'edit', where: 'bar', caret });
          else if (edit.where !== 'bar') updateEdit(store, { where: 'bar' });
        }}
        onChange={(event) => {
          if (!store.getState().edit) startEdit(store, { mode: 'edit', where: 'bar' });
          updateEdit(store, {
            text: event.target.value,
            selStart: event.target.selectionStart,
            selEnd: event.target.selectionEnd,
          });
        }}
        onSelect={(event) => {
          const target = event.currentTarget;
          const { edit } = store.getState();
          // A key that changed the text fires this before React has drawn the new text.
          if (
            edit?.where === 'bar' &&
            edit.text === target.value &&
            (edit.selStart !== target.selectionStart || edit.selEnd !== target.selectionEnd)
          )
            updateEdit(store, { selStart: target.selectionStart, selEnd: target.selectionEnd });
        }}
        onKeyDown={(event) => {
          if (!store.getState().edit) return;
          if (editorKeyDown(store, event)) event.preventDefault();
        }}
      />
      <button
        type="button"
        className={styles.expand}
        aria-label={expanded ? 'Collapse Formula Bar' : 'Expand Formula Bar'}
        title={expanded ? 'Collapse Formula Bar' : 'Expand Formula Bar'}
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
      >
        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
    </div>
  );
}
