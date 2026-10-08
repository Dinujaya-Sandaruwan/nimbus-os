import { useMemo, useState } from 'react';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import {
  REMOVE_DUPLICATES,
  expandTargetOf,
  finishTextToColumns,
  rangeOf,
  readRange,
  runRemoveDuplicates,
  textReplaceOf,
} from './dataToolCommands';
import { ExpandSelectionDialog } from './ExpandSelectionDialog';
import { MessageBox } from './MessageBox';
import { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';
import { REPLACE_PROMPT, defaultTextToColumns, sourceLines } from './textToColumns';
import { TextToColumnsWizard } from './TextToColumnsWizard';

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

/** The Convert Text to Columns Wizard, for the source column its target names. */
export function TextToColumnsHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const source = useMemo(() => rangeOf(target), [target]);
  const [setup] = useState(() => {
    if (!source) return null;
    const { engine } = store.getState();
    const sheet = activeSheetOf(store.getState());
    return {
      lines: sourceLines(engine.workbook, sheet, source),
      initial: defaultTextToColumns(source),
    };
  });
  if (!source || !setup) return null;
  return (
    <TextToColumnsWizard
      lines={setup.lines}
      initial={setup.initial}
      parseRange={readRange}
      onFinish={(options) => {
        onClose();
        finishTextToColumns(store, source, options);
      }}
      onCancel={onClose}
    />
  );
}

/** "There's already data here. Do you want to replace it?" */
export function TextReplaceHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const pending = useMemo(() => textReplaceOf(target), [target]);
  if (!pending) return null;
  return (
    <MessageBox
      message={REPLACE_PROMPT}
      onOk={() => {
        onClose();
        finishTextToColumns(store, pending.source, pending.options, true);
      }}
      onCancel={onClose}
    />
  );
}
