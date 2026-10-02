import type { Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import type { MenuEntry } from '@/shell/menu/types';
import { notify } from '@/stores/notifications';

import { keyLabel } from '../../shared/editor/keys';
import { openDialog } from '../../shared/editor/store';

import { followLink, LINK_KEY } from './keymap';
import { LINK_DIALOG, linkAt, removeLink } from './link';

/** Puts a link's address on the clipboard, or says why it couldn't. */
function copyAddress(href: string): void {
  navigator.clipboard.writeText(href).catch(() => {
    notify({
      appId: 'writer',
      title: 'Writer can’t reach the clipboard',
      body: 'The browser keeps it from the page.',
    });
  });
}

/**
 * Links on the document's right-click menu: Link… to make one, or, on a
 * link, Word's Edit, Open, Copy and Remove.
 */
export function linkMenu(view: EditorView, run: (command: Command) => void): MenuEntry[] {
  const link = linkAt(view.state);
  const edit = () => run(openDialog(LINK_DIALOG));
  if (!link) return [{ label: 'Link…', shortcut: keyLabel(LINK_KEY), onSelect: edit }];
  return [
    { label: 'Edit Link…', onSelect: edit },
    { label: 'Open Link', onSelect: () => followLink(view, link) },
    ...(link.href
      ? [
          {
            label: 'Copy Link',
            onSelect: () => copyAddress(link.href),
          },
        ]
      : []),
    { label: 'Remove Link', onSelect: () => run(removeLink) },
  ];
}
