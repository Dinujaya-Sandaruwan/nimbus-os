/**
 * Menu entries that carry their own keyboard shortcuts, so the menus and
 * the keyboard can't disagree.
 */
import type { MenuAction, MenuBarMenu, MenuEntry } from './menu-types';

/** A shortcut such as "Ctrl+Shift+Z"; Ctrl also matches ⌘. */
export type KeySpec = string;

export interface StudioAction extends Omit<MenuAction, 'submenu' | 'shortcut'> {
  keys?: KeySpec[];
  submenu?: StudioEntry[];
}

export type StudioEntry = StudioAction | Exclude<MenuEntry, MenuAction>;

export interface StudioMenu {
  label: string;
  entries: StudioEntry[];
  replace?: boolean;
}

const SYMBOLS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧' };
const KEY_NAMES: Record<string, string> = {
  Backspace: '⌫',
  Delete: '⌦',
  Enter: '↩',
  Escape: 'Esc',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Minus: '−',
};

export function formatKeys(spec: KeySpec): string {
  const parts = spec.split('+');
  const key = parts.pop() ?? '';
  return parts.map((p) => SYMBOLS[p] ?? p).join('') + (KEY_NAMES[key] ?? key);
}

/** The event codes a key name stands for. */
function codesFor(key: string): string[] {
  if (/^[A-Z]$/.test(key)) return [`Key${key}`];
  if (/^\d$/.test(key)) return [`Digit${key}`, `Numpad${key}`];
  switch (key) {
    case '=':
      return ['Equal', 'NumpadAdd'];
    case 'Minus':
      return ['Minus', 'NumpadSubtract'];
    case '[':
      return ['BracketLeft'];
    case ']':
      return ['BracketRight'];
    case ';':
      return ['Semicolon'];
    case "'":
      return ['Quote'];
    case 'Up':
    case 'Down':
    case 'Left':
    case 'Right':
      return [`Arrow${key}`];
    case 'Enter':
      return ['Enter', 'NumpadEnter'];
    default:
      return [key];
  }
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
export function findShortcut(menus: StudioMenu[], event: KeyboardEvent): StudioAction | null {
  const search = (entries: StudioEntry[]): StudioAction | null => {
    for (const entry of entries) {
      if (entry.type === 'separator' || entry.type === 'header') continue;
      if (entry.submenu) {
        const found = search(entry.submenu);
        if (found) return found;
      }
      if (!entry.disabled && entry.keys?.some((spec) => matches(spec, event))) return entry;
    }
    return null;
  };
  for (const menu of menus) {
    const found = search(menu.entries);
    if (found) return found;
  }
  return null;
}

/** Plain menu bar menus, with the shortcuts written out. */
export function toMenuBar(menus: StudioMenu[]): MenuBarMenu[] {
  const convert = (entries: StudioEntry[]): MenuEntry[] =>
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
