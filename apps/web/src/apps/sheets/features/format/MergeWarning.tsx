import { Dialog } from '@/components/office/Dialog';

import { useSheetsStore } from '../../shared/store/store';

import { mergeCells, type MergeKind } from './merge';
import styles from './Format.module.css';

/** "Merging cells only keeps the upper-left value and discards other values." */
export function MergeWarning({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const kind = (store.getState().dialogTarget ?? 'cells') as MergeKind;
  return (
    <Dialog
      title="Sheets"
      okLabel="OK"
      onOk={() => {
        onClose();
        mergeCells(store, kind);
      }}
      onCancel={onClose}
      width={420}
    >
      <p className={styles.message}>
        Merging cells only keeps the upper-left value and discards other values.
      </p>
    </Dialog>
  );
}
