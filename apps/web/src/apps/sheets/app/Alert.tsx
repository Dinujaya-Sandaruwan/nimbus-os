import { Dialog, DialogButton } from '@/components/office/Dialog';

import { useSheets } from '../shared/store/store';

import styles from './Alert.module.css';

/** Sheets' message box, for the message `showAlert` gives it. */
export function Alert({ onClose }: { onClose: () => void }) {
  const message = useSheets((state) => state.dialogTarget) ?? '';
  return (
    <Dialog
      title="Sheets"
      onOk={onClose}
      onCancel={onClose}
      width={440}
      buttons={
        <DialogButton primary onClick={onClose}>
          OK
        </DialogButton>
      }
    >
      <p className={styles.message}>{message}</p>
    </Dialog>
  );
}
