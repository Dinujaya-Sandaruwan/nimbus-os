import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PendingButton } from './PendingButton';
import { SPINNER_DELAY, usePending } from './usePending';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Harness({ action }: { action: () => unknown }) {
  const { run, pending, spinning } = usePending(action);
  return (
    <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
      OK
    </PendingButton>
  );
}

describe('PendingButton', () => {
  it('runs quick work at once with no spinner', () => {
    const action = vi.fn();
    render(<Harness action={action} />);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBeNull();
  });

  it('spins after a moment and ignores clicks until the work is done', async () => {
    vi.useFakeTimers();
    let finish: (() => void) | undefined;
    const action = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<Harness action={action} />);
    const button = screen.getByRole('button', { name: 'OK' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(action).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.dataset.spinning).toBeUndefined();
    act(() => {
      vi.advanceTimersByTime(SPINNER_DELAY);
    });
    expect(button.dataset.spinning).toBe('true');
    await act(() => {
      finish?.();
      return Promise.resolve();
    });
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.dataset.spinning).toBeUndefined();
  });
});
