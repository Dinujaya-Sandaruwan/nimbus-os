import { describe, expect, it } from 'vitest';

import { shortcutFor } from './useShortcuts';

const key = (code: string, mods: Partial<KeyboardEvent> = {}) => ({
  code,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('shortcutFor', () => {
  it('takes Cmd and Ctrl alike', () => {
    expect(shortcutFor(key('KeyO', { metaKey: true }))).toBe('switcher');
    expect(shortcutFor(key('KeyO', { ctrlKey: true }))).toBe('switcher');
    expect(shortcutFor(key('KeyE', { metaKey: true }))).toBe('toggleMode');
    expect(shortcutFor(key('KeyF', { metaKey: true, shiftKey: true }))).toBe('search');
  });

  it('uses Option+Shift for what the browser keeps for itself', () => {
    expect(shortcutFor(key('KeyN', { altKey: true, shiftKey: true }))).toBe('newNote');
    expect(shortcutFor(key('KeyT', { altKey: true, shiftKey: true }))).toBe('newTab');
    expect(shortcutFor(key('KeyW', { altKey: true, shiftKey: true }))).toBe('closeTab');
  });

  it('opens the commands on Option+P, whatever letter that types on the keyboard', () => {
    expect(shortcutFor(key('KeyP', { altKey: true, key: 'π' }))).toBe('commands');
    expect(shortcutFor(key('KeyP', { metaKey: true }))).toBeNull();
    expect(shortcutFor(key('KeyP', { altKey: true, shiftKey: true }))).toBeNull();
  });

  it('leaves plain typing and other shortcuts alone', () => {
    expect(shortcutFor(key('KeyO'))).toBeNull();
    expect(shortcutFor(key('KeyF', { metaKey: true }))).toBeNull();
    expect(shortcutFor(key('KeyN', { altKey: true }))).toBeNull();
    expect(shortcutFor(key('KeyC', { metaKey: true }))).toBeNull();
  });
});
