import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { openDialog } from '../../shared/editor/store';

import { WORD_COUNT_DIALOG } from './wordCount';

/** Word's Ctrl+Shift+G, which ScreenTips name too. */
export const WORD_COUNT_KEY = 'Mod-Shift-g';

export function proofingKeymap(): Plugin {
  return keymap({ [WORD_COUNT_KEY]: openDialog(WORD_COUNT_DIALOG) });
}
