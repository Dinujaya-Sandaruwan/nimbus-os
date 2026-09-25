import { describe, expect, it } from 'vitest';

import { eventToKeys, formatShortcut, normalizeKeys } from './shortcuts';

describe('shortcuts', () => {
  it('formats bindings with modifier symbols', () => {
    expect(formatShortcut('Ctrl+Alt+KeyT')).toBe('⌃⌥T');
    expect(formatShortcut('Alt+Ctrl+ArrowUp')).toBe('⌃⌥↑');
    expect(formatShortcut('Ctrl+Space')).toBe('⌃Space');
    expect(formatShortcut('Alt+Digit1')).toBe('⌥1');
  });

  it('turns keyboard events into canonical bindings', () => {
    const event = { code: 'KeyW', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false };
    expect(eventToKeys(event)).toBe('Alt+KeyW');
    expect(eventToKeys({ ...event, code: 'AltLeft' })).toBeNull();
  });

  it('normalises modifier order', () => {
    expect(normalizeKeys('Shift+Ctrl+KeyA')).toBe('Ctrl+Shift+KeyA');
  });
});
