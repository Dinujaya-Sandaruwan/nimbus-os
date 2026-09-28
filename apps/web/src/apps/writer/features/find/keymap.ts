import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';

import { findInPane } from './commands';

/** Shows the Navigation pane's search. */
export const FIND_KEY = 'Mod-f';

export function findKeymap(): Plugin {
  return keymap(withCtrl({ [FIND_KEY]: findInPane }));
}
