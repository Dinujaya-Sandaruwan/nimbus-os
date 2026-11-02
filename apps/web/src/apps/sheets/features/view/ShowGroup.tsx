import { RibbonCheck } from '@/components/office/RibbonFields';
import { Rows } from '@/components/office/RibbonGroup';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { changeView, showsHeadings } from '../../shared/store/view';

/**
 * View > Show: Gridlines and Headings, which are the sheet's own, and the
 * window's Formula Bar.
 */
export function ShowGroup() {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  useSheets((state) => state.revision);
  const formulaBar = useSheets((state) => state.showFormulaBar);
  const set = useSheets((state) => state.set);
  return (
    <>
      <Rows>
        <RibbonCheck
          label="Gridlines"
          checked={sheet.showGridlines}
          onChange={(showGridlines) => changeView(store, sheet.id, { showGridlines })}
        />
      </Rows>
      <Rows>
        <RibbonCheck
          label="Formula Bar"
          checked={formulaBar}
          onChange={(showFormulaBar) => set({ showFormulaBar })}
        />
        <RibbonCheck
          label="Headings"
          checked={showsHeadings(sheet)}
          onChange={(showHeadings) => changeView(store, sheet.id, { showHeadings })}
        />
      </Rows>
    </>
  );
}
