import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RunButton } from './RunButton';
import { SPINNER_DELAY } from './usePending';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('RunButton', () => {
  it('runs quick work at once with no spinner', () => {
    const work = vi.fn();
    render(<RunButton onClick={work}>OK</RunButton>);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(work).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBeNull();
  });

  it('ignores clicks and spins while its work runs', async () => {
    vi.useFakeTimers();
    let finish: (() => void) | undefined;
    const work = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<RunButton onClick={work}>OK</RunButton>);
    const button = screen.getByRole('button', { name: 'OK' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(work).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-busy')).toBe('true');
    act(() => {
      vi.advanceTimersByTime(SPINNER_DELAY);
    });
    expect(button.getAttribute('data-spinning')).toBe('true');
    await act(() => {
      finish?.();
      return Promise.resolve();
    });
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.getAttribute('data-spinning')).toBeNull();
  });
});
