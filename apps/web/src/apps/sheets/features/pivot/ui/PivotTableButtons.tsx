import { Table2 } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../../shared/store/store';
import { openRecommendedPivots, PIVOT_CREATE } from '../insert';

/** Insert > PivotTable: Create PivotTable on the selection's table or region. */
export function PivotTableButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="PivotTable"
      icon={<Table2 size={22} />}
      size="large"
      tip="Easily arrange and summarize complex data in a PivotTable."
      onClick={() => store.getState().openDialog(PIVOT_CREATE)}
    />
  );
}

/** Insert > Recommended PivotTables: layouts picked from the selection's data. */
export function RecommendedPivotsButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Recommended PivotTables"
      icon={<Table2 size={22} />}
      size="large"
      tip="Want Excel to recommend a PivotTable? Pick one that summarizes your data."
      onClick={() => openRecommendedPivots(store)}
    />
  );
}
