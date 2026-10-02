import { Dialog, DialogButton } from '@/components/office/Dialog';

import { PendingLabel } from './PendingLabel';
import { usePending } from './usePending';

/**
 * Table Design > Convert to Range's question. Yes hands over to `onYes`,
 * which turns the table into a normal range (as `planConvertToRange`),
 * with a spinner while it works; the dialog closes once it's done.
 */
export function ConvertToRangeDialog({
  onYes,
  onClose,
}: {
  onYes: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { busy, showing, run } = usePending();
  const yes = () => run(onYes, onClose);
  return (
    <Dialog
      title="Sheets"
      width={340}
      onOk={yes}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary disabled={busy} onClick={yes}>
            <PendingLabel pending={showing}>Yes</PendingLabel>
          </DialogButton>
          <DialogButton onClick={onClose}>No</DialogButton>
        </>
      }
    >
      Do you want to convert the table to a normal range?
    </Dialog>
  );
}
