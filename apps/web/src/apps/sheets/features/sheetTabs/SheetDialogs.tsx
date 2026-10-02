import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check } from '@/components/office/DialogFields';

import { sheetById } from '../../shared/model/workbook';
import {
  copySheet,
  hiddenSheets,
  moveSheet,
  SHEET_NAME_RULES,
  unhideSheet,
} from '../../shared/store/sheetOps';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './SheetTabs.module.css';

interface DialogProps {
  onClose: () => void;
}

/** A list to pick one entry from, as Excel's sheet dialogs have. */
function PickList({
  label,
  items,
  value,
  onChange,
  onPick,
}: {
  label: string;
  items: { value: number; text: string }[];
  value: number;
  onChange: (value: number) => void;
  onPick: () => void;
}) {
  const at = items.findIndex((item) => item.value === value);
  return (
    <div
      className={styles.list}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        const next = items[Math.min(items.length - 1, Math.max(0, at + step))];
        if (!step || !next) return;
        event.preventDefault();
        onChange(next.value);
      }}
    >
      {items.map((item) => (
        <div
          key={item.value}
          role="option"
          aria-selected={item.value === value}
          className={styles.option}
          onClick={() => onChange(item.value)}
          onDoubleClick={onPick}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
}

/** Move or Copy: where the sheet goes, before which sheet or to the end, and whether to copy it. */
export function MoveOrCopy({ onClose }: DialogProps) {
  const store = useSheetsStore();
  const workbook = useSheets((state) => state.engine.workbook);
  const sheetId = Number(useSheets((state) => state.dialogTarget) ?? store.getState().activeSheet);
  const sheet = sheetById(workbook, sheetId);
  const [before, setBefore] = useState(() => {
    const at = workbook.sheets.findIndex((entry) => entry.id === sheetId);
    return at + 1 < workbook.sheets.length ? at + 1 : workbook.sheets.length;
  });
  const [copy, setCopy] = useState(false);
  const ok = () => {
    onClose();
    if (!sheet) return;
    if (copy) copySheet(store, sheet.id, before);
    else moveSheet(store, sheet.id, before);
  };
  const items = [
    ...workbook.sheets.map((entry, index) => ({ value: index, text: entry.name })),
    { value: workbook.sheets.length, text: '(move to end)' },
  ];
  return (
    <Dialog title="Move or Copy" onOk={ok} onCancel={onClose} width={340}>
      <p className={styles.prompt}>
        Move selected sheets
        <br />
        To book: <strong>{store.getState().name}</strong>
      </p>
      <p className={styles.prompt}>Before sheet:</p>
      <PickList
        label="Before sheet"
        items={items}
        value={before}
        onChange={setBefore}
        onPick={ok}
      />
      <Check label="Create a copy" checked={copy} onChange={setCopy} />
    </Dialog>
  );
}

/** Unhide: the hidden sheets, to show one again. */
export function UnhideSheet({ onClose }: DialogProps) {
  const store = useSheetsStore();
  const workbook = useSheets((state) => state.engine.workbook);
  const hidden = hiddenSheets(workbook);
  const [chosen, setChosen] = useState(hidden[0]?.id ?? -1);
  const ok = () => {
    onClose();
    if (sheetById(workbook, chosen)) unhideSheet(store, chosen);
  };
  return (
    <Dialog title="Unhide" onOk={ok} onCancel={onClose} width={320}>
      <p className={styles.prompt}>Unhide sheet:</p>
      <PickList
        label="Unhide sheet"
        items={hidden.map((sheet) => ({ value: sheet.id, text: sheet.name }))}
        value={chosen}
        onChange={setChosen}
        onPick={ok}
      />
    </Dialog>
  );
}

/** Why a sheet couldn't be renamed, in Excel's words, with its rules when the name was invalid. */
export function SheetNameProblem({ onClose }: DialogProps) {
  const message = useSheets((state) => state.dialogTarget) ?? '';
  return (
    <Dialog
      title="Sheets"
      onOk={onClose}
      onCancel={onClose}
      width={440}
      buttons={
        <DialogButton primary onClick={onClose}>
          OK
        </DialogButton>
      }
    >
      <p className={styles.prompt}>{message}</p>
      {message.endsWith('Make sure that:') && (
        <ul className={styles.rules}>
          {SHEET_NAME_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
