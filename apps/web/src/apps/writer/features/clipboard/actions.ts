import type { EditorView } from 'prosemirror-view';

import { notify } from '@/stores/notifications';

import { pasteClipboard, type PasteMode } from './paste';

/** Word's Paste Options, in its order. */
export const PASTE_OPTIONS: readonly [PasteMode, string][] = [
  ['keep', 'Keep Source Formatting'],
  ['merge', 'Merge Formatting'],
  ['text', 'Keep Text Only'],
];

/** Cut and Copy go through the browser, which fills the clipboard from the editor's own handlers. */
export function cutOrCopy(view: EditorView, command: 'cut' | 'copy'): void {
  view.focus();
  // execCommand is deprecated but remains the only way to have the focused
  // editor put its selection on the clipboard.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  document.execCommand(command);
}

/** Pastes the clipboard as `mode` says, or explains why it can't be reached. */
export function pasteInto(view: EditorView, mode: PasteMode): void {
  void pasteClipboard(view, mode).then((pasted) => {
    if (!pasted)
      notify({
        appId: 'writer',
        title: 'Writer can’t reach the clipboard',
        body: 'The browser keeps it from the page. Use Ctrl+V to paste.',
      });
  });
}
