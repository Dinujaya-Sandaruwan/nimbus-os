import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';
import { openDialog } from '../../shared/editor/store';

import { findInPane } from './commands';
import { FIND_DIALOG } from './findDialog';

/** Shows the Navigation pane's search. */
export const FIND_KEY = 'Mod-f';
/** Opens Find and Replace on its Replace tab. */
export const REPLACE_KEY = 'Mod-h';

export function findKeymap(): Plugin {
  return keymap(
    withCtrl({
      [FIND_KEY]: findInPane,
      [REPLACE_KEY]: openDialog(FIND_DIALOG, 'replace'),
    }),
  );
}
