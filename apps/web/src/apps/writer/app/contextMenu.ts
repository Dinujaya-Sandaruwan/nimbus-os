import type { Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { MouseEvent } from 'react';

import { keyLabel } from '@/components/office/keys';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { clipboardMenu } from '../features/clipboard/menu';
import { commentMenu } from '../features/comments/menu';
import { FONT_DIALOG, FONT_KEYS } from '../features/font/keymap';
import { linkMenu } from '../features/links/menu';
import { PARAGRAPH_DIALOG } from '../features/paragraph/dialog';
import { pictureMenu } from '../features/pictures/menu';
import { tableMenu } from '../features/tables/menu';
import { selectAt } from '../shared/editor/selectAt';
import { activeView, openDialog, type WriterStore } from '../shared/editor/store';

const SEPARATOR: MenuEntry = { type: 'separator' };

/** The document's right-click menu, gathered from the features that act where it opened. */
function documentMenu(store: WriterStore, view: EditorView): MenuEntry[] {
  const run = (command: Command) => {
    store.getState().run(command);
  };
  const dialog = (name: string) => () => store.getState().run(openDialog(name), false);
  const table = tableMenu(view.state, run);
  const picture = pictureMenu(view.state, run);
  return [
    ...clipboardMenu(view),
    SEPARATOR,
    ...(table.length ? [...table, SEPARATOR] : []),
    ...(picture.length ? [...picture, SEPARATOR] : []),
    { label: 'Font…', shortcut: keyLabel(FONT_KEYS.dialog), onSelect: dialog(FONT_DIALOG) },
    { label: 'Paragraph…', onSelect: dialog(PARAGRAPH_DIALOG) },
    SEPARATOR,
    ...linkMenu(view, run),
    ...commentMenu(view.state, store.getState().story !== null, run),
  ];
}

/** A right-click on the pages: Word's menu for the text there, in place of the browser's. */
export function openDocumentMenu(store: WriterStore, event: MouseEvent): void {
  const view = activeView(store.getState());
  if (!view || !(event.target instanceof Node) || !view.dom.contains(event.target)) return;
  selectAt(view, event.clientX, event.clientY);
  openContextMenu(event, documentMenu(store, view));
}
