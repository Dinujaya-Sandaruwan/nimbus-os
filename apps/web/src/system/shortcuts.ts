/**
 * Keyboard shortcuts for system actions.
 *
 * Browsers reserve most Ctrl/⌘ combinations (new tab, close tab, quit),
 * so Nimbus uses Alt (⌥) as its primary modifier and Ctrl for a few
 * global actions such as Search. Every binding can be changed in
 * Settings; this module holds the defaults and parsing/matching helpers.
 */

export type ShortcutAction =
  | 'search'
  | 'launcher'
  | 'overview'
  | 'newWindow'
  | 'closeWindow'
  | 'quitApp'
  | 'minimize'
  | 'toggleMaximize'
  | 'toggleFullscreen'
  | 'nextWindow'
  | 'spaceLeft'
  | 'spaceRight'
  | 'lockScreen'
  | 'showDesktop'
  | 'terminal'
  | 'settings';

export interface ShortcutDefinition {
  label: string;
  /** Binding in "Mod+Mod+Key" form using KeyboardEvent.code names. */
  keys: string;
}

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, ShortcutDefinition> = {
  search: { label: 'Search', keys: 'Ctrl+Space' },
  launcher: { label: 'Show Launcher', keys: 'Alt+KeyL' },
  overview: { label: 'Overview', keys: 'Ctrl+ArrowUp' },
  newWindow: { label: 'New Window', keys: 'Alt+KeyN' },
  closeWindow: { label: 'Close Window', keys: 'Alt+KeyW' },
  quitApp: { label: 'Quit App', keys: 'Alt+KeyQ' },
  minimize: { label: 'Minimize Window', keys: 'Alt+KeyM' },
  toggleMaximize: { label: 'Zoom Window', keys: 'Alt+KeyZ' },
  toggleFullscreen: { label: 'Toggle Full Screen', keys: 'Ctrl+Alt+KeyF' },
  nextWindow: { label: 'Cycle Windows', keys: 'Alt+Backquote' },
  spaceLeft: { label: 'Previous Desktop', keys: 'Ctrl+ArrowLeft' },
  spaceRight: { label: 'Next Desktop', keys: 'Ctrl+ArrowRight' },
  lockScreen: { label: 'Lock Screen', keys: 'Ctrl+Alt+KeyQ' },
  showDesktop: { label: 'Show Desktop', keys: 'Alt+KeyD' },
  terminal: { label: 'New Terminal', keys: 'Ctrl+Alt+KeyT' },
  settings: { label: 'Open Settings', keys: 'Alt+Comma' },
};

const MODIFIER_SYMBOLS: Record<string, string> = {
  Ctrl: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Meta: '⌘',
};

const KEY_SYMBOLS: Record<string, string> = {
  Space: 'Space',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Enter: '↩',
  Escape: 'Esc',
  Backspace: '⌫',
  Tab: '⇥',
};

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'];

function keyName(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return KEY_SYMBOLS[code] ?? code;
}

/** Human-readable form, e.g. "⌃⌥T". */
export function formatShortcut(keys: string): string {
  const parts = keys.split('+');
  const key = parts.pop() ?? '';
  const modifiers = MODIFIER_ORDER.filter((m) => parts.includes(m));
  return modifiers.map((m) => MODIFIER_SYMBOLS[m]).join('') + keyName(key);
}

/** Canonical binding string for a keyboard event, or null for bare modifiers. */
export function eventToKeys(
  event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
): string | null {
  if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(event.code)) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(event.code);
  return parts.join('+');
}

export function normalizeKeys(keys: string): string {
  const parts = keys.split('+');
  const key = parts.pop() ?? '';
  return [...MODIFIER_ORDER.filter((m) => parts.includes(m)), key].join('+');
}

/** Display form of an action's binding, honouring customised bindings. */
export function shortcutLabel(action: ShortcutAction, custom?: Record<string, string>): string {
  return formatShortcut(custom?.[action] ?? DEFAULT_SHORTCUTS[action].keys);
}
