import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { withCtrl } from '../../shared/editor/keys';

import { insertNote } from './notes';

/**
 * Word's shortcuts for a new footnote, Alt+Ctrl+F, and endnote, Alt+Ctrl+D.
 * Nimbus takes Ctrl+Alt+F for full screen first, so the footnote's only
 * reaches Writer once that is bound to another key in Settings.
 */
export function noteKeymap(): Plugin {
  return keymap(withCtrl({ 'Mod-Alt-f': insertNote('foot'), 'Mod-Alt-d': insertNote('end') }));
}
