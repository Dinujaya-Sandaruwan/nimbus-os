import { describe, expect, it, vi } from 'vitest';

import {
  findShortcut,
  formatKeys,
  matches,
  ownsShortcut,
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
});
