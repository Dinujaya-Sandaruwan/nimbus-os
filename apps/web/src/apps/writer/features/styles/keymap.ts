import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';
import { showPane, togglePane } from '../../shared/editor/store';

import { applyStyle } from './apply';
import { APPLY_STYLES_PANE } from './applyStyles';
import { STYLES_PANE } from './pane';

/** Word's shortcuts for the styles used most, by the style each applies. */
export const STYLE_KEYS: Record<string, string> = {
  'Mod-Shift-n': 'Normal',
  'Mod-Alt-1': 'Heading1',
  'Mod-Alt-2': 'Heading2',
  'Mod-Alt-3': 'Heading3',
};

/** Shows or hides the Styles pane. */
export const STYLES_PANE_KEY = 'Mod-Alt-Shift-s';

/** Shows Apply Styles, its name box focused. */
export const APPLY_STYLES_KEY = 'Mod-Shift-s';

export function styleKeymap(): Plugin {
  return keymap(
    withCtrl({
      ...Object.fromEntries(Object.entries(STYLE_KEYS).map(([keys, id]) => [keys, applyStyle(id)])),
      [STYLES_PANE_KEY]: togglePane(STYLES_PANE),
      [APPLY_STYLES_KEY]: showPane(APPLY_STYLES_PANE),
    }),
  );
}
