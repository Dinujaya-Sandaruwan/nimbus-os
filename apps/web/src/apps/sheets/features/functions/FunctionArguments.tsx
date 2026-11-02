import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import { evaluateText, valueText } from '../../shared/engine/evaluate';
import {
  argHelpAt,
  argName,
  argsFor,
  functionInfo,
  isOptionalArg,
  MORE_ARGS,
} from '../../shared/engine/functionInfo';
import type { Engine, CellAddress } from '../../shared/engine/engine';
import type { Value } from '../../shared/engine/calcValues';
import { cellRange } from '../../shared/model/address';
import { finishEdit } from '../../shared/store/editKeys';
import { cancelEdit, updateEdit } from '../../shared/store/editing';
import type { EditState } from '../../shared/store/edit';
import { callArgs, callAt, type CallSpan } from '../../shared/store/formulaInsert';
import { useSheets, useSheetsStore, type SheetsStore } from '../../shared/store/store';

import styles from './Functions.module.css';
import { openFunctionHelp } from './catalog';

/** The arguments without the empty ones at the end, which Excel leaves out of the formula. */
function trimmed(args: readonly string[]): string[] {
  const out = [...args];
  while (out.length > 0 && out[out.length - 1]?.trim() === '') out.pop();
  return out;
}

/** The edit's text with the call's arguments replaced by `args`. */
function withArgs(text: string, call: CallSpan, args: readonly string[]): string {
  const name = text.slice(call.start, call.open);
  const after = call.closed ? text.slice(call.close + 1) : text.slice(call.close);
  return `${text.slice(0, call.start)}${name}${args.join(',')})${after}`;
}

/**
 * Puts `args` in the call, then leaves the edit pointing at argument
 * `index`, so a click or drag on the sheet replaces it with a reference,
 * as Excel's reference boxes do.
 */
function writeArgs(
  store: SheetsStore,
  edit: EditState,
  call: CallSpan,
  args: string[],
  index: number,
) {
  const padded = [...args];
  while (padded.length <= index) padded.push('');
  const text = withArgs(edit.text, call, padded);
  const span = callAt(text, call.start)?.args[index];
  if (!span) return;
  const empty = span.start === span.end;
  updateEdit(store, {
    text,
    selStart: span.end,
    selEnd: span.end,
    pointing: empty
      ? null
      : {
          start: span.start,
          end: span.end,
          sheetId: store.getState().activeSheet,
          anchor: { row: edit.row, col: edit.col },
          range: cellRange(edit.row, edit.col),
        },
  });
}

/** How a result reads after `=`: text plain, as Formula result shows it. */
function resultText(engine: Engine, value: Value | undefined): string {
  if (value === undefined) return '';
  return typeof value === 'string' ? value : valueText(engine, value);
}

/**
 * Function Arguments: a box for each argument of the function being
 * written, with its value as it stands, what the function and the
 * argument in hand are for, and the result. Clicking the sheet puts a
 * reference in the box last in hand; the button by a box shrinks the
 * dialog to it, out of the way. Typing changes the formula as you go,
 * as Excel's does.
 */
