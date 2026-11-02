import { Grid2x2, Snowflake } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Rows } from '@/components/office/RibbonGroup';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { freezeMenu } from './freeze';
import { toggleSplit } from './split';

/** View > Window: the window's panes, and the workbook's other windows. */
export function WindowGroup() {
  const store = useSheetsStore();
  // The menu reads the sheet as it opens; this keeps the button fresh too.
  useSheets((state) => activeSheetOf(state).freeze);
  const split = useSheets((state) => {
    const sheet = activeSheetOf(state);
    return !sheet.freeze && !!sheet.split;
  });
  return (
    <>
      <RibbonButton
        label="Freeze Panes"
        icon={<Snowflake size={22} />}
        size="large"
        tip="Keep a portion of the sheet visible while the rest of the sheet scrolls."
        menu={() => freezeMenu(store)}
      />
      <Rows>
        <RibbonButton
          label="Split"
          icon={<Grid2x2 size={16} />}
          pressed={split}
          tip="Split the window into panes that scroll on their own."
          onClick={() => {
            toggleSplit(store);
            store.getState().focus();
          }}
        />
      </Rows>
    </>
  );
}
