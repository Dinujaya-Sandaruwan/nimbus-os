import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { clearCharacterFormatting, toggleRun } from '../../shared/editor/format';
import { withCtrl } from '../../shared/editor/keys';
import { openDialog } from '../../shared/editor/store';

import { cycleCase, growFont, growFontPoint, shrinkFont, shrinkFontPoint } from './commands';

/** The Font dialog's name in the store, which the app shows it by. */
export const FONT_DIALOG = 'font';

/** The shortcuts are Word's; ScreenTips name them as `FONT_KEYS` spells them. */
export const FONT_KEYS = {
  bold: 'Mod-b',
  italic: 'Mod-i',
  underline: 'Mod-u',
  doubleUnderline: 'Mod-Shift-d',
  wordUnderline: 'Mod-Shift-w',
  subscript: 'Mod-=',
  superscript: 'Mod-Shift-+',
  caps: 'Mod-Shift-a',
  smallCaps: 'Mod-Shift-k',
  hidden: 'Mod-Shift-h',
  grow: 'Mod-Shift->',
  shrink: 'Mod-Shift-<',
  growPoint: 'Mod-]',
  shrinkPoint: 'Mod-[',
  clear: 'Mod-Space',
  changeCase: 'Shift-F3',
  dialog: 'Mod-d',
} as const;

/**
 * ProseMirror names a shifted punctuation key by the character it types,
 * so Ctrl+Shift+> is bound as "Mod->". Layouts where Shift+. types something
 * else fall back to the key's own name, so "Mod-Shift-." is bound too.
 */
const binding = (keys: string) => keys.replace(/^Mod-Shift-([^a-z0-9])$/, 'Mod-$1');

const UNSHIFTED: Record<string, string> = { '>': '.', '<': ',', '+': '=' };

function bindings(keys: string): string[] {
  const unshifted = UNSHIFTED[keys.slice(-1)];
  return unshifted && keys.startsWith('Mod-Shift-')
    ? [binding(keys), keys.slice(0, -1) + unshifted]
    : [binding(keys)];
}

export function fontKeymap(): Plugin {
  const commands = {
    bold: toggleRun('bold', true),
    italic: toggleRun('italic', true),
    underline: toggleRun('underline', 'single'),
    doubleUnderline: toggleRun('underline', 'double'),
    wordUnderline: toggleRun('underline', 'words'),
    subscript: toggleRun('vertAlign', 'subscript'),
    superscript: toggleRun('vertAlign', 'superscript'),
    caps: toggleRun('caps', true),
    smallCaps: toggleRun('smallCaps', true),
    hidden: toggleRun('hidden', true),
    grow: growFont,
    shrink: shrinkFont,
    growPoint: growFontPoint,
    shrinkPoint: shrinkFontPoint,
    clear: clearCharacterFormatting,
    changeCase: cycleCase,
    dialog: openDialog(FONT_DIALOG),
  };
  return keymap(
    withCtrl(
      Object.fromEntries(
        Object.entries(FONT_KEYS).flatMap(([name, keys]) =>
          bindings(keys).map((key) => [key, commands[name as keyof typeof FONT_KEYS]]),
        ),
      ),
    ),
  );
}
