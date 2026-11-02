import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Picker, type PickerGame } from './Picker';

const Icon = () => <svg />;
const GAMES: PickerGame[] = [
  { id: 'snake', name: 'Snake', description: 'Eat apples', icon: Icon },
  { id: 'pinball', name: 'Pinball', description: 'Flip', icon: Icon },
];

afterEach(cleanup);

describe('Picker', () => {
  it('spins the picked game until it opens and ignores other picks meanwhile', async () => {
    let open: (opened: boolean) => void = () => undefined;
    const onPick = vi.fn(() => new Promise<boolean>((resolve) => (open = resolve)));
    render(<Picker games={GAMES} onPick={onPick} />);

    fireEvent.click(screen.getByRole('button', { name: /Snake/ }));
    fireEvent.click(screen.getByRole('button', { name: /Snake/ }));
    fireEvent.click(screen.getByRole('button', { name: /Pinball/ }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Opening')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pinball/ })).toBeDisabled();

    // A game that failed to open can be picked again.
    await act(async () => {
      open(false);
      await Promise.resolve();
    });
    expect(screen.queryByLabelText('Opening')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Pinball/ }));
    expect(onPick).toHaveBeenLastCalledWith('pinball');
  });
});
