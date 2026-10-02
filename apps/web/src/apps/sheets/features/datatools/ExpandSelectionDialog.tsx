import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Radio } from '@/components/office/DialogFields';

import styles from './DataTools.module.css';

/**
 * Remove Duplicates Warning: asked first when filled cells touch the
 * selected range. `onChoose(true)` widens the range to the current
 * region; `onChoose(false)` keeps the selection as it is.
 */
export function ExpandSelectionDialog({
  onChoose,
  onCancel,
}: {
  onChoose: (expand: boolean) => void;
  onCancel: () => void;
}) {
  const [expand, setExpand] = useState(true);
  const choose = () => onChoose(expand);
  return (
    <Dialog
      title="Remove Duplicates Warning"
      onOk={choose}
      onCancel={onCancel}
      width={380}
      buttons={
        <>
          <DialogButton primary onClick={choose}>
            Remove Duplicates...
          </DialogButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.stack}>
        <p className={styles.note}>
          Microsoft Excel found data next to your selection. Since you have not selected this data,
          it will not be removed.
        </p>
        <p className={styles.note}>What do you want to do?</p>
        <div className={styles.stack} role="radiogroup" aria-label="What do you want to do?">
          <Radio
            label="Expand the selection"
            name="remove-duplicates-expand"
            checked={expand}
            onChange={() => setExpand(true)}
          />
          <Radio
            label="Continue with the current selection"
            name="remove-duplicates-expand"
            checked={!expand}
            onChange={() => setExpand(false)}
          />
        </div>
      </div>
    </Dialog>
  );
}
