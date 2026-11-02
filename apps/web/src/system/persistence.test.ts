// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = () => void;

const mocks = vi.hoisted(() => {
  const listeners = new Set<Listener>();
  return {
    listeners,
    machine: {
      status: 'running',
      info: null,
      persist: vi.fn(),
      call: vi.fn(),
      events: {
        on: (_name: string, listener: Listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
    },
  };
});

vi.mock('./vm/machine', () => ({ machine: mocks.machine }));

const { hasUnsavedFiles, saveMachine, startAutosave, stopAutosave } = await import('./persistence');

const INFO = { savedAt: 1, size: 1, rawSize: 1, backend: 'opfs' as const };

function changeFile(): void {
  for (const listener of mocks.listeners) listener();
}

function closingIsStopped(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('saving the machine when files change', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.resolve(true) } });
    mocks.machine.status = 'running';
    mocks.machine.persist.mockReset();
    mocks.machine.persist.mockResolvedValue(INFO);
    // Starts every test with nothing unsaved and the save gap long past.
    await saveMachine();
    await vi.advanceTimersByTimeAsync(60_000);
    mocks.machine.persist.mockClear();
    startAutosave();
  });

  afterEach(() => {
    stopAutosave();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('saves soon after a file changes, once for a burst of changes', async () => {
    changeFile();
    await vi.advanceTimersByTimeAsync(500);
    changeFile();
    expect(mocks.machine.persist).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1500);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(1);
    expect(hasUnsavedFiles()).toBe(false);
  });

  it('asks before closing only while a change is unsaved', async () => {
    expect(closingIsStopped()).toBe(false);
    changeFile();
    expect(closingIsStopped()).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(closingIsStopped()).toBe(false);
  });

  it('saves again for a change made while a save was running', async () => {
    let finish = (_info: typeof INFO): void => undefined;
    mocks.machine.persist.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    changeFile();
    await vi.advanceTimersByTimeAsync(2000);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(1);

    changeFile();
    finish(INFO);
    await vi.advanceTimersByTimeAsync(0);
    expect(hasUnsavedFiles()).toBe(true);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(2);
    expect(hasUnsavedFiles()).toBe(false);
  });

  it('leaves a gap between saves however often files change', async () => {
    changeFile();
    await vi.advanceTimersByTimeAsync(2000);
    changeFile();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(2);
  });

  it('keeps counting a change as unsaved when the save fails, and tries again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mocks.machine.persist.mockRejectedValueOnce(new Error('disk full'));
    changeFile();
    await vi.advanceTimersByTimeAsync(2000);
    expect(hasUnsavedFiles()).toBe(true);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(mocks.machine.persist).toHaveBeenCalledTimes(2);
    expect(hasUnsavedFiles()).toBe(false);
  });

  it('stops watching once autosave is stopped, as before a reset', async () => {
    changeFile();
    stopAutosave();
    expect(closingIsStopped()).toBe(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.machine.persist).not.toHaveBeenCalled();
  });
});
