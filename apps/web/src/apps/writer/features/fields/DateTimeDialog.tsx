import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fieldStyles from '@/components/office/Dialog.module.css';
import { Check, Field } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import styles from './DateTimeDialog.module.css';
import { insertDateTime } from './fields';
import { DATE_PICTURES, formatDate, isTimePicture } from './picture';
import { useDateTimePrefs } from './prefs';

export const DATE_TIME_DIALOG = 'date-time';

/**
 * Insert ▸ Date & Time: now, in one of Word's formats, as text or as a
 * field that updates. It opens on the format last put in.
 */
export function DateTimeDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const fileName = useWriter((state) => state.name);
  const lang = useWriter((state) => docAttrs(activeEditor(state).doc).settings.lang);
  const prefs = useDateTimePrefs();
  const [now] = useState(() => new Date());
  const [chosen, setChosen] = useState(() => Math.max(0, DATE_PICTURES.indexOf(prefs.picture)));
  const [automatic, setAutomatic] = useState(prefs.automatic);
  const [confirm, setConfirm] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const picture = DATE_PICTURES[chosen] ?? 'M/d/yyyy';
  const shown = (item: string) => formatDate(now, item, lang);

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  const ok = () => {
    if (confirm) {
      prefs.setDefault(picture);
      setConfirm(false);
      return;
    }
    prefs.used(picture, automatic);
    run(insertDateTime(picture, automatic, { now: new Date(), fileName }), false);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowDown: 1,
      ArrowUp: -1,
      Home: -DATE_PICTURES.length,
      End: DATE_PICTURES.length,
    };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setChosen((index) => Math.min(DATE_PICTURES.length - 1, Math.max(0, index + step)));
  };

  return (
    <Dialog
      title="Date and Time"
      width={380}
      onOk={ok}
      onCancel={confirm ? () => setConfirm(false) : onClose}
      extra={
        <DialogButton disabled={confirm} onClick={() => setConfirm(true)}>
          Set As Default
        </DialogButton>
      }
    >
      <Field label="Available formats:">
        <div
          ref={list}
          className={`${fieldStyles.pickerList} ${styles.formats}`}
          role="listbox"
          aria-label="Available formats"
          aria-activedescendant={`date-picture-${chosen}`}
          tabIndex={0}
          data-autofocus
          onKeyDown={onKeyDown}
        >
          {DATE_PICTURES.map((item, index) => (
            <div
              key={item}
              id={`date-picture-${index}`}
              role="option"
              aria-selected={index === chosen}
              className={fieldStyles.pickerOption}
              onClick={() => setChosen(index)}
              onDoubleClick={ok}
            >
              {shown(item)}
            </div>
          ))}
        </div>
      </Field>
      <Check label="Update automatically" checked={automatic} onChange={setAutomatic} />
      {confirm && (
        <div className={styles.confirm} role="alertdialog" aria-label="Set As Default">
          <p>
            Set the default {isTimePicture(picture) ? 'time' : 'date'} format to {shown(picture)}?
            Alt+Shift+{isTimePicture(picture) ? 'T' : 'D'} will put it in.
          </p>
          <div className={styles.confirmButtons}>
            <DialogButton primary onClick={ok}>
              Yes
            </DialogButton>
            <DialogButton onClick={() => setConfirm(false)}>No</DialogButton>
          </div>
        </div>
      )}
    </Dialog>
  );
}
