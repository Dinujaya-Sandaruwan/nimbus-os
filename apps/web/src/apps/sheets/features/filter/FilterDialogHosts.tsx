import { useMemo, useState } from 'react';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { advancedInitial, readRange, runAdvancedFilter } from './advancedCommands';
import { AdvancedFilterDialog } from './AdvancedFilterDialog';
import { growFilterRange } from './applyFilter';
import { columnChecklist } from './checklist';
import type { FilterPreset } from './customOperators';
import { CustomFilterDialog } from './CustomFilterDialog';
import { columnName, columnOf, filterColumn, filterContextOf } from './filterCommands';
import { Top10Dialog } from './Top10Dialog';

/** The menu item a Custom AutoFilter target names, which fills in its comparisons. */
function presetOf(target: string | null): FilterPreset | undefined {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    if (typeof value === 'object' && value !== null && 'preset' in value)
      return (value as { preset: FilterPreset }).preset;
  } catch {
    // No preset.
  }
  return undefined;
}

/** The column a filter dialog is for, with what it shows: its name, kind, values and criteria. */
function useFilterColumn() {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const sheet = useSheets(activeSheetOf);
  const col = columnOf(target);
  return useMemo(() => {
    const filter = sheet.autoFilter;
    if (!filter || col === null) return null;
    const ctx = filterContextOf(store);
    const grown = { ...filter, range: growFilterRange(sheet, filter.range) };
    const checklist = columnChecklist(sheet, grown, col, ctx);
    return {
      col,
      name: columnName(sheet, filter, col, ctx),
      checklist,
      criteria: filter.columns.find((column) => column.col === col)?.criteria,
      preset: presetOf(target),
    };
  }, [store, sheet, col, target]);
}

/** Custom AutoFilter, from a drop-down's Text, Number or Date Filters. */
export function CustomFilterHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const column = useFilterColumn();
  if (!column) return null;
  const { col, criteria, preset } = column;
  return (
    <CustomFilterDialog
      column={column.name}
      kind={column.checklist.kind}
      values={column.checklist.values.map((value) => value.text)}
      {...(criteria?.kind === 'custom' ? { initial: criteria } : {})}
      {...(preset ? { preset } : {})}
      onOk={(filter) => {
        onClose();
        filterColumn(store, col, filter);
      }}
      onCancel={onClose}
    />
  );
}

/** Top 10 AutoFilter, from a drop-down's Number Filters. */
export function Top10FilterHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const column = useFilterColumn();
  if (!column) return null;
  const { col, criteria } = column;
  return (
    <Top10Dialog
      {...(criteria?.kind === 'top10' ? { initial: criteria } : {})}
      onOk={(filter) => {
        onClose();
        filterColumn(store, col, filter);
      }}
      onCancel={onClose}
    />
  );
}

/** Data > Advanced: filters a list in place or copies its records, by a criteria range. */
export function AdvancedFilterHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [initial] = useState(() => advancedInitial(store));
  return (
    <AdvancedFilterDialog
      initial={initial}
      parseRange={readRange}
      onOk={(request) => {
        onClose();
        runAdvancedFilter(store, request);
      }}
      onCancel={onClose}
    />
  );
}
