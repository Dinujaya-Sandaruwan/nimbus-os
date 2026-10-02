import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BusyButton } from './BusyButton';
import { useBusy } from './useBusy';

afterEach(cleanup);

function Harness({ work }: { work: () => void }) {
  const [busy, run] = useBusy();
  return (
    <BusyButton busy={busy} onClick={() => run(work)}>
      Go
    </BusyButton>
  );
}

describe('BusyButton', () => {
  it('runs the work once however often it is clicked, busy until done', () => {
    vi.useFakeTimers();
    const work = vi.fn();
    render(<Harness work={work} />);
    const button = screen.getByRole('button', { name: 'Go' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button.getAttribute('aria-busy')).toBe('true');
    act(() => {
      vi.runAllTimers();
    });
    expect(work).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
