import { useId, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import type { RangeRef } from '../../shared/model/address';

import { PendingLabel } from './PendingLabel';
import { BAD_REFERENCE, rangeText, readRangeText } from './rangeText';
import styles from './RangeDialog.module.css';
import { usePending } from './usePending';

/** What a table dialog's OK gives: an error to show, or nothing once it's done. */
export type DialogResult = string | undefined | Promise<string | undefined>;

/**
 * The frame Create Table and Resize Table share: a range box under a
 * prompt, more beneath it, an error line, and OK showing a spinner while
 * the work runs.
 */
export function RangeDialog({
  title,
  prompt,
  range,
  children,
  onOk,
  onClose,
}: {
  title: string;
  prompt: string;
  range: RangeRef;
  children?: ReactNode;
  onOk: (range: RangeRef) => DialogResult;
  onClose: () => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => rangeText(range));
  const [error, setError] = useState<string>();
  const { busy, showing, run } = usePending();

  const submit = () => {
    const picked = readRangeText(text);
    if (!picked) {
      setError(BAD_REFERENCE);
      return;
    }
    run(
      () => onOk(picked),
      (problem) => {
        if (problem === undefined) onClose();
        else setError(problem);
      },
    );
  };

  return (
    <Dialog
      title={title}
      width={300}
      onOk={submit}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary disabled={busy} onClick={submit}>
            <PendingLabel pending={showing}>OK</PendingLabel>
          </DialogButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.body}>
        <label htmlFor={id}>{prompt}</label>
        <input
          id={id}
          className={styles.range}
          value={text}
          spellCheck={false}
          aria-invalid={error !== undefined || undefined}
          data-autofocus
          onChange={(event) => {
            setText(event.target.value);
            setError(undefined);
          }}
          onFocus={(event) => event.target.select()}
        />
        {children}
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
      </div>
    </Dialog>
  );
}
