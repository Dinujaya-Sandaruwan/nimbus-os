import { describe, expect, it } from 'vitest';

import { scancodes, syncModifiers } from './keymap';

describe('scancodes', () => {
  it('maps ordinary keys to one byte, with bit 7 set on release', () => {
    expect(scancodes('KeyA', true)).toEqual([0x1e]);
    expect(scancodes('KeyA', false)).toEqual([0x9e]);
    expect(scancodes('Escape', true)).toEqual([0x01]);
    expect(scancodes('F12', false)).toEqual([0xd8]);
  });

  it('prefixes extended keys with 0xE0', () => {
    expect(scancodes('ArrowUp', true)).toEqual([0xe0, 0x48]);
    expect(scancodes('ArrowUp', false)).toEqual([0xe0, 0xc8]);
    expect(scancodes('ControlRight', true)).toEqual([0xe0, 0x1d]);
    expect(scancodes('OSLeft', true)).toEqual(scancodes('MetaLeft', true));
  });

  it('sends the multi-byte sequences of Print Screen and Pause', () => {
    expect(scancodes('PrintScreen', true)).toEqual([0xe0, 0x2a, 0xe0, 0x37]);
    expect(scancodes('PrintScreen', false)).toEqual([0xe0, 0xb7, 0xe0, 0xaa]);
    expect(scancodes('Pause', true)).toHaveLength(6);
    expect(scancodes('Pause', false)).toEqual([]);
  });

  it('ignores keys a PS/2 keyboard does not have', () => {
    expect(scancodes('MediaPlayPause', true)).toBeNull();
    expect(scancodes('', true)).toBeNull();
  });
});

describe('syncModifiers', () => {
  const none = { shiftKey: false, ctrlKey: false, altKey: false };

  it('presses a modifier the event reports but the guest does not hold', () => {
    const held = new Set<string>();
    expect(syncModifiers(held, { ...none, shiftKey: true }, 'KeyH')).toEqual([0x2a]);
    expect([...held]).toEqual(['ShiftLeft']);
    expect(syncModifiers(held, { ...none, shiftKey: true }, 'KeyI')).toEqual([]);
  });

  it('releases modifiers the event no longer reports', () => {
    const held = new Set(['ShiftRight', 'ControlLeft', 'KeyA']);
    expect(syncModifiers(held, none, 'KeyB')).toEqual([0xb6, 0x9d]);
    expect([...held]).toEqual(['KeyA']);
  });

  it('leaves the modifier the event is for to the event', () => {
    const held = new Set<string>();
    expect(syncModifiers(held, { ...none, shiftKey: true }, 'ShiftRight')).toEqual([]);
    held.add('ShiftRight');
    expect(syncModifiers(held, none, 'ShiftRight')).toEqual([]);
    expect([...held]).toEqual(['ShiftRight']);
  });
});
