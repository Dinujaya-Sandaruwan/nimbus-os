import { Dialog, DialogButton } from '@/components/office/Dialog';

/** Excel's answer to a Name Box entry it can't go to or use as a name. */
export function InvalidReference({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title="Sheets"
      onOk={onClose}
      onCancel={onClose}
      width={420}
      buttons={
        <DialogButton primary onClick={onClose}>
          OK
        </DialogButton>
      }
    >
      <p style={{ margin: 0 }}>
        You must enter a valid reference you want to go to, or type a valid name for the selection.
      </p>
    </Dialog>
  );
}
