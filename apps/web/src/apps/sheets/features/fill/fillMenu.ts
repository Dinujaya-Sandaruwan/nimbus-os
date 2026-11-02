import type { MenuEntry } from '@/shell/menu/types';

import type { SheetsStore } from '../../shared/store/store';

import { fillSelection, SERIES_DIALOG, type FillWay } from './fill';

const WAYS: readonly (readonly [FillWay, string, string?])[] = [
  ['down', 'Down', 'Ctrl+D'],
  ['right', 'Right', 'Ctrl+R'],
  ['up', 'Up'],
  ['left', 'Left'],
];

/**
 * Home > Fill's menu, in Excel's order. `flashFill` runs Flash Fill when
 * the app provides it (it lives with the Data tools); Sheets has no
 * grouped sheets or Justify yet, so those items show greyed.
 */
export function fillMenu(store: SheetsStore, flashFill?: () => void): MenuEntry[] {
  const after = () => store.getState().focus();
  return [
    ...WAYS.map(([way, label, shortcut]) => ({
      label,
      ...(shortcut && { shortcut }),
      onSelect: () => {
        fillSelection(store, way);
        after();
      },
    })),
    { label: 'Across Worksheets...', disabled: true },
    { label: 'Series...', onSelect: () => store.getState().openDialog(SERIES_DIALOG) },
    { label: 'Justify', disabled: true },
    {
      label: 'Flash Fill',
      shortcut: 'Ctrl+E',
      disabled: !flashFill,
      ...(flashFill && { onSelect: flashFill }),
    },
  ];
}
