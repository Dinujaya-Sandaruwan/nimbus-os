import { afterEach, describe, expect, it, vi } from 'vitest';

import { whenIdle } from './idle';

describe('whenIdle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('runs the work and can be called off in a browser without requestIdleCallback', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    const work = vi.fn();
    const later = vi.fn();

    whenIdle(work, 4000);
    whenIdle(later, 4000)();
    vi.advanceTimersByTime(4000);

    expect(work).toHaveBeenCalledOnce();
    expect(later).not.toHaveBeenCalled();
  });

  it('uses requestIdleCallback where there is one', () => {
    const request = vi.fn((run: () => void) => {
      run();
      return 7;
    });
    const cancel = vi.fn();
    vi.stubGlobal('requestIdleCallback', request);
    vi.stubGlobal('cancelIdleCallback', cancel);
    const work = vi.fn();

    whenIdle(work, 4000)();

    expect(work).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(expect.any(Function), { timeout: 4000 });
    expect(cancel).toHaveBeenCalledWith(7);
  });
});
