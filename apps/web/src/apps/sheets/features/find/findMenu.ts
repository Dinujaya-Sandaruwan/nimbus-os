import type { MenuEntry } from '@/shell/menu/types';

import { showAlert } from '../../shared/store/alert';
import type { SheetsStore } from '../../shared/store/store';

import { FIND_DIALOG, GO_TO_DIALOG, GO_TO_SPECIAL } from './find';
import { goToSpecial, NO_CELLS } from './goTo';
import type { SpecialKind } from './special';

/**
 * Home > Find & Select's menu, in Excel's order. Sheets has no notes,
 * conditional formatting, validation or objects to select yet, so those
 * items show greyed.
 */
export function findMenu(store: SheetsStore): MenuEntry[] {
  const open = (name: string, target?: string) => () => store.getState().openDialog(name, target);
  const select = (kind: SpecialKind) => () => {
    if (!goToSpecial(store, kind)) showAlert(store, NO_CELLS);
    else store.getState().focus();
  };
  return [
    { label: 'Find...', shortcut: 'Ctrl+F', onSelect: open(FIND_DIALOG, 'find') },
    { label: 'Replace...', shortcut: 'Ctrl+H', onSelect: open(FIND_DIALOG, 'replace') },
    { label: 'Go To...', shortcut: 'Ctrl+G', onSelect: open(GO_TO_DIALOG) },
    { label: 'Go To Special...', onSelect: open(GO_TO_SPECIAL) },
    { type: 'separator' },
    { label: 'Formulas', onSelect: select('formulas') },
    { label: 'Notes', disabled: true },
    { label: 'Conditional Formatting', disabled: true },
    { label: 'Constants', onSelect: select('constants') },
    { label: 'Data Validation', disabled: true },
    { type: 'separator' },
    { label: 'Select Objects', disabled: true },
    { label: 'Selection Pane...', disabled: true },
  ];
}
