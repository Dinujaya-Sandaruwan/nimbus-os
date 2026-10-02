import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { Check, Section } from '@/components/office/DialogFields';

import { PendingButton } from '../../../shared/ui/PendingButton';

/** Where an outline's summaries sit: below the rows and right of the columns they sum. */
export interface OutlineDirection {
  summaryBelow: boolean;
  summaryRight: boolean;
}

/**
 * Data > Outline's dialog launcher (Settings): the summaries' direction,
 * and Create, which outlines the selection automatically with it.
 */
export function OutlineSettingsDialog({
  initial,
  onOk,
  onCreate,
  onCancel,
}: {
  initial: OutlineDirection;
  onOk: (direction: OutlineDirection) => void;
  onCreate: (direction: OutlineDirection) => unknown;
  onCancel: () => void;
}) {
  const [direction, setDirection] = useState(initial);
  return (
    <Dialog
      title="Settings"
      width={300}
      onOk={() => onOk(direction)}
      onCancel={onCancel}
      buttons={
        <>
          <div className={dialogStyles.left}>
            <PendingButton onClick={() => onCreate(direction)}>Create</PendingButton>
          </div>
          <DialogButton primary onClick={() => onOk(direction)}>
            OK
          </DialogButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <Section title="Direction">
        <Check
          label="Summary rows below detail"
          checked={direction.summaryBelow}
          onChange={(summaryBelow) => setDirection({ ...direction, summaryBelow })}
        />
        <Check
          label="Summary columns to right of detail"
          checked={direction.summaryRight}
          onChange={(summaryRight) => setDirection({ ...direction, summaryRight })}
        />
      </Section>
    </Dialog>
  );
}
