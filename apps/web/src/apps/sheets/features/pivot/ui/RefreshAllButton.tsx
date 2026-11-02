import { RefreshCw } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../../shared/store/store';
import { BusyIcon } from '../../../shared/ui/BusyIcon';
import { useBusy } from '../../../shared/ui/useBusy';
import { refreshAllPivots } from '../analyze';

/** Data > Refresh All: reads every PivotTable's source again. */
export function RefreshAllButton() {
  const store = useSheetsStore();
  const [refreshing, refresh] = useBusy();
  return (
    <RibbonButton
      label="Refresh All"
      icon={
        <BusyIcon busy={refreshing}>
          <RefreshCw size={22} />
        </BusyIcon>
      }
      size="large"
      disabled={refreshing}
      tip="Get the latest data for every PivotTable in the workbook."
      onClick={() => refresh(() => refreshAllPivots(store))}
    />
  );
}
