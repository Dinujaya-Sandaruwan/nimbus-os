/**
 * Menu entries that carry their own keyboard shortcuts, so the menus and
 * the keyboard can't disagree.
 */
import type { MenuAction, MenuEntry } from '@/shell/menu/types';
import type { MenuBarMenu } from '@/shell/menubar/app-menus';

/** A shortcut such as "Ctrl+Shift+Z"; Ctrl also matches ⌘. */
export type KeySpec = string;

export interface MontageAction extends Omit<MenuAction, 'submenu' | 'shortcut'> {
  keys?: KeySpec[];
  submenu?: MontageEntry[];
}

export type MontageEntry = MontageAction | Exclude<MenuEntry, MenuAction>;

export interface MontageMenu {
  label: string;
  entries: MontageEntry[];
  replace?: boolean;
}

const SYMBOLS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧' };
const KEY_NAMES: Record<string, string> = {
  Backspace: '⌫',
  Delete: '⌦',
  Enter: '↩',
  Escape: 'Esc',
  Space: 'Space',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Home: '↖',
  End: '↘',
  PageUp: '⇞',
  PageDown: '⇟',
  Minus: '−',
};

export function formatKeys(spec: KeySpec): string {
  const parts = spec.split('+');
  const key = parts.pop() ?? '';
  return parts.map((p) => SYMBOLS[p] ?? p).join('') + (KEY_NAMES[key] ?? key);
}

const PUNCTUATION: Record<string, string[]> = {
  '=': ['Equal', 'NumpadAdd'],
  Minus: ['Minus', 'NumpadSubtract'],
  '[': ['BracketLeft'],
  ']': ['BracketRight'],
  ';': ['Semicolon'],
  "'": ['Quote'],
  ',': ['Comma'],
  '.': ['Period'],
  '/': ['Slash'],
  '\\': ['Backslash'],
  '`': ['Backquote'],
  Space: ['Space'],
  Enter: ['Enter', 'NumpadEnter'],
};

/** The event codes a key name stands for. */
function codesFor(key: string): string[] {
  if (/^[A-Z]$/.test(key)) return [`Key${key}`];
  if (/^\d$/.test(key)) return [`Digit${key}`, `Numpad${key}`];
  if (/^(Up|Down|Left|Right)$/.test(key)) return [`Arrow${key}`];
  return PUNCTUATION[key] ?? [key];
}

export function matches(spec: KeySpec, event: KeyboardEvent): boolean {
  const parts = spec.split('+');
  const key = parts.pop() ?? '';
  const ctrl = parts.includes('Ctrl');
  const alt = parts.includes('Alt');
  const shift = parts.includes('Shift');
  if ((event.ctrlKey || event.metaKey) !== ctrl) return false;
  if (event.altKey !== alt || event.shiftKey !== shift) return false;
  return codesFor(key).includes(event.code);
}

/** The enabled entry whose shortcut the event is, searching submenus too. */
export function findShortcut(menus: MontageMenu[], event: KeyboardEvent): MontageAction | null {
  return search(menus, event, false);
}

/**
 * Whether the keys belong to a Montage entry, even one that's off right
 * now, so they can be kept from the browser (Ctrl+R would reload the page).
 */
export function ownsShortcut(menus: MontageMenu[], event: KeyboardEvent): boolean {
  return search(menus, event, true) !== null;
}

function search(
  menus: MontageMenu[],
  event: KeyboardEvent,
  disabledToo: boolean,
): MontageAction | null {
  const find = (entries: MontageEntry[]): MontageAction | null => {
    for (const entry of entries) {
      if (entry.type === 'separator' || entry.type === 'header') continue;
      if (entry.submenu) {
        const found = find(entry.submenu);
        if (found) return found;
      }
      const usable = disabledToo || !entry.disabled;
      if (usable && entry.keys?.some((spec) => matches(spec, event))) return entry;
    }
    return null;
  };
  for (const menu of menus) {
    const found = find(menu.entries);
    if (found) return found;
  }
  return null;
}

export interface ShortcutRow {
  /** The entry's label, after its submenus': "Tools › Razor". */
  command: string;
  keys: string[];
}

export interface ShortcutGroup {
  menu: string;
  rows: ShortcutRow[];
}

/** Every entry that has keys, by menu, with the keys written out. */
export function shortcutGroups(menus: MontageMenu[]): ShortcutGroup[] {
  const rows = (entries: MontageEntry[], path: string): ShortcutRow[] =>
    entries.flatMap((entry) => {
      if (entry.type === 'separator' || entry.type === 'header') return [];
      const command = path + entry.label;
      return [
        ...(entry.keys?.length ? [{ command, keys: entry.keys.map(formatKeys) }] : []),
        ...(entry.submenu ? rows(entry.submenu, `${command} › `) : []),
      ];
    });
  return menus
    .map((menu) => ({ menu: menu.label, rows: rows(menu.entries, '') }))
    .filter((group) => group.rows.length > 0);
}

/** Plain menu bar menus, with the shortcuts written out. */
export function toMenuBar(menus: MontageMenu[]): MenuBarMenu[] {
  const convert = (entries: MontageEntry[]): MenuEntry[] =>
    entries.map((entry) => {
      if (entry.type === 'separator' || entry.type === 'header') return entry;
      const { keys, submenu, ...rest } = entry;
      return {
        ...rest,
        ...(keys?.[0] ? { shortcut: formatKeys(keys[0]) } : {}),
        ...(submenu ? { submenu: convert(submenu) } : {}),
      };
    });
  return menus.map((menu) => ({ ...menu, entries: convert(menu.entries) }));
}

/** Whether a key press is going into a text field rather than the editor. */
export const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
