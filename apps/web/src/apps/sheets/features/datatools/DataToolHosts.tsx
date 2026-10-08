import { useMemo } from 'react';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import {
  REMOVE_DUPLICATES,
  expandTargetOf,
  rangeOf,
  runRemoveDuplicates,
} from './dataToolCommands';
import { ExpandSelectionDialog } from './ExpandSelectionDialog';
import { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';

/** Remove Duplicates' column picker, for the range its target names. */
export function RemoveDuplicatesHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const sheet = useSheets(activeSheetOf);
  const workbook = useSheets((state) => state.engine.workbook);
  const range = useMemo(() => rangeOf(target), [target]);
  if (!range) return null;
  return (
    <RemoveDuplicatesDialog
      workbook={workbook}
      sheet={sheet}
      range={range}
      onRemove={(options) => {
        onClose();
        runRemoveDuplicates(store, range, options);
      }}
      onCancel={onClose}
    />
  );
}

/** Remove Duplicates Warning: take in the filled cells next to the selection, or not. */
export function DuplicatesExpandHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const choice = useMemo(() => expandTargetOf(target), [target]);
  if (!choice) return null;
  return (
    <ExpandSelectionDialog
      onChoose={(expand) =>
        store
          .getState()
          .openDialog(REMOVE_DUPLICATES, JSON.stringify(expand ? choice.expandable : choice.range))
      }
      onCancel={onClose}
    />
  );
}
