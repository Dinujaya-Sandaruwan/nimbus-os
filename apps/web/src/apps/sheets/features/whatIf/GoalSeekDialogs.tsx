import { useEffect, useId, useReducer, useRef, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Field } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import { useSheetsStore } from '../../shared/store/store';
import { useSelectionRef } from '../../shared/store/useSelectionRef';

import {
  activeCellRef,
  cellRefOf,
  INVALID_VALUE,
  keepGoalSeek,
  readCell,
  readNumber,
  shownValue,
  startGoalSeek,
} from './commands';
import type { GoalSeek } from './goalSeek';
import styles from './WhatIf.module.css';

/** Trials run between redraws, so a long seek still shows its count going up. */
const TRIALS_PER_FRAME = 5;

/**
 * Goal Seek Status: the seek running a few trials at a time, with Pause
 * and Step as Excel has them. OK keeps the value found (or reached, when
 * paused); Cancel puts back what the changing cell held.
 */
function GoalSeekStatus({ seek, onClose }: { seek: GoalSeek; onClose: () => void }) {
  const store = useSheetsStore();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [paused, setPaused] = useState(false);
  const settled = useRef(false);

  useEffect(() => {
    if (paused || seek.done) return;
    const timer = setTimeout(() => {
      for (let n = 0; n < TRIALS_PER_FRAME && !seek.step(); n++);
      redraw();
    }, 0);
    return () => clearTimeout(timer);
  });
  // Closed some other way (another dialog taking its place): as Cancel.
  useEffect(
    () => () => {
      if (!settled.current) seek.cancel();
    },
    [seek],
  );

  const running = !paused && !seek.done;
  const ok = () => {
    if (running) return;
    settled.current = true;
    keepGoalSeek(store, seek);
    onClose();
  };
  const cancel = () => {
    settled.current = true;
    seek.cancel();
    onClose();
  };

  return (
    <Dialog
      title="Goal Seek Status"
      width={320}
      onOk={ok}
      onCancel={cancel}
      buttons={
        <>
          <DialogButton primary disabled={running} onClick={ok}>
            OK
          </DialogButton>
          <DialogButton onClick={cancel}>Cancel</DialogButton>
          <DialogButton
            disabled={!paused || seek.done}
            onClick={() => {
              seek.step();
              redraw();
            }}
          >
            Step
          </DialogButton>
          <DialogButton disabled={seek.done} onClick={() => setPaused(!paused)}>
            {paused ? 'Continue' : 'Pause'}
          </DialogButton>
        </>
      }
    >
      <div className={styles.status} role="status">
        <span>{seek.status}</span>
        {running && <span className={styles.spinner} aria-label="Seeking" />}
      </div>
      <dl className={styles.values}>
        <dt>Target value:</dt>
        <dd>{String(seek.request.target)}</dd>
        <dt>Current value:</dt>
        <dd>{shownValue(store.getState(), seek.request.setCell)}</dd>
      </dl>
    </Dialog>
  );
}

type Box = 'set' | 'to' | 'changing';

/**
 * Data > What-If Analysis > Goal Seek: Set cell (the active cell to start
 * with), To value and By changing cell. Selecting cells while a reference
 * box has the keyboard writes them in; OK checks the boxes as Excel does
 * and starts the seek, on the sheet showing when it opened.
 */
export function GoalSeekHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const id = useId();
  const [sheetId] = useState(() => store.getState().activeSheet);
  const [setCell, setSetCell] = useState(() => activeCellRef(store.getState()));
  const [target, setTarget] = useState('');
  const [changing, setChanging] = useState('');
  const [box, setBox] = useState<Box>('set');
  const [problem, setProblem] = useState<string | null>(null);
  const [seek, setSeek] = useState<GoalSeek | null>(null);
  useSelectionRef(
    seek === null && box !== 'to',
    box === 'set' ? setSetCell : setChanging,
    (state) => cellRefOf(state, sheetId),
  );

  if (seek) return <GoalSeekStatus seek={seek} onClose={onClose} />;

  const ok = () => {
    const state = store.getState();
    const set = readCell(state, sheetId, setCell);
    if (typeof set === 'string') { setProblem(set); return; }
    const value = readNumber(target);
    if (value === undefined) { setProblem(INVALID_VALUE); return; }
    const by = readCell(state, sheetId, changing);
    if (typeof by === 'string') { setProblem(by); return; }
    if (state.activeSheet !== sheetId) state.setActiveSheet(sheetId);
    const started = startGoalSeek(store, { setCell: set, target: value, changingCell: by });
    if (typeof started !== 'string') setSeek(started);
    else if (started) setProblem(started);
  };
  const reference = (which: Box, value: string, onChange: (text: string) => void) => (
    <input
      id={`${id}-${which}`}
      className={dialog.input}
      value={value}
      spellCheck={false}
      data-autofocus={which === 'set' || undefined}
      onFocus={(event) => {
        setBox(which);
        event.target.select();
      }}
      onChange={(event) => onChange(event.target.value)}
    />
  );

  return (
    <Dialog title="Goal Seek" width={300} onOk={ok} onCancel={onClose} modeless>
      <Field label="Set cell:" htmlFor={`${id}-set`}>
        {reference('set', setCell, setSetCell)}
      </Field>
      <Field label="To value:" htmlFor={`${id}-to`}>
        {reference('to', target, setTarget)}
      </Field>
      <Field label="By changing cell:" htmlFor={`${id}-changing`}>
        {reference('changing', changing, setChanging)}
      </Field>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </Dialog>
  );
}
