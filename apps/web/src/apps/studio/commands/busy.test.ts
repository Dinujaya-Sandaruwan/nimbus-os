import { describe, expect, it, vi } from 'vitest';

import { createDocument } from '../engine/document';
import { createStudioStore } from '../state/store';
import { heavyMenu, isLarge, runHeavy, whileBusy } from './busy';

const store = () => createStudioStore(createDocument(10, 10), null, 'x');
const big = () => createStudioStore(createDocument(2100, 2000), null, 'x');

describe('whileBusy', () => {
  it('shows the label while running and clears it after', async () => {
    const s = store();
    const running = whileBusy(s, 'Saving…', () => {
      expect(s.getState().busy).toBe('Saving…');
      return 5;
    });
    expect(s.getState().status).toBe('Saving…');
    await expect(running).resolves.toBe(5);
    expect(s.getState().busy).toBeNull();
    expect(s.getState().status).toBeNull();
  });

  it('refuses a second job until the first is done', async () => {
    const s = store();
    const second = vi.fn();
    const first = whileBusy(s, 'One…', () => undefined);
    await expect(whileBusy(s, 'Two…', second)).resolves.toBeUndefined();
    expect(second).not.toHaveBeenCalled();
    await first;
    await whileBusy(s, 'Two…', second);
    expect(second).toHaveBeenCalledOnce();
  });

  it('keeps a result message and gets free again after a failure', async () => {
    const s = store();
    await whileBusy(s, 'One…', () => s.getState().setStatus('Done.'));
    expect(s.getState().status).toBe('Done.');
    await expect(
      whileBusy(s, 'Two…', () => {
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(s.getState().busy).toBeNull();
  });
});

describe('runHeavy', () => {
  it('runs at once on a small canvas', () => {
    const work = vi.fn();
    runHeavy(store(), 'Flip', work);
    expect(work).toHaveBeenCalledOnce();
  });

  it('waits for the spinner on a big one', async () => {
    const s = big();
    expect(isLarge(s.getState().doc)).toBe(true);
    const work = vi.fn();
    runHeavy(s, 'Flip', work);
    expect(work).not.toHaveBeenCalled();
    expect(s.getState().status).toBe('Flip…');
    await vi.waitFor(() => expect(work).toHaveBeenCalledOnce());
  });
});

describe('heavyMenu', () => {
  it('wraps commands, nested ones too, but not dialogs or separators', () => {
    const s = store();
    const flip = vi.fn();
    const dialog = vi.fn();
    const menu = heavyMenu(s, {
      label: 'Image',
      entries: [
        { label: 'Size…', onSelect: dialog },
        { type: 'separator' },
        { label: 'Rotate', submenu: [{ label: 'Flip', onSelect: flip }] },
      ],
    });
    const [first, sep, rotate] = menu.entries;
    expect(sep).toEqual({ type: 'separator' });
    expect(first && 'onSelect' in first && first.onSelect).toBe(dialog);
    const inner = rotate && 'submenu' in rotate ? rotate.submenu?.[0] : null;
    if (inner && 'onSelect' in inner) inner.onSelect?.();
    expect(flip).toHaveBeenCalledOnce();
  });
});
