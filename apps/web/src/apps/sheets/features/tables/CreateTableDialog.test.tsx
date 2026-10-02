import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreateTableDialog } from './CreateTableDialog';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const RANGE = { top: 0, left: 0, bottom: 4, right: 3 };
const ok = () => fireEvent.click(screen.getByRole('button', { name: /^OK/ }));
const box = () => screen.getByLabelText<HTMLInputElement>('Where is the data for your table?');

describe('CreateTableDialog', () => {
  it('offers the guessed range and headers, and hands back what is chosen', () => {
    const onOk = vi.fn(() => undefined);
    const onClose = vi.fn();
    render(<CreateTableDialog range={RANGE} hasHeaders onOk={onOk} onClose={onClose} />);
    expect(box().value).toBe('=$A$1:$D$5');
    fireEvent.change(box(), { target: { value: 'B2:C9' } });
    fireEvent.click(screen.getByLabelText('My table has headers'));
    ok();
    expect(onOk).toHaveBeenCalledWith({ top: 1, left: 1, bottom: 8, right: 2 }, false);
    expect(onClose).toHaveBeenCalled();
  });

  it('shows why a range is refused and stays open', () => {
    const onClose = vi.fn();
    const onOk = vi.fn(() => "A table can't overlap another table.");
    render(<CreateTableDialog range={RANGE} hasHeaders onOk={onOk} onClose={onClose} />);
    fireEvent.change(box(), { target: { value: 'nonsense!!' } });
    ok();
    expect(screen.getByRole('alert').textContent).toBe("The reference isn't valid.");
    expect(onOk).not.toHaveBeenCalled();
    fireEvent.change(box(), { target: { value: '=A1:B2' } });
    ok();
    expect(screen.getByRole('alert').textContent).toBe("A table can't overlap another table.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it('spins on OK while slow work runs, ignoring more clicks', async () => {
    vi.useFakeTimers();
    let finish: (value: undefined) => void = () => undefined;
    const onOk = vi.fn(() => new Promise<undefined>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    render(<CreateTableDialog range={RANGE} hasHeaders onOk={onOk} onClose={onClose} />);
    ok();
    expect(screen.queryByRole('status')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByRole('status')).toBeTruthy();
    ok();
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onOk).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(undefined);
      await Promise.resolve();
    });
    expect(onClose).toHaveBeenCalled();
  });
});
