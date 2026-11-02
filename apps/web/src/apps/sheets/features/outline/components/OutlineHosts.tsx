import { useState } from 'react';

import { activeSheetOf, useSheets, useSheetsStore } from '../../../shared/store/store';
import { columnLabels } from '../logic/subtotal';
import {
  applySubtotals,
  autoOutlineSelection,
  groupLines,
  outlineDirection,
  removeAllSubtotals,
  setOutlineDirection,
  subtotalList,
} from '../outlineCommands';

import { GroupDialog } from './GroupDialog';
import { OutlineSettingsDialog } from './OutlineSettingsDialog';
import { SubtotalDialog } from './SubtotalDialog';

/** Group or Ungroup on a range of cells, as the target says: rows or columns? */
export function OutlineGroupHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const ungroup = useSheets((state) => state.dialogTarget === 'ungroup');
  return (
    <GroupDialog
      ungroup={ungroup}
      onOk={(axis) => {
        onClose();
        groupLines(store, axis, ungroup);
      }}
      onCancel={onClose}
    />
  );
}

/** The Outline group's launcher: the summaries' direction, and Create for Auto Outline. */
export function OutlineSettingsHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [initial] = useState(() => outlineDirection(store));
  return (
    <OutlineSettingsDialog
      initial={initial}
      onOk={(direction) => {
        onClose();
        setOutlineDirection(store, direction);
      }}
      onCreate={(direction) => {
        onClose();
        autoOutlineSelection(store, direction);
      }}
      onCancel={onClose}
    />
  );
}

/** Subtotal, on the list around the selection when it opened. */
export function SubtotalHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const [list] = useState(() => subtotalList(store));
  const [columns] = useState(() => (list ? columnLabels(sheet, list) : []));
  if (!list) return null;
  return (
    <SubtotalDialog
      columns={columns}
      initial={{ summaryBelow: sheet.outline?.summaryBelow ?? true }}
      onOk={(choice) => {
        onClose();
        applySubtotals(store, list, choice);
      }}
      onRemoveAll={() => {
        onClose();
        removeAllSubtotals(store, list);
      }}
      onCancel={onClose}
    />
  );
}
