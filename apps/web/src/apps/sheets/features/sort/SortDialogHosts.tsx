import { useMemo, useState } from 'react';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { colorsInLine } from './colors';
import { sortKeys } from './levels';
import type { SortTarget } from './region';
import { applySort, continueSort, expandTarget, type SortWarningTarget } from './sortCommands';
import { SortDialog } from './SortDialog';
import { SortWarningDialog } from './SortWarningDialog';

/** Custom lists added this session, which every Sort dialog offers. */
let customLists: string[][] = [];

/** The dialog target, which the sort commands hand over as JSON. */
function parsed(target: string | null): Record<string, unknown> | null {
  if (!target) return null;
  try {
    const value: unknown = JSON.parse(target);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const targetOf = (target: string | null) => {
  const value = parsed(target);
  return value && 'range' in value && 'header' in value ? (value as unknown as SortTarget) : null;
};

const warningOf = (target: string | null) => {
  const value = parsed(target);
  return value && 'target' in value && 'then' in value
    ? (value as unknown as SortWarningTarget)
    : null;
};

/** Data > Sort, on the range the dialog was opened for. */
export function SortHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const target = useMemo(() => targetOf(raw), [raw]);
  const sheet = useSheets(activeSheetOf);
  const workbook = useSheets((state) => state.engine.workbook);
  const [lists, setLists] = useState(customLists);
  if (!target) return null;
  const { owner } = target;
  const initial =
    owner?.kind === 'table'
      ? owner.table.sort
      : owner?.kind === 'autoFilter'
        ? sheet.autoFilter?.sort
        : sheet.sortState;
  const { styles, theme } = workbook;
  const dateSystem = workbook.date1904 ? 1904 : 1900;
  return (
    <SortDialog
      range={target.range}
      header={target.header}
      headerFixed={owner !== undefined}
      {...(initial ? { initial } : {})}
      keysFor={(header, byColumns) =>
        sortKeys(sheet, target.range, header, byColumns, { styles, dateSystem })
      }
      colorsFor={(line, sortOn, data, byColumns) =>
        colorsInLine(sheet, data, line, sortOn, { styles, theme, byColumns })
      }
      theme={theme}
      customLists={lists}
      onCustomListsChange={(next) => {
        customLists = next;
        setLists(next);
      }}
      onSort={(state) => {
        onClose();
        applySort(store, state, owner);
      }}
      onCancel={onClose}
    />
  );
}

/** Sort Warning: whether to take in the data beside the selection. */
export function SortWarningHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const pending = useMemo(() => warningOf(raw), [raw]);
  if (!pending) return null;
  return (
    <SortWarningDialog
      onSort={(expand) => {
        const target = expand ? expandTarget(store, pending.target) : pending.target;
        onClose();
        continueSort(store, { target, then: pending.then });
      }}
      onCancel={onClose}
    />
  );
}
