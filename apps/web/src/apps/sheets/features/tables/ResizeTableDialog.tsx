import type { RangeRef } from '../../shared/model/address';

import { RangeDialog, type DialogResult } from './RangeDialog';
import styles from './RangeDialog.module.css';
import { RESIZE_ERROR } from './resize';

/**
 * Table Design > Resize Table: the table's new range. OK hands it to
 * `onOk`, which resizes the table (as `planResize`) or answers with why
 * it can't; the dialog closes once it's done.
 */
export function ResizeTableDialog({
  range,
  onOk,
  onClose,
}: {
  range: RangeRef;
  onOk: (range: RangeRef) => DialogResult;
  onClose: () => void;
}) {
  return (
    <RangeDialog
      title="Resize Table"
      prompt="Select the new data range for your table:"
      range={range}
      onOk={onOk}
      onClose={onClose}
    >
      <div className={styles.note}>Note: {RESIZE_ERROR}</div>
    </RangeDialog>
  );
}
