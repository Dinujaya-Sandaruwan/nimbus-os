import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';

import { insertSymbol, SPECIAL_CHARACTERS, toggleCharacterCode } from './symbols';

/** Word's shortcuts for special characters, and Alt+X for character codes. */
export function symbolKeymap(): Plugin {
  const bindings = Object.fromEntries(
    SPECIAL_CHARACTERS.flatMap(({ char, keys }) => (keys ? [[keys, insertSymbol(char)]] : [])),
  );
  return keymap(withCtrl({ ...bindings, 'Alt-x': toggleCharacterCode }));
}
