import { RibbonCheck } from '@/components/office/RibbonFields';
import { Rows } from '@/components/office/RibbonGroup';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { changeView, showsHeadings } from '../../shared/store/view';

/**
 * View > Show: Ruler (in Page Layout view only, as in Excel), Gridlines,
 * Formula Bar and Headings. Gridlines and Headings are the sheet's own;
 * Ruler and Formula Bar are the window's.
 */
export function ShowGroup() {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  useSheets((state) => state.revision);
  const ruler = useSheets((state) => state.showRuler);
  const formulaBar = useSheets((state) => state.showFormulaBar);
  const set = useSheets((state) => state.set);
  const pageLayout = sheet.view === 'pageLayout';
  return (
    <>
      <Rows>
        <RibbonCheck
          label="Ruler"
          checked={ruler}
          disabled={!pageLayout}
          onChange={(showRuler) => set({ showRuler })}
        />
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
