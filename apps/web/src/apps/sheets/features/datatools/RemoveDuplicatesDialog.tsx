import { useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check } from '@/components/office/DialogFields';

import type { RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';

import styles from './DataTools.module.css';
import { PendingButton } from './PendingButton';
import { columnLabels, guessHeaders, type RemoveDuplicatesOptions } from './removeDuplicates';
import { usePendingAction } from './usePendingAction';

/**
 * Data > Remove Duplicates: which columns of `range` decide that two rows
 * are the same, and whether its first row holds headings. Every column is
 * ticked to start with, and OK runs `onRemove` with the choice.
 */
export function RemoveDuplicatesDialog({
  workbook,
  sheet,
  range,
  onRemove,
  onCancel,
}: {
  workbook: Workbook;
  sheet: Sheet;
  range: RangeRef;
  onRemove: (options: RemoveDuplicatesOptions) => unknown;
  onCancel: () => void;
}) {
  const [headers, setHeaders] = useState(() => guessHeaders(workbook, sheet, range));
  const columns = useMemo(() => {
    const all: number[] = [];
    for (let col = range.left; col <= range.right; col++) all.push(col);
    return all;
  }, [range.left, range.right]);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(() => new Set(columns));
  const labels = useMemo(
    () => columnLabels(workbook, sheet, range, headers),
    [workbook, sheet, range, headers],
  );
  const picked = columns.filter((col) => chosen.has(col));
  const { run, pending, spinning } = usePendingAction(() => onRemove({ headers, columns: picked }));
  const remove = () => {
    if (picked.length) run();
  };

  const toggle = (col: number, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(col);
    else next.delete(col);
    setChosen(next);
  };

  return (
    <Dialog
      title="Remove Duplicates"
      onOk={remove}
      onCancel={onCancel}
      width={400}
      buttons={
        <>
          <PendingButton
            label="OK"
            pending={pending}
            spinning={spinning}
            disabled={!picked.length}
            onClick={remove}
          />
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.stack}>
        <p className={styles.note}>
          To delete duplicate values, select one or more columns that contain duplicates.
        </p>
        <div className={styles.spread}>
          <div className={styles.row}>
            <DialogButton onClick={() => setChosen(new Set(columns))}>Select All</DialogButton>
            <DialogButton onClick={() => setChosen(new Set())}>Unselect All</DialogButton>
          </div>
          <Check label="My data has headers" checked={headers} onChange={setHeaders} />
        </div>
        <div className={styles.columns} role="group" aria-label="Columns">
          <span className={styles.columnsHead}>Columns</span>
          {columns.map((col, i) => (
            <Check
              key={col}
              label={labels[i] ?? ''}
              checked={chosen.has(col)}
              onChange={(on) => toggle(col, on)}
            />
          ))}
        </div>
      </div>
    </Dialog>
  );
}
