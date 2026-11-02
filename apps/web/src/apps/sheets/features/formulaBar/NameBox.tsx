import { ComboBox } from '@/components/office/ComboBox';

import {
  goToReference,
  goToTarget,
  nameBoxText,
  namesListed,
  resolveTarget,
} from '../../shared/store/goTo';
import { useSheets, useSheetsStore } from '../../shared/store/store';

/** The dialog for something typed in the Name Box that's neither a reference nor a name. */
export const INVALID_REFERENCE = 'invalidReference';

/**
 * The Name Box: the active cell's address or the selection's name. Type
 * an address or a name and press Enter to go there; a new name names the
 * selection. Its list holds the workbook's names.
 */
export function NameBox() {
  const store = useSheetsStore();
  const text = useSheets(nameBoxText);
  return (
    <ComboBox
      label="Name Box"
      value={text}
      width={100}
      tip="Name Box: the active cell, or the name of the selection. Type a reference or a name to go there."
      sections={() => {
        const state = store.getState();
        const names = namesListed(state.engine.workbook, state.activeSheet);
        return [
          { options: names.map((name) => ({ value: name, text: name, selected: name === text })) },
        ];
      }}
      onPick={(name) => {
        const state = store.getState();
        const target = resolveTarget(state.engine.workbook, state.activeSheet, name);
        if (target) goToTarget(store, target);
      }}
      onCommit={(typed) => {
        if (goToReference(store, typed) === 'invalid')
          store.getState().openDialog(INVALID_REFERENCE);
      }}
      onDone={() => {
        if (!store.getState().dialog) store.getState().focus();
      }}
    />
  );
}
