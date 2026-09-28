import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';

import { applyStyle } from './apply';

/** Word's shortcuts for the styles used most, by the style each applies. */
export const STYLE_KEYS: Record<string, string> = {
  'Mod-Shift-n': 'Normal',
  'Mod-Alt-1': 'Heading1',
  'Mod-Alt-2': 'Heading2',
  'Mod-Alt-3': 'Heading3',
};

export function styleKeymap(): Plugin {
  return keymap(
    withCtrl(
      Object.fromEntries(Object.entries(STYLE_KEYS).map(([keys, id]) => [keys, applyStyle(id)])),
    ),
  );
}
