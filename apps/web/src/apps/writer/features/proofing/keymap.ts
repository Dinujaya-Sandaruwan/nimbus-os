import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { openDialog, showPane } from '../../shared/editor/store';

import { SPELLING_KEY, SPELLING_PANE } from './spellingKeys';
import { WORD_COUNT_DIALOG } from './wordCount';

/** Word's Ctrl+Shift+G, which ScreenTips name too. */
export const WORD_COUNT_KEY = 'Mod-Shift-g';

export function proofingKeymap(): Plugin {
  return keymap({
    [WORD_COUNT_KEY]: openDialog(WORD_COUNT_DIALOG),
    [SPELLING_KEY]: showPane(SPELLING_PANE),
  });
}
