import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Check, Radio, Section } from '@/components/office/DialogFields';

import { namesListed } from '../../shared/store/goTo';
import { showAlert } from '../../shared/store/alert';
import { useSheetsStore } from '../../shared/store/store';
import { PendingButton } from '../../shared/ui/PendingButton';
import { usePending } from '../../shared/ui/usePending';

import { GO_TO_SPECIAL } from './find';
import { BAD_REFERENCE, goToSpecial, goToText, NO_CELLS, recentReferences } from './goTo';
import styles from './GoToDialogs.module.css';
import { ALL_VALUES, type SpecialKind, type ValueKinds } from './special';

/** Lets OK show it's working before a big search runs. */
const later = (work: () => void) =>
  new Promise<void>((resolve) => setTimeout(resolve, 0)).then(work);

/** A message over a dialog that stays open under it. */
function Message({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Dialog
      title="Sheets"
      width={360}
      onOk={onClose}
      onCancel={onClose}
      buttons={
        <DialogButton primary onClick={onClose}>
          OK
        </DialogButton>
      }
    >
      <p className={styles.message}>{text}</p>
    </Dialog>
  );
}

/**
 * Go To (F5, Ctrl+G): goes to a reference or a name, listing the
 * workbook's names and the places Go To last left, with Special... for
 * Go To Special.
 */
export function GoToDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const id = useId();
  const [places] = useState(() => {
    const state = store.getState();
    return [...recentReferences(store), ...namesListed(state.engine.workbook, state.activeSheet)];
  });
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const go = (text = reference) => {
    if (!text.trim()) return;
    if (goToText(store, text)) onClose();
    else setMessage(BAD_REFERENCE);
  };

  return (
    <>
      <Dialog
        title="Go To"
        width={340}
        onOk={() => go()}
        onCancel={onClose}
        extra={
          <DialogButton onClick={() => store.getState().openDialog(GO_TO_SPECIAL)}>
            Special...
          </DialogButton>
        }
      >
        <span className={styles.label} id={`${id}-list`}>
          Go to:
        </span>
        <div className={styles.list} role="listbox" aria-labelledby={`${id}-list`}>
          {places.map((place) => (
            <div
              key={place}
              role="option"
              aria-selected={place === reference}
              className={styles.item}
              onClick={() => setReference(place)}
              onDoubleClick={() => go(place)}
            >
              {place}
            </div>
          ))}
        </div>
        <label className={styles.label} htmlFor={`${id}-ref`}>
          Reference:
        </label>
        <input
          id={`${id}-ref`}
          className={fields.input}
          value={reference}
          spellCheck={false}
          data-autofocus
          onChange={(event) => setReference(event.target.value)}
        />
      </Dialog>
      {message && <Message text={message} onClose={() => setMessage(null)} />}
    </>
  );
}

const LEFT: readonly [SpecialKind | null, string][] = [
  [null, 'Notes'],
  ['constants', 'Constants'],
  ['formulas', 'Formulas'],
  ['blanks', 'Blanks'],
  ['region', 'Current region'],
  ['array', 'Current array'],
  [null, 'Objects'],
];
const RIGHT: readonly [SpecialKind | null, string][] = [
  ['rowDiffs', 'Row differences'],
  ['colDiffs', 'Column differences'],
  [null, 'Precedents'],
  [null, 'Dependents'],
  ['lastCell', 'Last cell'],
  ['visible', 'Visible cells only'],
  [null, 'Conditional formats'],
  [null, 'Data validation'],
];
const VALUE_BOXES: readonly [keyof ValueKinds, string][] = [
  ['numbers', 'Numbers'],
  ['text', 'Text'],
  ['logicals', 'Logicals'],
  ['errors', 'Errors'],
];

/**
 * Go To Special: selects the cells of a kind (constants, formulas,
 * blanks, differences, the last cell and more) in the selection, or in
 * the sheet when one cell is selected.
 */
export function GoToSpecialDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const name = useId();
  const [kind, setKind] = useState<SpecialKind>('constants');
  const [values, setValues] = useState<ValueKinds>(ALL_VALUES);
  const typed = kind === 'constants' || kind === 'formulas';

  const { run, pending, spinning } = usePending(() =>
    later(() => {
      const found = goToSpecial(store, kind, typed ? values : undefined);
      onClose();
      if (!found) showAlert(store, NO_CELLS);
    }),
  );

  const choice = ([value, label]: readonly [SpecialKind | null, string]) => (
    <Radio
      key={label}
      label={label}
      name={name}
      checked={value === kind}
      disabled={!value}
      onChange={() => value && setKind(value)}
    />
  );

  return (
    <Dialog
      title="Go To Special"
      width={420}
      onOk={run}
      onCancel={onClose}
      buttons={
        <>
          <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
            OK
          </PendingButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </>
      }
    >
      <Section title="Select">
        <div className={styles.columns}>
          <div className={styles.column}>
            {LEFT.slice(0, 3).map(choice)}
            <div className={styles.sub}>
              {VALUE_BOXES.map(([key, label]) => (
                <Check
                  key={key}
                  label={label}
                  checked={values[key]}
                  disabled={!typed}
                  onChange={(on) => setValues((now) => ({ ...now, [key]: on }))}
                />
              ))}
            </div>
            {LEFT.slice(3).map(choice)}
          </div>
          <div className={styles.column}>{RIGHT.map(choice)}</div>
        </div>
      </Section>
    </Dialog>
  );
}
