import { describe, expect, it, vi } from 'vitest';

import {
  findShortcut,
  formatKeys,
  matches,
  ownsShortcut,
  shortcutGroups,
  toMenuBar,
  type MontageMenu,
} from './shortcuts';

const key = (code: string, mods: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent('keydown', { code, ...mods });

describe('shortcuts', () => {
  it('matches keys with their modifiers exactly', () => {
    expect(matches('Ctrl+Z', key('KeyZ', { metaKey: true }))).toBe(true);
    expect(matches('Ctrl+Z', key('KeyZ', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(matches('`', key('Backquote'))).toBe(true);
    expect(matches('=', key('NumpadAdd'))).toBe(true);
    expect(matches('Left', key('ArrowLeft'))).toBe(true);
  });

  it('writes shortcuts with symbols', () => {
    expect(formatKeys('Ctrl+Shift+Z')).toBe('⌃⇧Z');
    expect(formatKeys('Alt+Left')).toBe('⌥←');
  });

  it('finds enabled entries, submenus included', () => {
    const run = vi.fn();
    const menus: MontageMenu[] = [
      {
        label: 'Edit',
        entries: [
          { label: 'Undo', keys: ['Ctrl+Z'], disabled: true },
          { type: 'separator' },
          { label: 'More', submenu: [{ label: 'Redo', keys: ['Ctrl+Shift+Z'], onSelect: run }] },
        ],
      },
    ];
    expect(findShortcut(menus, key('KeyZ', { ctrlKey: true }))).toBeNull();
    expect(ownsShortcut(menus, key('KeyZ', { ctrlKey: true }))).toBe(true);
    expect(ownsShortcut(menus, key('KeyY', { ctrlKey: true }))).toBe(false);
    expect(findShortcut(menus, key('KeyZ', { ctrlKey: true, shiftKey: true }))?.label).toBe('Redo');
    const bar = toMenuBar(menus);
    expect(bar[0]?.entries[0]).toEqual({ label: 'Undo', disabled: true, shortcut: '⌃Z' });
  });

  it('lists every shortcut by menu, keys disabled right now too', () => {
    const menus: MontageMenu[] = [
      { label: 'File', entries: [{ label: 'Close' }] },
      {
        label: 'Sequence',
        entries: [
          { label: 'Razor', keys: ['Ctrl+K'], disabled: true },
          { type: 'separator' },
          { label: 'Tools', submenu: [{ label: 'Ripple Edit', keys: ['B', 'Shift+B'] }] },
        ],
      },
    ];
    expect(shortcutGroups(menus)).toEqual([
      {
        menu: 'Sequence',
        rows: [
          { command: 'Razor', keys: ['⌃K'] },
          { command: 'Tools › Ripple Edit', keys: ['B', '⇧B'] },
        ],
      },
    ]);
  });
});
