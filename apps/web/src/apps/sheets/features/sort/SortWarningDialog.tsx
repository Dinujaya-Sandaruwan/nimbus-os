import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio, Section } from '@/components/office/DialogFields';

import { PendingButton } from './PendingButton';
import styles from './SortDialog.module.css';
import { usePending } from './usePending';

/** What Sort Warning says when the selection has data beside it. */
export const SORT_WARNING_MESSAGE =
  'Sheets found data next to your selection. Since you have not selected this data, it will not be sorted.';

/**
 * Sort Warning: sorting a selection with data beside it asks whether to
 * take that data in too. `onSort` gets whether to expand to the current
 * region; it may return a promise while the sort (or the Sort dialog)
 * gets going.
 */
export function SortWarningDialog({
  onSort,
  onCancel,
}: {
  onSort: (expand: boolean) => unknown;
  onCancel: () => void;
}) {
  const [expand, setExpand] = useState(true);
  const { run, pending, spinning } = usePending(() => onSort(expand));
  return (
    <Dialog
      title="Sort Warning"
      width={400}
      onOk={run}
      onCancel={onCancel}
      buttons={
        <>
          <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
            Sort…
          </PendingButton>
          <PendingButton pending={false} spinning={false} disabled={pending} onClick={onCancel}>
            Cancel
          </PendingButton>
        </>
      }
    >
      <p className={styles.warning}>{SORT_WARNING_MESSAGE}</p>
      <Section title="What do you want to do?">
        <Radio
          label="Expand the selection"
          name="sort-warning"
          checked={expand}
          onChange={() => setExpand(true)}
        />
        <Radio
          label="Continue with the current selection"
          name="sort-warning"
          checked={!expand}
          onChange={() => setExpand(false)}
        />
      </Section>
    </Dialog>
  );
}
