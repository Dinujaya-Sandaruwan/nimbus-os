import { AlertTriangle, Info } from 'lucide-react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import styles from './DataTools.module.css';

/**
 * Excel's message box, titled "Microsoft Excel": the Remove Duplicates
 * result or a tool's warning with OK, or, given `onCancel`, a question
 * such as Text to Columns' REPLACE_PROMPT with OK and Cancel.
 */
export function MessageBox({
  message,
  onOk,
  onCancel,
}: {
  message: string;
  onOk: () => void;
  onCancel?: () => void;
}) {
  const Icon = onCancel ? AlertTriangle : Info;
  return (
    <Dialog
      title="Microsoft Excel"
      onOk={onOk}
      onCancel={onCancel ?? onOk}
      width={360}
      buttons={
        <>
          <DialogButton primary onClick={onOk}>
            OK
          </DialogButton>
          {onCancel && <DialogButton onClick={onCancel}>Cancel</DialogButton>}
        </>
      }
    >
      <div className={styles.message} role="alert">
        <Icon className={styles.icon} size={28} aria-hidden />
        <p>{message}</p>
      </div>
    </Dialog>
  );
}
