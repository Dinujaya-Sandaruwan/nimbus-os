import { CalendarClock } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { openDialog, useWriter } from '../../shared/editor/store';

import { DATE_TIME_DIALOG } from './DateTimeDialog';

/** Insert ▸ Text ▸ Date & Time. */
export function DateTimeButton() {
  const run = useWriter((state) => state.run);
  return (
    <RibbonButton
      label="Date & Time"
      icon={<CalendarClock size={16} />}
      tip="Insert the current date or time, as text or as a field that updates."
      onClick={() => run(openDialog(DATE_TIME_DIALOG), false)}
    />
  );
}
