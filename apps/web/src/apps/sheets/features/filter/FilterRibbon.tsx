import { Filter, FilterX, RefreshCw } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { clearAutoFilter, reapplyFilter, toggleAutoFilter } from './filterCommands';

/** Data > Filter: turns the AutoFilter's buttons on or off, lit while on. */
export function FilterToggleButton() {
  const store = useSheetsStore();
  const on = useSheets((state) => activeSheetOf(state).autoFilter !== undefined);
  return (
    <RibbonButton
      label="Filter"
      icon={<Filter size={22} />}
      size="large"
      showLabel
      pressed={on}
      keys="Mod-Shift-L"
      tip="Filter: turn on filtering for the selected cells, then pick a column's arrow to narrow down the data."
      onClick={() => toggleAutoFilter(store)}
    />
  );
}

/** Data > Clear: shows every row the filter hid and clears its criteria. */
export function ClearFilterButton() {
  const store = useSheetsStore();
  const filtered = useSheets(
    (state) =>
      activeSheetOf(state).autoFilter?.columns.some((column) => column.criteria !== undefined) ??
      false,
  );
  return (
    <RibbonButton
      label="Clear"
      icon={<FilterX size={14} />}
      showLabel
      disabled={!filtered}
      tip="Clear: clear the filter and sort state for the current range of data."
      onClick={() => clearAutoFilter(store)}
    />
  );
}

/** Data > Reapply: filters again, taking in rows typed under the range. */
export function ReapplyFilterButton() {
  const store = useSheetsStore();
  const on = useSheets((state) => activeSheetOf(state).autoFilter !== undefined);
  return (
    <RibbonButton
      label="Reapply"
      icon={<RefreshCw size={14} />}
      showLabel
      disabled={!on}
      tip="Reapply: reapply the filter and sort in the current range."
      onClick={() => reapplyFilter(store)}
    />
  );
}
