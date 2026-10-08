import type { MenuEntry } from '@/shell/menu/types';

import type { SheetsStore } from '../../shared/store/store';

import { OUTSIDE_CHOICES, PASTE_CHOICES } from './choices';
import { liveClip } from './clip';
import { PASTE_SPECIAL } from './clipboardGrid';
import { cutOrCopy, ribbonPaste } from './system';

/**
 * What the clipboard adds to the right-click menus: Cut, Copy, the ways
 * to paste and Paste Special, as Excel's Paste Options row has them.
 */
export function clipboardMenu(store: SheetsStore): MenuEntry[] {
  const clip = liveClip();
  const choices = clip ? PASTE_CHOICES : OUTSIDE_CHOICES;
  return [
    { label: 'Cut', shortcut: 'Ctrl+X', onSelect: () => cutOrCopy(store, 'cut') },
    { label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => cutOrCopy(store, 'copy') },
    {
      label: 'Paste Options',
      submenu: (clip?.cut ? choices.slice(0, 1) : choices).map((choice) => ({
        label: choice.label,
        onSelect: () => void ribbonPaste(store, choice.options),
      })),
    },
    {
      label: 'Paste Special...',
      disabled: !clip || clip.cut,
      onSelect: () => store.getState().openDialog(PASTE_SPECIAL),
    },
  ];
}
