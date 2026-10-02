import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { togglePane } from '../../shared/editor/store';

import { HELP_KEY, HELP_PANE } from './help';

export function helpKeymap(): Plugin {
  return keymap({ [HELP_KEY]: togglePane(HELP_PANE) });
}
