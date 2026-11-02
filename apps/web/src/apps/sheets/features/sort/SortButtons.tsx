import { ArrowDownAZ, ArrowDownZA, ArrowUpDown } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Rows } from '@/components/office/RibbonGroup';

import { useSheetsStore } from '../../shared/store/store';

import { openSortDialog, quickSort } from './sortCommands';

/** Data > Sort A to Z and Sort Z to A, stacked as Excel stacks them. */
export function QuickSortButtons() {
  const store = useSheetsStore();
  return (
    <Rows>
      <RibbonButton
        label="Sort A to Z"
        icon={<ArrowDownAZ size={14} />}
        tip="Sort A to Z: lowest to highest."
        onClick={() => quickSort(store, 'ascending')}
      />
      <RibbonButton
        label="Sort Z to A"
        icon={<ArrowDownZA size={14} />}
        tip="Sort Z to A: highest to lowest."
        onClick={() => quickSort(store, 'descending')}
      />
    </Rows>
  );
}

/** Data > Sort, which opens the Sort dialog. */
export function SortButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Sort"
      icon={<ArrowUpDown size={22} />}
      size="large"
      showLabel
      tip="Sort: sort data by several columns at once."
      onClick={() => openSortDialog(store)}
    />
  );
}
