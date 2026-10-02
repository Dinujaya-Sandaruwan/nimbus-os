import { ClipboardPaste, ClipboardPen, ClipboardType, Copy, Scissors } from 'lucide-react';
import type { EditorView } from 'prosemirror-view';
import { createElement } from 'react';

import type { MenuEntry } from '@/shell/menu/types';

import { cutOrCopy, PASTE_OPTIONS, pasteInto } from './actions';

const PASTE_ICONS = { keep: ClipboardPaste, merge: ClipboardPen, text: ClipboardType };

const icon = (type: typeof Scissors) => createElement(type, { size: 14 });

/** Cut, Copy and the Paste Options, first on the document's right-click menu as in Word. */
export function clipboardMenu(view: EditorView): MenuEntry[] {
  const empty = view.state.selection.empty;
  return [
    {
      label: 'Cut',
      shortcut: 'Ctrl+X',
      icon: icon(Scissors),
      disabled: empty,
      onSelect: () => cutOrCopy(view, 'cut'),
    },
    {
      label: 'Copy',
      shortcut: 'Ctrl+C',
      icon: icon(Copy),
      disabled: empty,
      onSelect: () => cutOrCopy(view, 'copy'),
    },
    { type: 'header', label: 'Paste Options:' },
    ...PASTE_OPTIONS.map(([mode, label]) => ({
      label,
      icon: icon(PASTE_ICONS[mode]),
      onSelect: () => pasteInto(view, mode),
    })),
  ];
}
