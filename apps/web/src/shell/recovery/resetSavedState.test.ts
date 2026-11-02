import { afterEach, describe, expect, it, vi } from 'vitest';

import { idbStorage } from '@/lib/idb-storage';

import { resetSavedState, SAVED_STATE_KEYS } from './resetSavedState';

afterEach(() => vi.restoreAllMocks());

describe('resetSavedState', () => {
  it('forgets only the desktop state, then restarts', async () => {
    const removeItem = vi.spyOn(idbStorage, 'removeItem').mockResolvedValue(undefined);
    const reload = vi.fn();
    await resetSavedState(reload);
    expect(removeItem.mock.calls.map(([key]) => key)).toEqual(SAVED_STATE_KEYS);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('restarts even if the database will not answer', async () => {
    vi.useFakeTimers();
    vi.spyOn(idbStorage, 'removeItem').mockReturnValue(new Promise(() => undefined));
    const reload = vi.fn();
    const done = resetSavedState(reload);
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(reload).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
