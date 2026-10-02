import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { Check, Select } from '@/components/office/DialogFields';

import { PendingButton } from '../../../shared/ui/PendingButton';
import { SUBTOTAL_FUNCTIONS, type SubtotalOptions } from '../logic/subtotal';

import styles from './Subtotal.module.css';

const FUNCTION_OPTIONS = SUBTOTAL_FUNCTIONS.map((item) => [item.id, item.label] as const);

/** What the Subtotal dialog's OK asks for: the options and whether to take out the list's subtotals first. */
export interface SubtotalChoice extends SubtotalOptions {
  replace: boolean;
}

/**
 * Data > Subtotal. Excel starts at the first column with Sum, adding to
 * the last column, replacing current subtotals with summaries below;
 * OK is greyed while nothing is ticked under Add subtotal to.
 */
export function SubtotalDialog({
  columns,
  initial,
  onOk,
  onRemoveAll,
  onCancel,
}: {
  /** The list's columns, as `columnLabels` names them. */
  columns: readonly { col: number; label: string }[];
  initial?: Partial<SubtotalChoice>;
  onOk: (choice: SubtotalChoice) => unknown;
  onRemoveAll: () => unknown;
  onCancel: () => void;
}) {
  const listId = useId();
  const firstCol = columns[0]?.col ?? 0;
  const lastCol = columns.at(-1)?.col ?? 0;
  const [choice, setChoice] = useState<SubtotalChoice>({
    groupBy: firstCol,
    fn: 'sum',
    columns: [lastCol],
    replace: true,
    pageBreaks: false,
    summaryBelow: true,
    ...initial,
  });
  const set = (patch: Partial<SubtotalChoice>) => setChoice({ ...choice, ...patch });
  const ticked = new Set(choice.columns);
  const tick = (col: number, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(col);
    else next.delete(col);
    set({ columns: columns.map((item) => item.col).filter((item) => next.has(item)) });
  };
  const ok = () => (choice.columns.length ? onOk(choice) : undefined);

  return (
    <Dialog
      title="Subtotal"
      width={300}
      onOk={() => void ok()}
      onCancel={onCancel}
      buttons={
        <>
          <div className={dialogStyles.left}>
            <PendingButton onClick={onRemoveAll}>Remove All</PendingButton>
          </div>
          <PendingButton primary disabled={!choice.columns.length} onClick={ok}>
            OK
          </PendingButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <Select
        label="At each change in:"
        value={String(choice.groupBy)}
        options={columns.map((item) => [String(item.col), item.label] as const)}
        onChange={(value) => set({ groupBy: Number(value) })}
      />
      <Select
        label="Use function:"
        value={choice.fn}
        options={FUNCTION_OPTIONS}
        onChange={(value) => {
          const fn = SUBTOTAL_FUNCTIONS.find((item) => item.id === value)?.id;
          if (fn) set({ fn });
        }}
      />
      <span id={listId} className={styles.listLabel}>
        Add subtotal to:
      </span>
      <div className={styles.checklist} role="group" aria-labelledby={listId}>
        {columns.map((item) => (
          <Check
            key={item.col}
            label={item.label}
            checked={ticked.has(item.col)}
            onChange={(on) => tick(item.col, on)}
          />
        ))}
      </div>
      <Check
        label="Replace current subtotals"
        checked={choice.replace}
        onChange={(replace) => set({ replace })}
      />
      <Check
        label="Page break between groups"
        checked={choice.pageBreaks}
        onChange={(pageBreaks) => set({ pageBreaks })}
      />
      <Check
        label="Summary below data"
        checked={choice.summaryBelow}
        onChange={(summaryBelow) => set({ summaryBelow })}
      />
    </Dialog>
  );
}
