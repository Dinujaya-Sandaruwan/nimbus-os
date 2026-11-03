import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { useSleepTimer } from './useSleepTimer';

const say = vi.fn();
let video: HTMLVideoElement;
let pause: MockInstance;

beforeEach(() => {
  vi.useFakeTimers();
  say.mockReset();
  video = document.createElement('video');
  pause = vi.spyOn(video, 'pause').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useSleepTimer', () => {
  it('counts down what is left and says so when chosen', () => {
    const { result } = renderHook(() => useSleepTimer(video, say));
    act(() => {
      result.current.chooseSleep(15);
    });
    expect(result.current.left).toBe(900);
    expect(say).toHaveBeenCalledWith('Stops in 15 min');
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.left).toBe(870);
  });

  it('pauses when the time is up and goes back to Off', () => {
    const { result } = renderHook(() => useSleepTimer(video, say));
    act(() => {
      result.current.chooseSleep(15);
    });
    act(() => {
      vi.advanceTimersByTime(15 * 60_000);
    });
    expect(pause).toHaveBeenCalled();
    expect(result.current.sleep).toBeNull();
    expect(result.current.left).toBeNull();
    expect(say).toHaveBeenLastCalledWith('Stopped by the timer');
  });

  it('goes back to Off once the film it was waiting for has ended', () => {
    const { result } = renderHook(() => useSleepTimer(video, say));
    act(() => {
      result.current.chooseSleep('end');
    });
    expect(result.current.sleep).toBe('end');
    expect(result.current.left).toBeNull();
    act(() => {
      video.dispatchEvent(new Event('ended'));
    });
    expect(result.current.sleep).toBeNull();
    expect(say).toHaveBeenLastCalledWith('Stopped at the end of the film');
  });

  it('stops counting when turned off', () => {
    const { result } = renderHook(() => useSleepTimer(video, say));
    act(() => {
      result.current.chooseSleep(15);
    });
    act(() => {
      result.current.chooseSleep(null);
    });
    expect(result.current.left).toBeNull();
    act(() => {
      vi.advanceTimersByTime(20 * 60_000);
    });
    expect(say).toHaveBeenLastCalledWith('Timer off');
  });
});
