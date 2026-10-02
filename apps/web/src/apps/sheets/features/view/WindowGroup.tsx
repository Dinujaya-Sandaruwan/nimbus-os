import { Snowflake } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { freezeMenu } from './freeze';

/** View > Window: the window's panes, and the workbook's other windows. */
export function WindowGroup() {
  const store = useSheetsStore();
  // The menu reads the sheet as it opens; this keeps the button fresh too.
  useSheets((state) => activeSheetOf(state).freeze);
  return (
    <RibbonButton
      label="Freeze Panes"
      icon={<Snowflake size={22} />}
      size="large"
      tip="Keep a portion of the sheet visible while the rest of the sheet scrolls."
      menu={() => freezeMenu(store)}
    />
  );
}
