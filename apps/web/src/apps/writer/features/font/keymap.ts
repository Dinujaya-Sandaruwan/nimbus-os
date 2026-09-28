import { keymap } from 'prosemirror-keymap';
import type { Plugin } from 'prosemirror-state';

import { clearCharacterFormatting, toggleRun } from '../../shared/editor/format';
import { withCtrl } from '../../shared/editor/keys';

import { cycleCase, growFont, growFontPoint, shrinkFont, shrinkFontPoint } from './commands';

/** The shortcuts are Word's; ScreenTips name them as `FONT_KEYS` spells them. */
export const FONT_KEYS = {
  bold: 'Mod-b',
  italic: 'Mod-i',
  underline: 'Mod-u',
  doubleUnderline: 'Shift-Mod-d',
  wordUnderline: 'Shift-Mod-w',
  subscript: 'Mod-=',
  superscript: 'Shift-Mod-+',
  caps: 'Shift-Mod-a',
  smallCaps: 'Shift-Mod-k',
  hidden: 'Shift-Mod-h',
  grow: 'Shift-Mod->',
  shrink: 'Shift-Mod-<',
  growPoint: 'Mod-]',
  shrinkPoint: 'Mod-[',
  clear: 'Mod-Space',
  changeCase: 'Shift-F3',
} as const;

/**
 * ProseMirror names a shifted punctuation key by the character it types,
 * so Ctrl+Shift+> is bound as "Mod->". Layouts where Shift+. types something
 * else fall back to the key's own name, so "Shift-Mod-." is bound too.
 */
const binding = (keys: string) => keys.replace(/^Shift-(Mod-[^a-z0-9])$/, '$1');

const UNSHIFTED: Record<string, string> = { '>': '.', '<': ',', '+': '=' };

function bindings(keys: string): string[] {
  const unshifted = UNSHIFTED[keys.slice(-1)];
  return unshifted && keys.startsWith('Shift-')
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
