import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClipboardBridge, isCopyShortcut, isPasteShortcut } from './clipboard';
import { writeGuestClipboard } from '@/system/linux/display';

vi.mock('@/system/linux/display', () => ({
  readGuestClipboard: vi.fn(() => Promise.resolve('')),
  writeGuestClipboard: vi.fn(() => Promise.resolve()),
}));

const key = (
  code: string,
  mods: Partial<Record<'ctrl' | 'meta' | 'shift' | 'alt', boolean>> = {},
) => ({
  code,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt,
});

describe('shortcuts', () => {
  it('recognises paste shortcuts', () => {
    expect(isPasteShortcut(key('KeyV', { ctrl: true }))).toBe(true);
    expect(isPasteShortcut(key('KeyV', { meta: true, shift: true }))).toBe(true);
    expect(isPasteShortcut(key('Insert', { shift: true }))).toBe(true);
    expect(isPasteShortcut(key('KeyV'))).toBe(false);
    expect(isPasteShortcut(key('KeyV', { ctrl: true, alt: true }))).toBe(false);
  });

  it('recognises copy shortcuts', () => {
    expect(isCopyShortcut(key('KeyC', { ctrl: true, shift: true }))).toBe(true);
    expect(isCopyShortcut(key('Insert', { ctrl: true }))).toBe(true);
    expect(isCopyShortcut(key('KeyC'))).toBe(false);
  });
});

describe('ClipboardBridge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(writeGuestClipboard).mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('holds keys until the pasted text reaches the guest', async () => {
    const send = vi.fn();
    const bridge = new ClipboardBridge(send);
    bridge.holdForPaste();
    bridge.keys([0x2f]);
    expect(send).not.toHaveBeenCalled();
    await bridge.paste('hello');
    expect(writeGuestClipboard).toHaveBeenCalledWith('hello');
    expect(send).toHaveBeenCalledWith([0x2f]);
  });

  it('sends held keys anyway when no paste event comes', () => {
    const send = vi.fn();
    const bridge = new ClipboardBridge(send);
    bridge.holdForPaste();
    bridge.keys([0x2f]);
    vi.advanceTimersByTime(1000);
    expect(send).toHaveBeenCalledWith([0x2f]);
    expect(writeGuestClipboard).not.toHaveBeenCalled();
  });

  it('does not send the same text twice', async () => {
    const bridge = new ClipboardBridge(vi.fn());
    await bridge.paste('same');
    await bridge.paste('same');
    expect(writeGuestClipboard).toHaveBeenCalledTimes(1);
  });
});