export function FunctionArguments({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const edit = useSheets((state) => state.edit);
  const engine = useSheets((state) => state.engine);
  useSheets((state) => state.revision);
  const start = Number(useSheets((state) => state.dialogTarget));
  const call = edit ? callAt(edit.text, start) : null;
  const [current, setCurrent] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

  // The edit ended some other way, as Escape in the cell.
  useEffect(() => {
    if (!call) onClose();
  }, [call, onClose]);
  // Starts in the first box, ready for a click on the sheet.
  useEffect(() => {
    const { edit: first } = store.getState();
    const found = first && callAt(first.text, start);
    if (first && found) writeArgs(store, first, found, callArgs(first.text, found), 0);
  }, [store, start]);

  if (!edit || !call) return null;
  const typed = callArgs(edit.text, call);
  const info = functionInfo(call.name);
  const filled = trimmed(typed).length;
  const labels = info
    ? argsFor(info, filled + 1).filter((arg) => arg !== MORE_ARGS)
    : Array.from(
        { length: Math.max(typed.length, filled + 1) },
        (_, i) => `[Argument${String(i + 1)}]`,
      );
  const at: CellAddress = { sheetId: edit.sheetId, row: edit.row, col: edit.col };
  const name = edit.text.slice(call.start, call.open - 1);
  const callText = `=${name}(${trimmed(typed).join(',')})`;
  const formula = withArgs(edit.text, call, trimmed(typed));

  const write = (index: number, value: string) => {
    const args = [...typed];
    while (args.length <= index) args.push('');
    args[index] = value;
    writeArgs(store, edit, call, args, index);
  };
  const focus = (index: number) => {
    setCurrent(index);
    writeArgs(store, edit, call, typed, index);
  };
  const ok = () => {
    updateEdit(store, { text: formula, pointing: null });
    onClose();
    finishEdit(store, null);
  };
  const cancel = () => {
    onClose();
    cancelEdit(store);
  };

  const box = (index: number, label: string) => (
    <input
      aria-label={argName(label)}
      className={styles.argInput}
      value={typed[index] ?? ''}
      data-autofocus={index === current || undefined}
      spellCheck={false}
      onFocus={() => focus(index)}
      onChange={(event) => write(index, event.target.value)}
    />
  );

  if (collapsed) {
    const label = labels[current] ?? '';
    return (
      <Dialog
        title="Function Arguments"
        onOk={ok}
        onCancel={cancel}
        buttons={null}
        modeless
        width={420}
      >
        <div className={styles.collapsedRow}>
          {box(current, label)}
          <button
            type="button"
            className={styles.collapse}
            aria-label="Expand Dialog"
            onClick={() => setCollapsed(false)}
          >
            <Maximize2 size={12} />
          </button>
        </div>
      </Dialog>
    );
  }

  const shownValue = (text: string) => {
    if (text.trim() === '') return '';
    return `= ${resultText(engine, evaluateText(engine, text, at)) || 'Invalid'}`;
  };
  const currentLabel = labels[current];
  return (
    <Dialog
      title="Function Arguments"
      onOk={ok}
      onCancel={cancel}
      modeless
      width={520}
      buttons={
        <>
          <button
            type="button"
            className={styles.helpLink}
            onClick={() => openFunctionHelp(call.name)}
          >
            Help on this function
          </button>
          <DialogButton primary onClick={ok}>
            OK
          </DialogButton>
          <DialogButton onClick={cancel}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.args} role="group" aria-label={call.name}>
        {labels.map((label, index) => (
          <ArgRow key={label} label={label} value={shownValue(typed[index] ?? '')}>
            {box(index, label)}
            <button
              type="button"
              className={styles.collapse}
              aria-label={`Collapse Dialog to ${argName(label)}`}
              onClick={() => {
                focus(index);
                setCollapsed(true);
              }}
            >
              <Minimize2 size={12} />
            </button>
          </ArgRow>
        ))}
      </div>
      <p className={styles.callResult}>
        = {resultText(engine, evaluateText(engine, callText, at))}
      </p>
      <p>{info?.description}</p>
      <p className={styles.argHelp}>
        {info && currentLabel && (
          <>
            <strong>{argName(currentLabel)}:</strong>&nbsp; {argHelpAt(info, current)}
          </>
        )}
      </p>
      <p className={styles.result}>
        Formula result = {resultText(engine, evaluateText(engine, formula, at))}
      </p>
    </Dialog>
  );
}

function ArgRow({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <>
      <span className={styles.argName} data-required={!isOptionalArg(label) || undefined}>
        {argName(label)}
      </span>
      <span className={styles.collapsedRow}>{children}</span>
      <span className={styles.argValue} title={value}>
        {value}
      </span>
    </>
  );
}
